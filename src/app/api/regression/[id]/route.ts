import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";



type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

function isUnauthorized(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message === "UNAUTHORIZED" ||
      error.message.toLowerCase().includes("unauthorized"))
  );
}

export async function GET(request: NextRequest, context: RouteContext) {
  await connection();

  try {
    // 1. Authenticate user
    const user = await requireUser();

    if (!user.organizationId) {
      return NextResponse.json(
        { error: "Organization context is required." },
        { status: 403 },
      );
    }

    // 2. Get route parameter
    const { id } = await context.params;

    if (!id || id.length > 128) {
      return NextResponse.json(
        { error: "Invalid regression run ID." },
        { status: 400 },
      );
    }

    // 3. Find run with organization isolation
    const run = await prisma.regressionRun.findFirst({
      where: {
        id,
        organizationId: user.organizationId,
      },
      include: {
        dataset: {
          select: {
            id: true,
            name: true,
            description: true,
            version: true,
            isActive: true,
          },
        },

        modelConfiguration: {
          select: {
            id: true,
            name: true,
            provider: true,
            modelId: true,
            version: true,
            temperature: true,
            maxOutputTokens: true,
            isActive: true,
          },
        },

        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },

        results: {
          where: {
            organizationId: user.organizationId,
          },
          include: {
            scenario: {
              select: {
                id: true,
                name: true,
                description: true,
                expectedScore: true,
                expectedPassed: true,
                expectedPolicyViolations: true,
                notes: true,
              },
            },
          },
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    if (!run) {
      return NextResponse.json(
        { error: "Regression run not found." },
        { status: 404 },
      );
    }

    // 4. Calculate result summary
    const successfulResults = run.results.filter(
      (result) => result.actualScore !== null && result.actualPassed !== null,
    );

    const failedResults = run.results.filter(
      (result) => result.actualScore === null,
    );

    const correctPredictions = successfulResults.filter(
      (result) => result.expectedPassed === result.actualPassed,
    ).length;

    const incorrectPredictions = successfulResults.length - correctPredictions;

    // 5. Format response
    const response = {
      ...run,

      resultSummary: {
        total: run.totalScenarios,
        completed: run.completedScenarios,
        failed: run.failedScenarios,
        successful: successfulResults.length,
        executionErrors: failedResults.length,
        correctPredictions,
        incorrectPredictions,
      },

      results: run.results.map((result) => ({
        id: result.id,

        scenario: result.scenario,

        expected: {
          score: result.expectedScore,
          passed: result.expectedPassed,
        },

        actual: {
          score: result.actualScore,
          passed: result.actualPassed,
          criteria: result.actualCriteria,
        },

        scoreDeviation: result.scoreDeviation,

        classification: result.classification,

        performance: {
          latencyMs: result.latencyMs,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
        },

        details: result.details,
        errorMessage: result.errorMessage,

        createdAt: result.createdAt,
      })),
    };

    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (error) {
    console.error("[REGRESSION_DETAIL_API_ERROR]", error);

    if (isUnauthorized(error)) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    return NextResponse.json(
      { error: "Unable to retrieve regression details." },
      { status: 500 },
    );
  }
}
