import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { calculateWeightedScore } from "@/lib/scoring";

type RouteContext = {
  params: Promise<{
    conversationId: string;
  }>;
};

const ALLOWED_ROLES = [
  "SUPER_ADMIN",
  "ORG_ADMIN",
  "QUALITY_MANAGER",
  "REVIEWER",
] as const;

const reviewSchema = z
  .object({
    finalScore: z.number().finite().min(0).max(100),

    decision: z.enum(["ACCEPT_AI", "OVERRIDE_AI", "ESCALATE"]),

    notes: z.string().trim().max(5000).optional().nullable(),

    corrections: z
      .array(
        z
          .object({
            criterionId: z.string().trim().min(1).max(100),
            score: z.number().finite().min(0).max(100),
            explanation: z.string().max(3000).optional(),
            evidence: z.string().max(3000).optional(),
          })
          .strict(),
      )
      .max(50)
      .optional()
      .default([]),
  })
  .strict();

type CriterionResult = {
  criterionId: string;
  score: number;
  [key: string]: unknown;
};

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    // 1. Authenticate the user.
    const user = await requireUser(request);

    const organizationId = user.organizationId;

    if (!organizationId) {
      return errorResponse("Organization access is required.", 403);
    }

    // 2. Check permissions.
    if (!ALLOWED_ROLES.includes(user.role as (typeof ALLOWED_ROLES)[number])) {
      return errorResponse(
        "You do not have permission to review evaluations.",
        403,
      );
    }

    // 3. Get evaluation ID.
    // The folder is named conversationId for existing route compatibility.
    const { conversationId } = await context.params;
    const evaluationId = conversationId;

    if (
      !evaluationId ||
      typeof evaluationId !== "string" ||
      evaluationId.length > 128
    ) {
      return errorResponse("Invalid evaluation ID.", 400);
    }

    // 4. Validate request body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON request body.", 400);
    }

    const parsed = reviewSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid review data.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { finalScore, decision, notes, corrections } = parsed.data;

    // 5. Find the evaluation within the user's organization.
    const evaluation = await prisma.evaluation.findFirst({
      where: {
        id: evaluationId,
        organizationId,
        status: "COMPLETED",
      },
      include: {
        humanReview: true,
      },
    });

    if (!evaluation) {
      return errorResponse("Evaluation not found.", 404);
    }

    // 6. Prevent duplicate reviews.
    if (evaluation.humanReview) {
      return NextResponse.json(
        {
          error: "This evaluation has already been reviewed.",
          review: evaluation.humanReview,
        },
        { status: 409 },
      );
    }

    // 7. Validate decision-specific requirements.
    const scoresMatchAI =
      Math.abs(finalScore - evaluation.overallScore) <= 0.001;

    if (decision === "ACCEPT_AI") {
      if (!scoresMatchAI) {
        return errorResponse(
          "When accepting AI evaluation, finalScore must match the AI score.",
          400,
        );
      }

      if (corrections.length > 0) {
        return errorResponse(
          "Corrections are not allowed when accepting AI evaluation.",
          400,
        );
      }
    }

    if (decision === "ESCALATE") {
      if (!scoresMatchAI) {
        return errorResponse(
          "An escalated review must preserve the original AI score.",
          400,
        );
      }

      if (corrections.length > 0) {
        return errorResponse(
          "Corrections are not allowed when escalating an evaluation.",
          400,
        );
      }
    }

    if (decision === "OVERRIDE_AI" && corrections.length === 0) {
      return errorResponse(
        "Provide at least one criterion correction when overriding AI.",
        400,
      );
    }

    // 8. Validate original AI results.
    const originalResults = Array.isArray(evaluation.results)
      ? (evaluation.results as unknown as CriterionResult[])
      : [];

    if (
      originalResults.length === 0 ||
      originalResults.some(
        (item) =>
          !item ||
          typeof item.criterionId !== "string" ||
          !item.criterionId.trim() ||
          typeof item.score !== "number" ||
          !Number.isFinite(item.score) ||
          item.score < 0 ||
          item.score > 100,
      )
    ) {
      return errorResponse(
        "The original AI evaluation contains invalid criterion results.",
        500,
      );
    }

    const originalIds = new Set(
      originalResults.map((item) => item.criterionId),
    );

    if (originalIds.size !== originalResults.length) {
      return errorResponse(
        "The original AI evaluation contains duplicate criteria.",
        500,
      );
    }

    // 9. Validate corrections.
    const correctionIds = new Set<string>();

    for (const correction of corrections) {
      if (!originalIds.has(correction.criterionId)) {
        return errorResponse(
          `Unknown criterion: ${correction.criterionId}`,
          400,
        );
      }

      if (correctionIds.has(correction.criterionId)) {
        return errorResponse(
          `Duplicate correction for criterion: ${correction.criterionId}`,
          400,
        );
      }

      correctionIds.add(correction.criterionId);
    }

    // 10. Recalculate weighted score for AI overrides.
    let calculatedFinalScore = evaluation.overallScore;

    if (decision === "OVERRIDE_AI") {
      const criteriaSnapshot = evaluation.criteriaSnapshot;

      if (!Array.isArray(criteriaSnapshot) || criteriaSnapshot.length === 0) {
        return errorResponse("The original criteria snapshot is invalid.", 500);
      }

      const criteria = criteriaSnapshot as Parameters<
        typeof calculateWeightedScore
      >[0];

      const correctionsMap = new Map(
        corrections.map((correction) => [correction.criterionId, correction]),
      );

      const correctedResults = originalResults.map((original) => {
        const correction = correctionsMap.get(original.criterionId);

        if (!correction) {
          return original;
        }

        return {
          ...original,
          score: correction.score,

          ...(correction.explanation !== undefined
            ? { explanation: correction.explanation }
            : {}),

          ...(correction.evidence !== undefined
            ? { evidence: [correction.evidence] }
            : {}),
        };
      });

      const scoring = calculateWeightedScore(
        criteria,
        correctedResults as Parameters<typeof calculateWeightedScore>[1],
      );

      calculatedFinalScore = scoring.score;

      if (Math.abs(finalScore - calculatedFinalScore) > 0.001) {
        return NextResponse.json(
          {
            error:
              "The submitted final score does not match the recalculated weighted score.",
            expectedFinalScore: calculatedFinalScore,
          },
          { status: 400 },
        );
      }
    }

    // 11. Create review and update conversation atomically.
    const review = await prisma.$transaction(async (tx) => {
      const createdReview = await tx.humanReview.create({
        data: {
          evaluationId: evaluation.id,
          reviewerId: user.id,
          finalScore: calculatedFinalScore,
          decision,
          notes: notes ?? null,
          corrections: corrections as unknown as Prisma.InputJsonArray,
        },
      });

      const updatedConversation = await tx.conversation.updateMany({
        where: {
          id: evaluation.conversationId,
          organizationId,
        },
        data: {
          status: "REVIEWED",
        },
      });

      if (updatedConversation.count !== 1) {
        throw new Error("Could not update the conversation review status.");
      }

      return createdReview;
    });

    // 12. Return review and original AI evaluation.
    return NextResponse.json(
      {
        success: true,
        message: "Human review submitted successfully.",

        review: {
          id: review.id,
          evaluationId: review.evaluationId,
          finalScore: review.finalScore,
          decision: review.decision,
          notes: review.notes,
          corrections: review.corrections,
          createdAt: review.createdAt,
        },

        originalAiEvaluation: {
          score: evaluation.overallScore,
          modelId: evaluation.modelId,
          results: evaluation.results,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return errorResponse("Authentication required.", 401);
    }

    if (error instanceof Error && error.message === "FORBIDDEN") {
      return errorResponse(
        "You do not have permission to perform this action.",
        403,
      );
    }

    console.error("[HUMAN_REVIEW_ERROR]", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return errorResponse("This evaluation has already been reviewed.", 409);
    }

    return NextResponse.json(
      {
        error: "Unable to submit human review.",
        details:
          process.env.NODE_ENV === "development" && error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}
