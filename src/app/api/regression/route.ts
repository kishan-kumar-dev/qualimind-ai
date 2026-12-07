import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { RegressionRunStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

const ALLOWED_ROLES = new Set(["SUPER_ADMIN", "ORG_ADMIN", "QUALITY_MANAGER"]);

const QuerySchema = z.object({
  search: z.string().trim().max(200).optional().default(""),
  status: z
    .enum(["ALL", "RUNNING", "PASSED", "FAILED", "ERROR"])
    .optional()
    .default("ALL"),
  modelId: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

function isUnauthorized(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message === "UNAUTHORIZED" ||
      error.message.toLowerCase().includes("unauthorized"))
  );
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);

    if (!ALLOWED_ROLES.has(user.role)) {
      return NextResponse.json(
        {
          error: "You do not have permission to view regression runs.",
        },
        { status: 403 },
      );
    }

    const organizationId = user.organizationId;

    if (!organizationId) {
      return NextResponse.json(
        { error: "Organization context is required." },
        { status: 403 },
      );
    }

    const searchParams = request.nextUrl.searchParams;

    const validation = QuerySchema.safeParse({
      search: searchParams.get("search") ?? "",
      status: searchParams.get("status") ?? "ALL",
      modelId: searchParams.get("modelId") ?? undefined,
      page: searchParams.get("page") ?? "1",
      limit: searchParams.get("limit") ?? "20",
    });

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid query parameters.",
          details: validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    const { search, status, modelId, page, limit } = validation.data;

    const where = {
      organizationId,
      ...(status !== "ALL" && {
        status: status as RegressionRunStatus,
      }),
      ...(modelId && {
        modelId: {
          contains: modelId,
        },
      }),
      ...(search && {
        OR: [
          {
            modelId: {
              contains: search,
            },
          },
          {
            dataset: {
              name: {
                contains: search,
              },
            },
          },
        ],
      }),
    };

    const [runs, total, passed, failed, running, errors] =
      await prisma.$transaction([
        prisma.regressionRun.findMany({
          where,
          include: {
            dataset: {
              select: {
                id: true,
                name: true,
                version: true,
              },
            },
            modelConfiguration: {
              select: {
                id: true,
                name: true,
                provider: true,
                modelId: true,
                version: true,
              },
            },
            createdBy: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
            _count: {
              select: {
                results: true,
              },
            },
          },
          orderBy: {
            createdAt: "desc",
          },
          skip: (page - 1) * limit,
          take: limit,
        }),

        prisma.regressionRun.count({ where }),

        prisma.regressionRun.count({
          where: {
            ...where,
            status: RegressionRunStatus.PASSED,
          },
        }),

        prisma.regressionRun.count({
          where: {
            ...where,
            status: RegressionRunStatus.FAILED,
          },
        }),

        prisma.regressionRun.count({
          where: {
            ...where,
            status: RegressionRunStatus.RUNNING,
          },
        }),

        prisma.regressionRun.count({
          where: {
            ...where,
            status: RegressionRunStatus.ERROR,
          },
        }),
      ]);

    const summary = {
      totalRuns: total,
      currentPageRuns: runs.length,
      passed,
      failed,
      running,
      errors,
      passRate: total > 0 ? Number(((passed / total) * 100).toFixed(1)) : 0,
    };

    return NextResponse.json({
      success: true,
      data: runs,
      summary,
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
    unstable_rethrow(error);

    console.error("[REGRESSION_LIST_API_ERROR]", error);

    if (isUnauthorized(error)) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "You do not have permission to view regression runs." },
        { status: 403 },
      );
    }

    return NextResponse.json(
      { error: "Unable to retrieve regression runs." },
      { status: 500 },
    );
  }
}
