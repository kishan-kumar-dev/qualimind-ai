import { z } from "zod";

export type RegressionCase = {
  expectedPassed: boolean;
  actualPassed: boolean;
  expectedScore: number;
  actualScore: number;
};

export type RegressionThresholds = {
  minimumAccuracy: number;
  minimumPrecision: number;
  minimumRecall: number;
  maximumAverageScoreDeviation: number;
  minimumAgreementRate: number;
};

export type RegressionMetrics = {
  total: number;

  truePositives: number;
  falsePositives: number;
  trueNegatives: number;
  falseNegatives: number;

  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;

  averageScoreDeviation: number;
  agreementRate: number;
};

export type RegressionGateResult = {
  passed: boolean;
  metrics: RegressionMetrics;
  thresholds: RegressionThresholds;
  failures: string[];
};

const ThresholdSchema = z
  .object({
    minimumAccuracy: z.number().finite().min(0).max(1),
    minimumPrecision: z.number().finite().min(0).max(1),
    minimumRecall: z.number().finite().min(0).max(1),
    maximumAverageScoreDeviation: z.number().finite().min(0).max(100),
    minimumAgreementRate: z.number().finite().min(0).max(1),
  })
  .strict();

const RegressionCaseSchema = z
  .object({
    expectedPassed: z.boolean(),
    actualPassed: z.boolean(),
    expectedScore: z.number().finite().min(0).max(100),
    actualScore: z.number().finite().min(0).max(100),
  })
  .strict();

const RegressionMetricsSchema = z
  .object({
    total: z.number().int().positive(),

    truePositives: z.number().int().nonnegative(),
    falsePositives: z.number().int().nonnegative(),
    trueNegatives: z.number().int().nonnegative(),
    falseNegatives: z.number().int().nonnegative(),

    accuracy: z.number().finite().min(0).max(1),
    precision: z.number().finite().min(0).max(1),
    recall: z.number().finite().min(0).max(1),
    f1Score: z.number().finite().min(0).max(1),

    averageScoreDeviation: z.number().finite().min(0).max(100),
    agreementRate: z.number().finite().min(0).max(1),
  })
  .strict();

function round(value: number, decimals = 4): number {
  const multiplier = 10 ** decimals;

  return Math.round((value + Number.EPSILON) * multiplier) / multiplier;
}

function safeDivide(numerator: number, denominator: number): number {
  if (denominator === 0) {
    return 0;
  }

  return numerator / denominator;
}

/**
 * Calculate regression metrics from expected and actual results.
 *
 * Positive class = passed evaluation.
 * Negative class = failed evaluation.
 */
export function calculateRegressionMetrics(
  input: RegressionCase[],
): RegressionMetrics {
  if (!Array.isArray(input) || input.length === 0) {
    throw new Error("At least one regression scenario is required.");
  }

  const parsedCases = z
    .array(RegressionCaseSchema)
    .min(1)
    .max(10000)
    .safeParse(input);

  if (!parsedCases.success) {
    throw new Error(
      "Invalid regression cases: " +
        parsedCases.error.issues.map((issue) => issue.message).join(", "),
    );
  }

  const cases = parsedCases.data;

  let truePositives = 0;
  let falsePositives = 0;
  let trueNegatives = 0;
  let falseNegatives = 0;

  let totalDeviation = 0;
  let matchingDecisions = 0;

  for (const item of cases) {
    if (item.expectedPassed && item.actualPassed) {
      truePositives++;
    } else if (!item.expectedPassed && item.actualPassed) {
      falsePositives++;
    } else if (!item.expectedPassed && !item.actualPassed) {
      trueNegatives++;
    } else {
      falseNegatives++;
    }

    if (item.expectedPassed === item.actualPassed) {
      matchingDecisions++;
    }

    totalDeviation += Math.abs(item.expectedScore - item.actualScore);
  }

  const total = cases.length;

  const accuracy = safeDivide(truePositives + trueNegatives, total);

  const precision = safeDivide(truePositives, truePositives + falsePositives);

  const recall = safeDivide(truePositives, truePositives + falseNegatives);

  const f1Score = safeDivide(2 * precision * recall, precision + recall);

  const averageScoreDeviation = safeDivide(totalDeviation, total);

  const agreementRate = safeDivide(matchingDecisions, total);

  return {
    total,

    truePositives,
    falsePositives,
    trueNegatives,
    falseNegatives,

    accuracy: round(accuracy),
    precision: round(precision),
    recall: round(recall),
    f1Score: round(f1Score),

    averageScoreDeviation: round(averageScoreDeviation),
    agreementRate: round(agreementRate),
  };
}

