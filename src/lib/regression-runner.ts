
import {
  Prisma,
  RegressionClassification,
  RegressionRunStatus,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { calculateWeightedScore } from "@/lib/scoring";
import { EvaluationResponseSchema } from "@/lib/evaluation-schema";

import {
  REFERENCE_CRITERIA,
  type ReferenceMessage,
} from "@/lib/reference-dataset";

import { evaluateWithGemini } from "@/lib/regression-evaluator";

import {
  calculateRegressionMetrics,
  evaluatePromotionGate,
  type RegressionCase,
  type RegressionThresholds,
} from "@/lib/regression-metrics";

const DEFAULT_THRESHOLDS: RegressionThresholds = {
  minimumAccuracy: 0.9,
  minimumPrecision: 0.9,
  minimumRecall: 0.9,
  maximumAverageScoreDeviation: 5,
  minimumAgreementRate: 0.9,
};

const MAX_SCENARIOS = 500;

function round(value: number, decimals = 4): number {
  const multiplier = 10 ** decimals;

  return Math.round((value + Number.EPSILON) * multiplier) / multiplier;
}

function getConversationText(messages: ReferenceMessage[]): string {
  return messages
    .map((message) => {
      const timestamp = message.timestamp ? ` (${message.timestamp})` : "";

      return `${message.speaker}${timestamp}: ${message.text}`;
    })
    .join("\n");
}

function parseMessages(value: unknown): ReferenceMessage[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Reference conversation is empty.");
  }

  return value.map((item) => {
    if (
      typeof item !== "object" ||
      item === null ||
      !("speaker" in item) ||
      !("text" in item)
    ) {
      throw new Error("Invalid reference conversation message.");
    }

    const message = item as {
      speaker: unknown;
      text: unknown;
      timestamp?: unknown;
    };

    if (
      typeof message.speaker !== "string" ||
      typeof message.text !== "string" ||
      !message.speaker.trim() ||
      !message.text.trim()
    ) {
      throw new Error("Reference message must contain a speaker and text.");
    }

    if (
      message.timestamp !== undefined &&
      message.timestamp !== null &&
      typeof message.timestamp !== "string"
    ) {
      throw new Error("Reference message timestamp must be a string.");
    }

    return {
      speaker: message.speaker.trim(),
      text: message.text.trim(),
      timestamp:
        typeof message.timestamp === "string" ? message.timestamp : "",
    };
  });
}

function parseExpectedCriteria(value: unknown) {
  const parsed = EvaluationResponseSchema.safeParse({
    summary: "Reference expected evaluation.",
    criteria: value,
  });

  if (!parsed.success) {
    throw new Error("Reference scenario contains invalid expected criteria.");
  }

  const ids = parsed.data.criteria.map((criterion) => criterion.criterionId);

  if (
    new Set(ids).size !== REFERENCE_CRITERIA.length ||
    REFERENCE_CRITERIA.some((criterion) => !ids.includes(criterion.id))
  ) {
    throw new Error(
      "Reference criteria do not match the configured regression criteria.",
    );
  }

  return parsed.data.criteria;
}

function parseExpectedViolations(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    !value.every((item) => typeof item === "string" && item.trim().length > 0)
  ) {
    throw new Error(
      "Reference scenario contains invalid expected policy violations.",
    );
  }

  return value;
}

function validateThresholds(thresholds: RegressionThresholds): void {
  const rateValues = [
    thresholds.minimumAccuracy,
    thresholds.minimumPrecision,
    thresholds.minimumRecall,
    thresholds.minimumAgreementRate,
  ];

  if (
    rateValues.some(
      (value) => !Number.isFinite(value) || value < 0 || value > 1,
    )
  ) {
    throw new Error("Regression rate thresholds must be between 0 and 1.");
  }

  if (
    !Number.isFinite(thresholds.maximumAverageScoreDeviation) ||
    thresholds.maximumAverageScoreDeviation < 0 ||
    thresholds.maximumAverageScoreDeviation > 100
  ) {
    throw new Error("Maximum score deviation must be between 0 and 100.");
  }
}

