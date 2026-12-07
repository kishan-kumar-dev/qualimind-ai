import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { generateEmbedding } from "@/lib/embeddings";
import { ensureKnowledgeCollection, qdrant, COLLECTION } from "@/lib/qdrant";
import {
  runGeminiEvaluation,
  GeminiQuotaExceededError,
} from "@/lib/gemini-evaluator";
import { calculateWeightedScore } from "@/lib/scoring";
import { DEFAULT_CRITERIA } from "@/lib/default-criteria";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/default-prompt";
import { EvaluationResponseSchema } from "@/lib/evaluation-schema";

const ALLOWED_ROLES = [
  "SUPER_ADMIN",
  "ORG_ADMIN",
  "QUALITY_MANAGER",
  "REVIEWER",
] as const;

type RouteContext = {
  params: Promise<{
    conversationId: string;
  }>;
};

type KnowledgePayload = {
  organizationId?: unknown;
  documentId?: unknown;
};

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function isValidEmbedding(vector: number[]): boolean {
  const expectedDimensions = Number(process.env.EMBEDDING_DIMENSIONS || 768);

  return (
    Number.isInteger(expectedDimensions) &&
    expectedDimensions > 0 &&
    Array.isArray(vector) &&
    vector.length === expectedDimensions &&
    vector.every((value) => typeof value === "number" && Number.isFinite(value))
  );
}

function isValidCriteriaConfig(
  value: unknown,
): value is typeof DEFAULT_CRITERIA {
  const schema = z
    .array(
      z.object({
        id: z.string().trim().min(1).max(100),
        name: z.string().trim().min(1).max(200),
        description: z.string().trim().min(1).max(2000),
        weight: z.number().finite().min(0).max(100),
        mandatory: z.boolean(),
      }),
    )
    .min(1)
    .max(100);

  const result = schema.safeParse(value);

  if (!result.success) {
    return false;
  }

  const ids = result.data.map((criterion) => criterion.id);

  const totalWeight = result.data.reduce(
    (total, criterion) => total + criterion.weight,
    0,
  );

  return (
    new Set(ids).size === ids.length && Math.abs(totalWeight - 100) < 0.000001
  );
}

function getConversationText(messages: unknown): string {
  if (!Array.isArray(messages)) {
    return "";
  }

  return messages
    .map((message: unknown) => {
      if (
        typeof message !== "object" ||
        message === null ||
        !("speaker" in message) ||
        !("text" in message)
      ) {
        return "";
      }

      const item = message as {
        speaker?: unknown;
        text?: unknown;
        timestamp?: unknown;
      };

      const speaker =
        typeof item.speaker === "string"
          ? item.speaker.trim().slice(0, 100)
          : "Unknown";

      const messageText = typeof item.text === "string" ? item.text.trim() : "";

      const timestamp =
        typeof item.timestamp === "string"
          ? ` (${item.timestamp.slice(0, 100)})`
          : "";

      if (!messageText) {
        return "";
      }

      return `${speaker}${timestamp}: ${messageText}`;
    })
    .filter(Boolean)
    .join("\n");
}

/**
 * Retrieves policy evidence only from:
 * 1. Qdrant points belonging to the authenticated organization.
 * 2. MySQL documents belonging to that organization and marked READY.
 * 3. MySQL chunks belonging to those READY documents.
 *
 * MySQL is treated as the authoritative source for document readiness
 * and stored chunk content.
 */
