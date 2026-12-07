import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { runRegression } from "@/lib/regression-runner";



const RequestSchema = z
  .object({
    datasetId: z.string().trim().min(1).max(128),
    modelConfigurationId: z.string().trim().min(1).max(128),

    thresholds: z
      .object({
        minimumAccuracy: z.number().finite().min(0).max(1),
        minimumPrecision: z.number().finite().min(0).max(1),
        minimumRecall: z.number().finite().min(0).max(1),
        maximumAverageScoreDeviation: z.number().finite().min(0).max(100),
        minimumAgreementRate: z.number().finite().min(0).max(1),
      })
      .strict()
      .optional(),
  })
  .strict();

const ALLOWED_ROLES = new Set(["SUPER_ADMIN", "ORG_ADMIN", "QUALITY_MANAGER"]);

function isUnauthorized(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message === "UNAUTHORIZED" ||
      error.message.toLowerCase().includes("unauthorized"))
  );
}

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate user
    const user = await requireUser();

    // 2. Check permissions
    if (!ALLOWED_ROLES.has(user.role)) {
      return NextResponse.json(
        {
          error: "You do not have permission to start regression testing.",
        },
        { status: 403 },
      );
    }

    // 3. Require organization context
    if (!user.organizationId) {
      return NextResponse.json(
        {
          error: "Your account is not associated with an organization.",
        },
        { status: 403 },
      );
    }

    // 4. Parse request body safely
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must contain valid JSON." },
        { status: 400 },
      );
    }

    // 5. Validate input
    const validation = RequestSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid regression request.",
          details: validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    const { datasetId, modelConfigurationId, thresholds } = validation.data;

    // 6. Start regression run
    const result = await runRegression({
      organizationId: user.organizationId,
      userId: user.id,
      datasetId,
      modelConfigurationId,
      thresholds,
    });

    // 7. Return regression results
    return NextResponse.json(
      {
        success: true,
        message: "Regression testing completed.",
        data: {
          run: result.run,
          metrics: result.metrics,
          promotionGate: result.promotionGate,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[REGRESSION_RUN_API_ERROR]", error);

    if (isUnauthorized(error)) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to start regression testing.",
      },
      { status: 500 },
    );
  }
}