function getClassification(
  expectedPassed: boolean,
  actualPassed: boolean,
): RegressionClassification {
  if (expectedPassed && actualPassed) {
    return RegressionClassification.TRUE_POSITIVE;
  }

  if (!expectedPassed && actualPassed) {
    return RegressionClassification.FALSE_POSITIVE;
  }

  if (!expectedPassed && !actualPassed) {
    return RegressionClassification.TRUE_NEGATIVE;
  }

  return RegressionClassification.FALSE_NEGATIVE;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message.slice(0, 5000);
  }

  return "Unknown regression scenario error.";
}

function validatePolicyContext(value: unknown, scenarioName: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(
      `Reference scenario "${scenarioName}" has missing policy context.`,
    );
  }

  return value.trim();
}

function validateReferenceExpectedOutcome(
  expectedCriteria: ReturnType<typeof parseExpectedCriteria>,
  expectedScore: number,
  expectedPassed: boolean,
  scenarioName: string,
): void {
  const expectedScoring = calculateWeightedScore(
    REFERENCE_CRITERIA,
    expectedCriteria,
    80,
  );

  if (Math.abs(expectedScoring.score - expectedScore) > 0.01) {
    throw new Error(
      `Reference scenario "${scenarioName}" has an inconsistent expected score. ` +
        `Stored: ${expectedScore}, calculated: ${expectedScoring.score}.`,
    );
  }

  if (expectedScoring.passed !== expectedPassed) {
    throw new Error(
      `Reference scenario "${scenarioName}" has an inconsistent expected pass/fail result. ` +
        `Stored: ${expectedPassed}, calculated: ${expectedScoring.passed}.`,
    );
  }
}

export type RunRegressionInput = {
  organizationId: string;
  userId: string;
  datasetId: string;
  modelConfigurationId: string;
  thresholds?: RegressionThresholds;
};