/**
 * Validate that regression metrics are internally consistent.
 */
function validateMetricConsistency(metrics: RegressionMetrics): void {
  const {
    total,
    truePositives,
    falsePositives,
    trueNegatives,
    falseNegatives,
    accuracy,
    precision,
    recall,
    f1Score,
    averageScoreDeviation,
    agreementRate,
  } = metrics;

  const classifiedTotal =
    truePositives + falsePositives + trueNegatives + falseNegatives;

  if (classifiedTotal !== total) {
    throw new Error(
      "Regression confusion-matrix counts do not match total scenarios.",
    );
  }

  const expectedAccuracy = round(
    safeDivide(truePositives + trueNegatives, total),
  );

  const expectedPrecision = round(
    safeDivide(truePositives, truePositives + falsePositives),
  );

  const expectedRecall = round(
    safeDivide(truePositives, truePositives + falseNegatives),
  );

  const expectedF1 = round(
    safeDivide(
      2 * expectedPrecision * expectedRecall,
      expectedPrecision + expectedRecall,
    ),
  );

  const expectedAgreement = round(
    safeDivide(truePositives + trueNegatives, total),
  );

  if (
    accuracy !== expectedAccuracy ||
    precision !== expectedPrecision ||
    recall !== expectedRecall ||
    f1Score !== expectedF1 ||
    agreementRate !== expectedAgreement
  ) {
    throw new Error(
      "Regression metrics are inconsistent with confusion-matrix counts.",
    );
  }

  if (
    !Number.isFinite(averageScoreDeviation) ||
    averageScoreDeviation < 0 ||
    averageScoreDeviation > 100
  ) {
    throw new Error("Invalid average score deviation.");
  }
}

/**
 * Check whether a model satisfies the promotion thresholds.
 */
export function evaluatePromotionGate(
  metrics: RegressionMetrics,
  thresholds: RegressionThresholds,
): RegressionGateResult {
  const validatedThresholds = ThresholdSchema.safeParse(thresholds);

  if (!validatedThresholds.success) {
    throw new Error("Invalid regression thresholds.");
  }

  const validatedMetrics = RegressionMetricsSchema.safeParse(metrics);

  if (!validatedMetrics.success) {
    throw new Error("Invalid regression metrics.");
  }

  const m = validatedMetrics.data;
  const t = validatedThresholds.data;

  validateMetricConsistency(m);

  const failures: string[] = [];

  if (m.accuracy < t.minimumAccuracy) {
    failures.push(
      `Accuracy ${m.accuracy} is below minimum ${t.minimumAccuracy}.`,
    );
  }

  if (m.precision < t.minimumPrecision) {
    failures.push(
      `Precision ${m.precision} is below minimum ${t.minimumPrecision}.`,
    );
  }

  if (m.recall < t.minimumRecall) {
    failures.push(`Recall ${m.recall} is below minimum ${t.minimumRecall}.`);
  }

  if (m.averageScoreDeviation > t.maximumAverageScoreDeviation) {
    failures.push(
      `Average score deviation ${m.averageScoreDeviation} exceeds maximum ${t.maximumAverageScoreDeviation}.`,
    );
  }

  if (m.agreementRate < t.minimumAgreementRate) {
    failures.push(
      `Agreement rate ${m.agreementRate} is below minimum ${t.minimumAgreementRate}.`,
    );
  }

  return {
    passed: failures.length === 0,
    metrics: m,
    thresholds: t,
    failures,
  };
}
