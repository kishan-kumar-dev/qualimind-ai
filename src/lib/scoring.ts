
export type CriterionDefinition = {
  id: string;
  name: string;
  description: string;
  weight: number;
  mandatory: boolean;
};

export type CriterionResult = {
  criterionId: string;
  score: number;
  explanation: string;
  evidence: string[];
  verdict:
    | "VERIFIED"
    | "UNSUPPORTED"
    | "CONTRADICTORY"
    | "POTENTIAL_VIOLATION"
    | "INSUFFICIENT_EVIDENCE";
};

export type ScoringResult = {
  score: number;
  passed: boolean;
  passingScore: number;
  policyViolations: string[];
  breakdown: {
    criterionId: string;
    weight: number;
    score: number;
    weightedContribution: number;
    verdict: CriterionResult["verdict"];
    mandatory: boolean;
    mandatoryPassed: boolean;
  }[];
};

const VALID_VERDICTS = [
  "VERIFIED",
  "UNSUPPORTED",
  "CONTRADICTORY",
  "POTENTIAL_VIOLATION",
  "INSUFFICIENT_EVIDENCE",
] as const;

const MAX_CRITERIA = 100;
const MANDATORY_PASSING_SCORE = 80;

function roundToTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function validateCriterion(criterion: CriterionDefinition): void {
  if (!criterion || typeof criterion !== "object") {
    throw new Error("Invalid criterion definition.");
  }

  if (
    typeof criterion.id !== "string" ||
    !criterion.id.trim() ||
    criterion.id !== criterion.id.trim()
  ) {
    throw new Error("Every criterion must have a valid ID.");
  }

  if (typeof criterion.name !== "string" || !criterion.name.trim()) {
    throw new Error(`Invalid name for criterion ${criterion.id}.`);
  }

  if (typeof criterion.description !== "string") {
    throw new Error(`Invalid description for criterion ${criterion.id}.`);
  }

  if (typeof criterion.mandatory !== "boolean") {
    throw new Error(
      `Invalid mandatory setting for criterion ${criterion.id}.`,
    );
  }

  if (
    !Number.isFinite(criterion.weight) ||
    criterion.weight < 0 ||
    criterion.weight > 100
  ) {
    throw new Error(`Invalid weight for ${criterion.id}.`);
  }
}

function validateResult(result: CriterionResult): void {
  if (!result || typeof result !== "object") {
    throw new Error("Invalid evaluation result.");
  }

  if (
    typeof result.criterionId !== "string" ||
    !result.criterionId.trim()
  ) {
    throw new Error("Evaluation result has an invalid criterion ID.");
  }

  if (
    !Number.isFinite(result.score) ||
    result.score < 0 ||
    result.score > 100
  ) {
    throw new Error(`Invalid score for ${result.criterionId}.`);
  }

  if (
    typeof result.explanation !== "string" ||
    !result.explanation.trim()
  ) {
    throw new Error(`Missing explanation for ${result.criterionId}.`);
  }

  if (
    !Array.isArray(result.evidence) ||
    !result.evidence.every(
      (item) => typeof item === "string" && item.trim().length > 0,
    )
  ) {
    throw new Error(`Invalid evidence for ${result.criterionId}.`);
  }

  if (
    !VALID_VERDICTS.includes(
      result.verdict as (typeof VALID_VERDICTS)[number],
    )
  ) {
    throw new Error(`Invalid verdict for ${result.criterionId}.`);
  }
}

export function calculateWeightedScore(
  criteria: CriterionDefinition[],
  results: CriterionResult[],
  passingScore = 80,
): ScoringResult {
  // 1. Validate criteria.
  if (!Array.isArray(criteria) || criteria.length === 0) {
    throw new Error("No evaluation criteria configured.");
  }

  if (criteria.length > MAX_CRITERIA) {
    throw new Error(
      `Maximum ${MAX_CRITERIA} evaluation criteria are allowed.`,
    );
  }

  // 2. Validate results and passing threshold.
  if (!Array.isArray(results)) {
    throw new Error("Invalid evaluation results.");
  }

  if (
    !Number.isFinite(passingScore) ||
    passingScore < 0 ||
    passingScore > 100
  ) {
    throw new Error("Passing score must be between 0 and 100.");
  }

  // 3. Validate criterion definitions and IDs.
  const criterionIds = new Set<string>();

  for (const criterion of criteria) {
    validateCriterion(criterion);

    if (criterionIds.has(criterion.id)) {
      throw new Error(`Duplicate criterion ID: ${criterion.id}.`);
    }

    criterionIds.add(criterion.id);
  }

  // 4. Validate total weight.
  const totalWeight = criteria.reduce(
    (sum, criterion) => sum + criterion.weight,
    0,
  );

  if (
    !Number.isFinite(totalWeight) ||
    Math.abs(totalWeight - 100) > 0.001
  ) {
    throw new Error("Criterion weights must add up to 100.");
  }

  // 5. Validate individual AI results.
  const resultMap = new Map<string, CriterionResult>();

  for (const result of results) {
    validateResult(result);

    if (resultMap.has(result.criterionId)) {
      throw new Error(
        `Duplicate criterion result: ${result.criterionId}.`,
      );
    }

    if (!criterionIds.has(result.criterionId)) {
      throw new Error(
        `Unknown criterion result: ${result.criterionId}.`,
      );
    }

    resultMap.set(result.criterionId, result);
  }

  if (resultMap.size !== criteria.length) {
    throw new Error(
      "AI did not return exactly one result per criterion.",
    );
  }

  // 6. Calculate deterministic weighted score and mandatory checks.
  let weightedTotal = 0;

  const violations: string[] = [];
  const breakdown: ScoringResult["breakdown"] = [];

  let mandatoryCriteriaPassed = true;

  for (const criterion of criteria) {
    const result = resultMap.get(criterion.id);

    if (!result) {
      throw new Error(`Missing result for ${criterion.id}.`);
    }

    const contribution =
      result.score * (criterion.weight / 100);

    weightedTotal += contribution;

    let mandatoryPassed = true;

    if (criterion.mandatory) {
      const hasComplianceViolation =
        result.verdict === "POTENTIAL_VIOLATION" ||
        result.verdict === "CONTRADICTORY";

      const hasInsufficientScore =
        result.score < MANDATORY_PASSING_SCORE;

      mandatoryPassed =
        !hasComplianceViolation && !hasInsufficientScore;

      if (!mandatoryPassed) {
        mandatoryCriteriaPassed = false;
        violations.push(criterion.id);
      }
    }

    breakdown.push({
      criterionId: criterion.id,
      weight: criterion.weight,
      score: result.score,
      weightedContribution: roundToTwo(contribution),
      verdict: result.verdict,
      mandatory: criterion.mandatory,
      mandatoryPassed,
    });
  }

  // 7. Calculate final result.
  const score = roundToTwo(weightedTotal);

  const passed =
    score >= passingScore &&
    mandatoryCriteriaPassed &&
    violations.length === 0;

  return {
    score,
    passed,
    passingScore,
    policyViolations: violations,
    breakdown,
  };
}