export async function runRegression(input: RunRegressionInput) {
  const {
    organizationId,
    userId,
    datasetId,
    modelConfigurationId,
    thresholds = DEFAULT_THRESHOLDS,
  } = input;

  if (!organizationId || !userId || !datasetId || !modelConfigurationId) {
    throw new Error(
      "Organization, user, dataset, and model configuration are required.",
    );
  }

  validateThresholds(thresholds);

  // --------------------------------------------------
  // 1. Load reference dataset
  // --------------------------------------------------

  const dataset = await prisma.referenceDataset.findFirst({
    where: {
      id: datasetId,
      organizationId,
      isActive: true,
    },
    include: {
      scenarios: {
        orderBy: {
          createdAt: "asc",
        },
        take: MAX_SCENARIOS + 1,
      },
    },
  });

  if (!dataset) {
    throw new Error("Reference dataset not found.");
  }

  if (dataset.scenarios.length < 20) {
    throw new Error(
      "At least 20 reference scenarios are required for regression testing.",
    );
  }

  if (dataset.scenarios.length > MAX_SCENARIOS) {
    throw new Error(
      `A maximum of ${MAX_SCENARIOS} scenarios is supported per run.`,
    );
  }

  // --------------------------------------------------
  // 2. Load selected model configuration
  // --------------------------------------------------

  const modelConfiguration = await prisma.modelConfiguration.findFirst({
    where: {
      id: modelConfigurationId,
      organizationId,
    },
  });

  if (!modelConfiguration) {
    throw new Error("Model configuration not found.");
  }

  if (!modelConfiguration.modelId.trim()) {
    throw new Error("Configured model ID cannot be empty.");
  }

  if (!modelConfiguration.provider.toUpperCase().includes("GEMINI")) {
    throw new Error(
      "This regression evaluator currently supports Gemini configurations only.",
    );
  }

  // --------------------------------------------------
  // 3. Validate reference criteria
  // --------------------------------------------------

  const referenceCriteriaIds = REFERENCE_CRITERIA.map(
    (criterion) => criterion.id,
  );

  if (new Set(referenceCriteriaIds).size !== REFERENCE_CRITERIA.length) {
    throw new Error("Reference criteria contain duplicate IDs.");
  }

  // --------------------------------------------------
  // 4. Validate reference data before creating a run
  // --------------------------------------------------

  for (const scenario of dataset.scenarios) {
    const expectedCriteria = parseExpectedCriteria(
      scenario.expectedCriteria,
    );

    if (
      !Number.isFinite(scenario.expectedScore) ||
      scenario.expectedScore < 0 ||
      scenario.expectedScore > 100
    ) {
      throw new Error(
        `Invalid expected score in scenario "${scenario.name}".`,
      );
    }

    if (typeof scenario.expectedPassed !== "boolean") {
      throw new Error(
        `Invalid expected pass/fail result in scenario "${scenario.name}".`,
      );
    }

    validatePolicyContext(scenario.policyContext, scenario.name);

    validateReferenceExpectedOutcome(
      expectedCriteria,
      scenario.expectedScore,
      scenario.expectedPassed,
      scenario.name,
    );

    parseExpectedViolations(scenario.expectedPolicyViolations);
  }

  // --------------------------------------------------
  // 5. Create regression run
  // --------------------------------------------------

  const run = await prisma.regressionRun.create({
    data: {
      organizationId,
      createdById: userId,
      datasetId,
      modelConfigurationId,
      modelId: modelConfiguration.modelId,

      status: RegressionRunStatus.RUNNING,

      totalScenarios: dataset.scenarios.length,
      completedScenarios: 0,
      failedScenarios: 0,

      thresholds: thresholds as unknown as Prisma.InputJsonValue,

      startedAt: new Date(),
    },
  });

  let completedScenarios = 0;
  let failedScenarios = 0;

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalLatencyMs = 0;
  let totalEstimatedCostUsd = 0;

  let hasCostData = true;

  const regressionCases: RegressionCase[] = [];

  try {
    // --------------------------------------------------
    // 6. Evaluate each reference scenario
    // --------------------------------------------------

    for (const scenario of dataset.scenarios) {
      const scenarioStartedAt = Date.now();

      let inputTokens = 0;
      let outputTokens = 0;
      let latencyMs = 0;
      let estimatedCostUsd: number | undefined;

      let latencyRecorded = false;

      try {
        const messages = parseMessages(scenario.conversation);

        const conversation = getConversationText(messages);

        const expectedCriteria = parseExpectedCriteria(
          scenario.expectedCriteria,
        );

        const expectedPolicyViolations = parseExpectedViolations(
          scenario.expectedPolicyViolations,
        );

        const policyContext = validatePolicyContext(
          scenario.policyContext,
          scenario.name,
        );

        if (
          !Number.isFinite(scenario.expectedScore) ||
          scenario.expectedScore < 0 ||
          scenario.expectedScore > 100
        ) {
          throw new Error(
            "Reference scenario expected score must be between 0 and 100.",
          );
        }

        // --------------------------------------------------
        // 7. Call selected Gemini model
        // --------------------------------------------------

        const aiResult = await evaluateWithGemini({
          conversation,
          messages,
          criteria: REFERENCE_CRITERIA,

          // Only policy context is supplied.
          // Expected scores, verdicts, and expected violations
          // remain hidden from the evaluator.
          policyContext,

          modelId: modelConfiguration.modelId,
          systemPrompt: modelConfiguration.systemPrompt ?? undefined,
          settings: modelConfiguration.settings,
        });

        inputTokens = aiResult.inputTokens;
        outputTokens = aiResult.outputTokens;
        latencyMs = aiResult.latencyMs;
        estimatedCostUsd = aiResult.estimatedCostUsd;

        totalInputTokens += inputTokens;
        totalOutputTokens += outputTokens;
        totalLatencyMs += latencyMs;

        latencyRecorded = true;

        if (estimatedCostUsd === undefined) {
          hasCostData = false;
        } else {
          totalEstimatedCostUsd += estimatedCostUsd;
        }

        if (aiResult.modelId !== modelConfiguration.modelId) {
          throw new Error(
            "Evaluator used a model different from the selected configuration.",
          );
        }

        // --------------------------------------------------
        // 8. Validate AI response
        // --------------------------------------------------

        const validation = EvaluationResponseSchema.safeParse(aiResult.result);

        if (!validation.success) {
          throw new Error("AI response failed evaluation schema validation.");
        }

        const actualCriteria = validation.data.criteria;

        const actualIds = actualCriteria.map(
          (criterion) => criterion.criterionId,
        );

        if (
          new Set(actualIds).size !== REFERENCE_CRITERIA.length ||
          REFERENCE_CRITERIA.some(
            (criterion) => !actualIds.includes(criterion.id),
          )
        ) {
          throw new Error(
            "AI returned missing, duplicate, or unexpected criterion IDs.",
          );
        }

        // --------------------------------------------------
        // 9. Calculate deterministic score
        // --------------------------------------------------

        const scoring = calculateWeightedScore(
          REFERENCE_CRITERIA,
          actualCriteria,
          80,
        );

        const actualScore = scoring.score;
        const actualPassed = scoring.passed;

        const scoreDeviation = round(
          Math.abs(scenario.expectedScore - actualScore),
        );

        // --------------------------------------------------
        // 10. Save successful scenario result
        // --------------------------------------------------

        await prisma.regressionResult.create({
          data: {
            runId: run.id,
            scenarioId: scenario.id,
            organizationId,

            expectedScore: scenario.expectedScore,
            expectedPassed: scenario.expectedPassed,

            actualScore,
            actualPassed,
            scoreDeviation,

            classification: getClassification(
              scenario.expectedPassed,
              actualPassed,
            ),

            latencyMs,
            inputTokens,
            outputTokens,

            actualCriteria: actualCriteria as unknown as Prisma.InputJsonValue,

            details: {
              summary: validation.data.summary,
              expectedCriteria,
              expectedPolicyViolations,
              actualPolicyViolations: scoring.policyViolations,
              returnedModelId: aiResult.modelId,
              expectedAndActualScoreDeviation: scoreDeviation,
              mandatoryChecks: scoring.breakdown
                .filter((item) => item.mandatory)
                .map((item) => ({
                  criterionId: item.criterionId,
                  score: item.score,
                  verdict: item.verdict,
                  mandatoryPassed: item.mandatoryPassed,
                })),
            } as unknown as Prisma.InputJsonValue,
          },
        });

        regressionCases.push({
          expectedScore: scenario.expectedScore,
          expectedPassed: scenario.expectedPassed,
          actualScore,
          actualPassed,
        });

        completedScenarios++;
      } catch (error) {
        failedScenarios++;

        const errorMessage = getErrorMessage(error);

        if (!latencyRecorded) {
          latencyMs = Math.max(0, Date.now() - scenarioStartedAt);
          totalLatencyMs += latencyMs;
          latencyRecorded = true;
        }

        console.error(
          `[REGRESSION_SCENARIO_ERROR] ${scenario.name}`,
          error,
        );

        try {
          await prisma.regressionResult.create({
            data: {
              runId: run.id,
              scenarioId: scenario.id,
              organizationId,

              expectedScore: scenario.expectedScore,
              expectedPassed: scenario.expectedPassed,

              actualScore: null,
              actualPassed: null,
              scoreDeviation: null,
              classification: null,

              latencyMs,
              inputTokens,
              outputTokens,

              errorMessage,

              details: {
                executionFailed: true,
                error: errorMessage,
              } as unknown as Prisma.InputJsonValue,
            },
          });
        } catch (saveError) {
          console.error("[REGRESSION_RESULT_SAVE_ERROR]", saveError);

          throw new Error(
            `Could not save the failed result for scenario: ${scenario.name}`,
          );
        }
      }

      // --------------------------------------------------
      // 11. Persist run progress
      // --------------------------------------------------

      await prisma.regressionRun.update({
        where: {
          id: run.id,
        },
        data: {
          completedScenarios,
          failedScenarios,

          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          latencyMs: totalLatencyMs,

          estimatedCostUsd: hasCostData
            ? round(totalEstimatedCostUsd, 8)
            : null,
        },
      });
    }

    // --------------------------------------------------
    // 12. Calculate regression metrics
    // --------------------------------------------------

    let metrics = null;
    let gate = null;

    if (regressionCases.length > 0) {
      metrics = calculateRegressionMetrics(regressionCases);

      gate = evaluatePromotionGate(metrics, thresholds);
    }

    // --------------------------------------------------
    // 13. Decide model promotion
    // --------------------------------------------------

    const allScenariosExecuted =
      completedScenarios === dataset.scenarios.length &&
      failedScenarios === 0;

    const promotionPassed =
      allScenariosExecuted &&
      metrics !== null &&
      gate !== null &&
      gate.passed;

    const finalStatus = !allScenariosExecuted
      ? RegressionRunStatus.ERROR
      : promotionPassed
        ? RegressionRunStatus.PASSED
        : RegressionRunStatus.FAILED;

    // --------------------------------------------------
    // 14. Save final regression metrics
    // --------------------------------------------------

    const updatedRun = await prisma.regressionRun.update({
      where: {
        id: run.id,
      },
      data: {
        status: finalStatus,

        passedGate: promotionPassed,

        accuracy: metrics?.accuracy ?? null,
        precision: metrics?.precision ?? null,
        recall: metrics?.recall ?? null,

        averageScoreDeviation: metrics?.averageScoreDeviation ?? null,

        agreementRate: metrics?.agreementRate ?? null,

        truePositives: metrics?.truePositives ?? 0,
        falsePositives: metrics?.falsePositives ?? 0,
        trueNegatives: metrics?.trueNegatives ?? 0,
        falseNegatives: metrics?.falseNegatives ?? 0,

        totalScenarios: dataset.scenarios.length,
        completedScenarios,
        failedScenarios,

        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,

        estimatedCostUsd: hasCostData
          ? round(totalEstimatedCostUsd, 8)
          : null,

        latencyMs: totalLatencyMs,

        thresholds: thresholds as unknown as Prisma.InputJsonValue,

        completedAt: new Date(),
      },
    });

    return {
      run: updatedRun,

      metrics,

      promotionGate: {
        passed: promotionPassed,

        failures: [
          ...(gate?.failures ?? []),

          ...(failedScenarios > 0
            ? [`${failedScenarios} scenario(s) failed to execute.`]
            : []),

          ...(completedScenarios !== dataset.scenarios.length
            ? ["Not all reference scenarios were successfully evaluated."]
            : []),

          ...(regressionCases.length === 0
            ? ["No scenarios produced valid evaluation metrics."]
            : []),
        ],
      },
    };
  } catch (error) {
    console.error("[REGRESSION_RUN_ERROR]", error);

    await prisma.regressionRun.update({
      where: {
        id: run.id,
      },
      data: {
        status: RegressionRunStatus.ERROR,
        passedGate: false,

        completedScenarios,
        failedScenarios,

        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        latencyMs: totalLatencyMs,

        estimatedCostUsd: hasCostData
          ? round(totalEstimatedCostUsd, 8)
          : null,

        errorMessage: getErrorMessage(error),

        completedAt: new Date(),
      },
    });

    throw error;
  }
}

export { DEFAULT_THRESHOLDS };
