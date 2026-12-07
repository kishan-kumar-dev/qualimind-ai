
import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

const QuerySchema = z.object({
  search: z.string().trim().max(200).default(""),

  status: z.enum(["REVIEWED", "PENDING", "ALL"]).default("ALL"),

  page: z.coerce.number().int().min(1).default(1),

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
    const parsed = QuerySchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams.entries()),
    );

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid query parameters.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { search, status, page, limit } = parsed.data;

    const skip = (page - 1) * limit;

    // 4. Organization-scoped query.
    const where: Record<string, unknown> = {
      organizationId,
    };

    // 5. Filter by human review status.
    if (status === "REVIEWED") {
      where.humanReview = {
        isNot: null,
      };
    } else if (status === "PENDING") {
      where.humanReview = {
        is: null,
      };
    }

    // 6. Search evaluation and conversation fields.
    if (search) {
      where.OR = [
        {
          summary: {
            contains: search,
          },
        },
        {
          modelId: {
            contains: search,
          },
        },
        {
          conversation: {
            is: {
              OR: [
                {
                  subject: {
                    contains: search,
                  },
                },
                {
                  customerName: {
                    contains: search,
                  },
                },
                {
                  agentName: {
                    contains: search,
                  },
                },
                {
                  externalId: {
                    contains: search,
                  },
                },
              ],
            },
          },
        },
      ];
    }

    // 7. Fetch evaluations and total count.
    const [evaluations, total] = await prisma.$transaction([
      prisma.evaluation.findMany({
        where,
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
        include: {
          conversation: true,
          humanReview: true,
        },
      }),

      prisma.evaluation.count({
        where,
      }),
    ]);

    // 8. Return paginated results.
    return NextResponse.json({
      success: true,
      evaluations,

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    // Allow Next.js internal prerender interruptions to propagate.
    unstable_rethrow(error);

    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return errorResponse("Authentication required.", 401);
    }

    if (error instanceof Error && error.message === "FORBIDDEN") {
      return errorResponse("Access forbidden.", 403);
    }

    console.error("[EVALUATIONS_LIST_ERROR]", error);

    return NextResponse.json(
      {
        error: "Unable to fetch evaluations.",
        details:
          process.env.NODE_ENV === "development" && error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}
