
import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

const QuerySchema = z.object({
  search: z.string().trim().max(200).default(""),
  status: z
    .enum(["PENDING", "PROCESSING", "EVALUATED", "REVIEWED", "FAILED"])
    .optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function GET(request: NextRequest) {
  try {
    // 1. Authenticate using the incoming request.
    const user = await requireUser(request);

    // 2. Enforce organization isolation.
    const organizationId = user.organizationId;

    if (!organizationId) {
      return errorResponse("Organization access is required.", 403);
    }

    // 3. Validate query parameters.
    const searchParams = request.nextUrl.searchParams;

    const validation = QuerySchema.safeParse({
      search: searchParams.get("search") ?? "",
      status: searchParams.get("status") || undefined,
      page: searchParams.get("page") ?? "1",
      limit: searchParams.get("limit") ?? "20",
    });

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid conversation filters.",
          details: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { search, status, page, limit } = validation.data;
    const skip = (page - 1) * limit;

    // 4. Always restrict records to the authenticated organization.
    const where = {
      organizationId,

      ...(status ? { status } : {}),

      ...(search
        ? {
            OR: [
              { subject: { contains: search } },
              { customerName: { contains: search } },
              { agentName: { contains: search } },
              { externalId: { contains: search } },
            ],
          }
        : {}),
    };

    // 5. Fetch only this organization's conversations.
    const [conversations, total] = await prisma.$transaction([
      prisma.conversation.findMany({
        where,
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
      }),

      prisma.conversation.count({
        where,
      }),
    ]);

    // 6. Return paginated results.
    return NextResponse.json({
      success: true,
      conversations,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    // Allow Next.js internal prerender interruptions to propagate.
    unstable_rethrow(error);

    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return errorResponse("Authentication required.", 401);
    }

    if (error instanceof Error && error.message === "FORBIDDEN") {
      return errorResponse(
        "You do not have permission to perform this action.",
        403,
      );
    }

    console.error("[CONVERSATIONS_API_ERROR]", error);

    return errorResponse("Unable to fetch conversations.", 500);
  }
}
