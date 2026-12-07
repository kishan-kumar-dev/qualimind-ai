import { describe, expect, it } from "vitest";

import {
  calculateWeightedScore,
  type CriterionDefinition,
  type CriterionResult,
} from "../scoring";

const criteria: CriterionDefinition[] = [
  {
    id: "accuracy",
    name: "Accuracy",
    description: "Provides correct information",
    weight: 60,
    mandatory: true,
  },
  {
    id: "empathy",
    name: "Empathy",
    description: "Shows empathy toward customers",
    weight: 40,
    mandatory: false,
  },
];

function createResult(
  criterionId: string,
  score = 100,
  verdict: CriterionResult["verdict"] = "VERIFIED",
): CriterionResult {
  return {
    criterionId,
    score,
    explanation: `Evaluation explanation for ${criterionId}`,
    evidence: [`Evidence for ${criterionId}`],
    verdict,
  };
}

describe("calculateWeightedScore", () => {
  it("calculates the correct weighted score", () => {
    const results = [createResult("accuracy", 90), createResult("empathy", 80)];

    const result = calculateWeightedScore(criteria, results);

    expect(result.score).toBe(86);
    expect(result.passed).toBe(true);
    expect(result.policyViolations).toEqual([]);
  });

  it("returns a passing result when the score equals the threshold", () => {
    const results = [createResult("accuracy", 80), createResult("empathy", 80)];

    const result = calculateWeightedScore(criteria, results, 80);

    expect(result.score).toBe(80);
    expect(result.passed).toBe(true);
  });

  it("returns a failing result when the overall score is below threshold", () => {
    const results = [createResult("accuracy", 70), createResult("empathy", 80)];

    const result = calculateWeightedScore(criteria, results, 80);

    expect(result.score).toBe(74);
    expect(result.passed).toBe(false);
  });

  it("fails when a mandatory criterion scores below 80", () => {
    const results = [
      createResult("accuracy", 79),
      createResult("empathy", 100),
    ];

    const result = calculateWeightedScore(criteria, results);

    expect(result.score).toBe(87.4);
    expect(result.passed).toBe(false);
    expect(result.policyViolations).toContain("accuracy");
    expect(result.breakdown[0].mandatoryPassed).toBe(false);
  });

  it("fails when a mandatory criterion has a potential violation", () => {
    const results = [
      createResult("accuracy", 100, "POTENTIAL_VIOLATION"),
      createResult("empathy", 100),
    ];

    const result = calculateWeightedScore(criteria, results);

    expect(result.score).toBe(100);
    expect(result.passed).toBe(false);
    expect(result.policyViolations).toContain("accuracy");
  });

  it("fails when a mandatory criterion has a contradictory verdict", () => {
    const results = [
      createResult("accuracy", 100, "CONTRADICTORY"),
      createResult("empathy", 100),
    ];

    const result = calculateWeightedScore(criteria, results);

    expect(result.passed).toBe(false);
    expect(result.policyViolations).toContain("accuracy");
  });

  it("does not fail solely because a non-mandatory criterion has a potential violation", () => {
    const results = [
      createResult("accuracy", 100),
      createResult("empathy", 100, "POTENTIAL_VIOLATION"),
    ];

    const result = calculateWeightedScore(criteria, results);

    expect(result.passed).toBe(true);
    expect(result.policyViolations).toEqual([]);
  });

  it("returns the correct weighted breakdown", () => {
    const results = [createResult("accuracy", 90), createResult("empathy", 80)];

    const result = calculateWeightedScore(criteria, results);

    expect(result.breakdown).toEqual([
      {
        criterionId: "accuracy",
        weight: 60,
        score: 90,
        weightedContribution: 54,
        verdict: "VERIFIED",
        mandatory: true,
        mandatoryPassed: true,
      },
      {
        criterionId: "empathy",
        weight: 40,
        score: 80,
        weightedContribution: 32,
        verdict: "VERIFIED",
        mandatory: false,
        mandatoryPassed: true,
      },
    ]);
  });

  it("rejects an empty criteria array", () => {
    expect(() => calculateWeightedScore([], [])).toThrow(
      "No evaluation criteria configured.",
    );
  });

  it("rejects criteria whose weights do not total 100", () => {
    const invalidCriteria = [
      { ...criteria[0], weight: 50 },
      { ...criteria[1], weight: 30 },
    ];

    expect(() =>
      calculateWeightedScore(invalidCriteria, [
        createResult("accuracy"),
        createResult("empathy"),
      ]),
    ).toThrow("Criterion weights must add up to 100.");
  });

  it("rejects duplicate criterion IDs", () => {
    const duplicateCriteria = [criteria[0], { ...criteria[1], id: "accuracy" }];

    expect(() =>
      calculateWeightedScore(duplicateCriteria, [
        createResult("accuracy"),
        createResult("accuracy"),
      ]),
    ).toThrow("Duplicate criterion ID: accuracy.");
  });

  it("rejects duplicate evaluation results", () => {
    expect(() =>
      calculateWeightedScore(criteria, [
        createResult("accuracy"),
        createResult("accuracy"),
      ]),
    ).toThrow("Duplicate criterion result: accuracy.");
  });

  it("rejects missing evaluation results", () => {
    expect(() =>
      calculateWeightedScore(criteria, [createResult("accuracy")]),
    ).toThrow("AI did not return exactly one result per criterion.");
  });

  it("rejects results for unknown criteria", () => {
    expect(() =>
      calculateWeightedScore(criteria, [
        createResult("unknown"),
        createResult("empathy"),
      ]),
    ).toThrow("Unknown criterion result: unknown.");
  });

  it("rejects scores outside the 0 to 100 range", () => {
    expect(() =>
      calculateWeightedScore(criteria, [
        createResult("accuracy", 101),
        createResult("empathy"),
      ]),
    ).toThrow("Invalid score for accuracy.");
  });

  it("rejects an invalid verdict", () => {
    const invalidResult = {
      ...createResult("accuracy"),
      verdict: "INVALID_VERDICT",
    } as unknown as CriterionResult;

    expect(() =>
      calculateWeightedScore(criteria, [
        invalidResult,
        createResult("empathy"),
      ]),
    ).toThrow("Invalid verdict for accuracy.");
  });

  it("rejects results without an explanation", () => {
    const invalidResult = {
      ...createResult("accuracy"),
      explanation: " ",
    };

    expect(() =>
      calculateWeightedScore(criteria, [
        invalidResult,
        createResult("empathy"),
      ]),
    ).toThrow("Missing explanation for accuracy.");
  });

  it("rejects invalid evidence entries", () => {
    const invalidResult = {
      ...createResult("accuracy"),
      evidence: ["Valid evidence", " "],
    };

    expect(() =>
      calculateWeightedScore(criteria, [
        invalidResult,
        createResult("empathy"),
      ]),
    ).toThrow("Invalid evidence for accuracy.");
  });

  it("rejects an invalid passing threshold", () => {
    expect(() =>
      calculateWeightedScore(
        criteria,
        [createResult("accuracy"), createResult("empathy")],
        101,
      ),
    ).toThrow("Passing score must be between 0 and 100.");
  });

  it("rounds the final score to two decimal places", () => {
    const customCriteria = [
      { ...criteria[0], weight: 33.33 },
      { ...criteria[1], weight: 66.67 },
    ];

    const result = calculateWeightedScore(customCriteria, [
      createResult("accuracy", 91),
      createResult("empathy", 87),
    ]);

    expect(result.score).toBe(88.33);
  });
});