async function retrievePolicyEvidence(
  queryVector: number[],
  organizationId: string,
): Promise<string[]> {
  const retrieved = await qdrant.query(COLLECTION, {
    query: queryVector,
    limit: 5,
    with_payload: true,
    filter: {
      must: [
        {
          key: "organizationId",
          match: {
            value: organizationId,
          },
        },
      ],
    },
  });

  if (retrieved.points.length === 0) {
    return [];
  }

  // Validate Qdrant payload ownership before using document IDs.
  const validPoints = retrieved.points.filter((point) => {
    const payload = point.payload as KnowledgePayload | null;

    return (
      payload?.organizationId === organizationId &&
      typeof payload.documentId === "string" &&
      payload.documentId.length > 0
    );
  });

  if (validPoints.length === 0) {
    return [];
  }

  const pointIds = [...new Set(validPoints.map((point) => String(point.id)))];

  const documentIds = [
    ...new Set(
      validPoints.map((point) => {
        const payload = point.payload as KnowledgePayload;
        return payload.documentId as string;
      }),
    ),
  ];

  // Verify that documents are READY and belong to this organization.
  const readyDocuments = await prisma.knowledgeDocument.findMany({
    where: {
      id: {
        in: documentIds,
      },
      organizationId,
      status: "READY",
    },
    select: {
      id: true,
    },
  });

  const readyDocumentIds = readyDocuments.map((document) => document.id);

  if (readyDocumentIds.length === 0) {
    return [];
  }

  // Verify the vector references a real MySQL chunk.
  const chunks = await prisma.knowledgeChunk.findMany({
    where: {
      organizationId,
      documentId: {
        in: readyDocumentIds,
      },
      qdrantPointId: {
        in: pointIds,
      },
    },
    select: {
      qdrantPointId: true,
      content: true,
    },
  });

  const chunkContentByPointId = new Map(
    chunks.map((chunk) => [chunk.qdrantPointId, chunk.content]),
  );

  // Preserve Qdrant relevance order while using MySQL content.
  const evidence: string[] = [];

  for (const point of validPoints) {
    const content = chunkContentByPointId.get(String(point.id));

    if (typeof content === "string" && content.trim()) {
      evidence.push(content);
    }
  }

  return evidence;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const startedAt = Date.now();

  let conversationId: string | null = null;
  let organizationId: string | null = null;
  let claimedForProcessing = false;

  try {
    // 1. Authenticate the request.
    const user = await requireUser(request);

    const tenantId = user.organizationId;

    if (!tenantId) {
      return errorResponse("Organization access is required.", 403);
    }

    organizationId = tenantId;

    // 2. Check evaluation permissions.
    if (!ALLOWED_ROLES.includes(user.role as (typeof ALLOWED_ROLES)[number])) {
      return errorResponse(
        "You do not have permission to evaluate conversations.",
        403,
      );
    }

    // 3. Validate route parameters.
    const params = await context.params;

    conversationId = params.conversationId;

    if (
      typeof conversationId !== "string" ||
      conversationId.length === 0 ||
      conversationId.length > 128
    ) {
      return errorResponse("Invalid conversation ID.", 400);
    }

    // 4. Find the conversation inside this organization.
    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        organizationId: tenantId,
      },
    });

    if (!conversation) {
      return errorResponse("Conversation not found.", 404);
    }

    if (conversation.status === "PROCESSING") {
      return errorResponse(
        "This conversation is already being evaluated.",
        409,
      );
    }

    // 5. Extract readable conversation messages.
    const conversationText = getConversationText(conversation.messages);

    if (!conversationText.trim()) {
      return errorResponse(
        "This conversation does not contain readable messages.",
        400,
      );
    }

    // 6. Atomically claim the conversation.
    const claim = await prisma.conversation.updateMany({
      where: {
        id: conversationId,
        organizationId: tenantId,
        status: {
          not: "PROCESSING",
        },
      },
      data: {
        status: "PROCESSING",
      },
    });

    if (claim.count !== 1) {
      return errorResponse(
        "This conversation is already being evaluated.",
        409,
      );
    }

    claimedForProcessing = true;

    // 7. Load active quality criteria.
    let criteriaConfig = await prisma.qualityCriteriaConfig.findFirst({
      where: {
        organizationId: tenantId,
        isActive: true,
      },
      orderBy: {
        version: "desc",
      },
    });

    if (!criteriaConfig) {
      criteriaConfig = await prisma.qualityCriteriaConfig.create({
        data: {
          organizationId: tenantId,
          name: "Default Quality Criteria",
          version: 1,
          isActive: true,
          criteria: DEFAULT_CRITERIA,
          passingScore: 80,
        },
      });
    }

    const criteria = criteriaConfig.criteria;

    if (!isValidCriteriaConfig(criteria)) {
      throw new Error("The active quality criteria configuration is invalid.");
    }

    const passingScore = criteriaConfig.passingScore;

    if (
      !Number.isFinite(passingScore) ||
      passingScore < 0 ||
      passingScore > 100
    ) {
      throw new Error(
        "The configured passing score must be between 0 and 100.",
      );
    }

    // 8. Load the active prompt for this organization.
    let promptVersion = await prisma.promptVersion.findFirst({
      where: {
        organizationId: tenantId,
        isActive: true,
      },
      orderBy: {
        version: "desc",
      },
    });

    if (!promptVersion) {
      promptVersion = await prisma.promptVersion.create({
        data: {
          organizationId: tenantId,
          name: "Default Evaluation Prompt",
          version: 1,
          systemPrompt: DEFAULT_SYSTEM_PROMPT,
          isActive: true,
        },
      });
    }

    if (
      !promptVersion.systemPrompt ||
      promptVersion.systemPrompt.trim().length === 0
    ) {
      throw new Error("The active evaluation prompt is empty.");
    }

    // 9. Ensure the Qdrant collection exists.
    await ensureKnowledgeCollection();

    // 10. Generate the conversation embedding.
    const queryVector = await generateEmbedding(
      conversationText.slice(0, 6000),
      "RETRIEVAL_QUERY",
    );

    if (!isValidEmbedding(queryVector)) {
      throw new Error("The generated conversation embedding is invalid.");
    }

    // 11. Retrieve only verified READY policy documents.
    const policyEvidence = await retrievePolicyEvidence(queryVector, tenantId);

    // 12. Run Gemini evaluation.
    const aiResult = await runGeminiEvaluation({
      conversation: conversationText,
      policyEvidence,
      criteria,
      systemPrompt: promptVersion.systemPrompt,
    });

    // 13. Validate the AI response.
    const validatedResult = EvaluationResponseSchema.safeParse(aiResult.result);

    if (!validatedResult.success) {
      console.error(
        "[INVALID_AI_EVALUATION_RESPONSE]",
        validatedResult.error.flatten(),
      );

      throw new Error(
        "The AI provider returned an invalid evaluation response.",
      );
    }

    const evaluationResult = validatedResult.data;

    // 14. Verify exact criterion IDs and reject duplicates.
    const configuredIds = new Set(criteria.map((criterion) => criterion.id));

    const returnedIds = new Set(
      evaluationResult.criteria.map((criterion) => criterion.criterionId),
    );

    if (
      evaluationResult.criteria.length !== configuredIds.size ||
      returnedIds.size !== evaluationResult.criteria.length ||
      configuredIds.size !== returnedIds.size ||
      [...configuredIds].some((id) => !returnedIds.has(id))
    ) {
      throw new Error(
        "The AI response does not match the configured evaluation criteria.",
      );
    }

    // 15. Calculate the weighted score deterministically.
    const scoring = calculateWeightedScore(
      criteria,
      evaluationResult.criteria,
      passingScore,
    );

    const latencyMs = Date.now() - startedAt;

    // 16. Save evaluation and update conversation atomically.
    const evaluation = await prisma.$transaction(async (tx) => {
      const createdEvaluation = await tx.evaluation.create({
        data: {
          organizationId: tenantId,
          conversationId: conversation.id,
          createdById: user.id,

          status: "COMPLETED",

          overallScore: scoring.score,
          passed: scoring.passed,

          summary: evaluationResult.summary,
          results: evaluationResult.criteria,

          criteriaSnapshot: criteria,
          policyViolations: scoring.policyViolations,
          evidenceSnapshot: policyEvidence,

          modelId: aiResult.modelId,
          promptVersion: promptVersion.version,
          criteriaVersion: criteriaConfig.version,

          inputTokens: aiResult.inputTokens,
          outputTokens: aiResult.outputTokens,

          estimatedCostUsd: null,
          latencyMs,
        },
      });

      const updatedConversation = await tx.conversation.updateMany({
        where: {
          id: conversation.id,
          organizationId: tenantId,
          status: "PROCESSING",
        },
        data: {
          status: "EVALUATED",
        },
      });

      if (updatedConversation.count !== 1) {
        throw new Error("Conversation status changed during evaluation.");
      }

      return createdEvaluation;
    });

    claimedForProcessing = false;

    // 17. Return the evaluation result.
    return NextResponse.json(
      {
        success: true,
        message: "Conversation evaluated successfully.",
        evaluation: {
          id: evaluation.id,
          conversationId: evaluation.conversationId,

          score: evaluation.overallScore,
          passed: evaluation.passed,
          summary: evaluation.summary,
          results: evaluation.results,

          policyViolations: evaluation.policyViolations,
          modelId: evaluation.modelId,
          promptVersion: evaluation.promptVersion,
          criteriaVersion: evaluation.criteriaVersion,
          inputTokens: evaluation.inputTokens,
          outputTokens: evaluation.outputTokens,
          latencyMs: evaluation.latencyMs,
          createdAt: evaluation.createdAt,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    // Let Next.js internal prerender interruptions propagate.
    unstable_rethrow(error);

    // 18. Handle authentication errors.
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return errorResponse("Authentication required.", 401);
    }

    if (error instanceof Error && error.message === "FORBIDDEN") {
      return errorResponse(
        "You do not have permission to perform this action.",
        403,
      );
    }

    console.error("[EVALUATION_API_ERROR]", error);

    // 19. Mark the conversation as failed if this request claimed it.
    if (claimedForProcessing && conversationId && organizationId) {
      try {
        await prisma.conversation.updateMany({
          where: {
            id: conversationId,
            organizationId,
            status: "PROCESSING",
          },
          data: {
            status: "FAILED",
          },
        });
      } catch (updateError) {
        console.error("[EVALUATION_STATUS_UPDATE_ERROR]", updateError);
      }
    }

    // 20. Return a specific response for Gemini daily quota exhaustion.
    if (error instanceof GeminiQuotaExceededError) {
      return NextResponse.json(
        {
          error: "Gemini daily quota exhausted.",
          code: error.code,
          message:
            "The Gemini API daily request quota has been reached. Please try again after the quota resets or check your Google AI Studio billing and quota limits.",
        },
        { status: 429 },
      );
    }

    const message =
      error instanceof Error
        ? error.message
        : "An unexpected evaluation error occurred.";

    return NextResponse.json(
      {
        error: "Evaluation failed.",
        details: process.env.NODE_ENV === "development" ? message : undefined,
      },
      { status: 500 },
    );
  }
}
