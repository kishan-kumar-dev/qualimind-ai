import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generateContent: vi.fn(),
}));

// --------------------------------------------------
// Gemini SDK mock
// --------------------------------------------------

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = {
      generateContent: mocks.generateContent,
    };

    constructor(_options: { apiKey: string }) {}
  },

  Type: {
    OBJECT: "OBJECT",
    STRING: "STRING",
    ARRAY: "ARRAY",
    NUMBER: "NUMBER",
  },
}));

// --------------------------------------------------
// Evaluation schema mock
// --------------------------------------------------

vi.mock("@/lib/evaluation-schema", () => ({
  EvaluationResponseSchema: {
    safeParse: (value: unknown) => {
      const data = value as {
        summary?: unknown;
        criteria?: unknown;
      };

      if (
        !data ||
        typeof data.summary !== "string" ||
        !Array.isArray(data.criteria)
      ) {
        return {
          success: false,
          error: {
            flatten: () => ({
              formErrors: ["Invalid response"],
              fieldErrors: {},
            }),
          },
        };
      }

      const valid = data.criteria.every((item: unknown) => {
        if (!item || typeof item !== "object") {
          return false;
        }

        const criterion = item as Record<string, unknown>;

        return (
          typeof criterion.criterionId === "string" &&
          typeof criterion.score === "number" &&
          typeof criterion.explanation === "string" &&
          Array.isArray(criterion.evidence) &&
          typeof criterion.verdict === "string"
        );
      });

      if (!valid) {
        return {
          success: false,
          error: {
            flatten: () => ({
              formErrors: ["Invalid criterion"],
              fieldErrors: {},
            }),
          },
        };
      }

      return {
        success: true,
        data,
      };
    },
  },
}));

// --------------------------------------------------
// Test data
// --------------------------------------------------

const validInput = {
  conversation:
    "Customer: Where is my order?\nAgent: Your order is on the way.",

  messages: [
    {
      speaker: "Customer",
      text: "Where is my order?",
    },
    {
      speaker: "Agent",
      text: "Your order is on the way.",
    },
  ],

  criteria: [
    {
      id: "greeting",
      name: "Greeting",
      description: "Agent greets the customer.",
      weight: 50,
      mandatory: false,
    },
    {
      id: "accuracy",
      name: "Accuracy",
      description: "Agent provides accurate information.",
      weight: 50,
      mandatory: true,
    },
  ],

  policyContext: "Agents must provide accurate order information.",

  modelId: "gemini-3.5-flash-lite",
};

const validGeminiResponse = {
  summary: "The agent provided order information.",

  criteria: [
    {
      criterionId: "greeting",
      score: 90,
      explanation: "The interaction was handled politely.",
      evidence: ["Where is my order?"],
      verdict: "VERIFIED",
    },
    {
      criterionId: "accuracy",
      score: 90,
      explanation: "The agent provided an order status.",
      evidence: ["Your order is on the way."],
      verdict: "VERIFIED",
    },
  ],
};

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function mockGeminiSuccess(
  result: unknown = validGeminiResponse,
  usage = {
    promptTokenCount: 100,
    candidatesTokenCount: 50,
    thoughtsTokenCount: 10,
  },
) {
  mocks.generateContent.mockResolvedValue({
    text: JSON.stringify(result),
    usageMetadata: usage,
  });
}

async function loadEvaluator() {
  return import("../regression-evaluator");
}

// --------------------------------------------------
// Tests
// --------------------------------------------------

describe("Regression Gemini Evaluator", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    process.env.GEMINI_API_KEY = "test-gemini-api-key";
  });

  it("evaluates a valid conversation successfully", async () => {
    mockGeminiSuccess();

    const { evaluateWithGemini } = await loadEvaluator();

    const result = await evaluateWithGemini(validInput);

    expect(result.modelId).toBe("gemini-3.5-flash-lite");

    expect(result.result.summary).toBe("The agent provided order information.");

    expect(result.result.criteria).toHaveLength(2);

    expect(result.inputTokens).toBe(100);
    expect(result.outputTokens).toBe(60);
    expect(result.totalTokens).toBe(160);

    expect(result.latencyMs).toBeGreaterThanOrEqual(0);

    expect(mocks.generateContent).toHaveBeenCalledTimes(1);
  });

  it("rejects evaluation when the API key is missing", async () => {
    delete process.env.GEMINI_API_KEY;

    const { evaluateWithGemini } = await loadEvaluator();

    await expect(evaluateWithGemini(validInput)).rejects.toThrow(
      "GEMINI_API_KEY is not configured.",
    );

    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it("rejects evaluation when no criteria are supplied", async () => {
    const { evaluateWithGemini } = await loadEvaluator();

    await expect(
      evaluateWithGemini({
        ...validInput,
        criteria: [],
      }),
    ).rejects.toThrow("No evaluation criteria were supplied.");

    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it("rejects evaluation when no conversation messages are supplied", async () => {
    const { evaluateWithGemini } = await loadEvaluator();

    await expect(
      evaluateWithGemini({
        ...validInput,
        messages: [],
      }),
    ).rejects.toThrow("No conversation messages were supplied.");

    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it("rejects invalid evaluation criteria", async () => {
    const { evaluateWithGemini } = await loadEvaluator();

    await expect(
      evaluateWithGemini({
        ...validInput,
        criteria: [
          {
            ...validInput.criteria[0],
            weight: -10,
          },
        ],
      }),
    ).rejects.toThrow("One or more evaluation criteria are invalid.");

    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it("rejects invalid conversation messages", async () => {
    const { evaluateWithGemini } = await loadEvaluator();

    await expect(
      evaluateWithGemini({
        ...validInput,
        messages: [
          {
            speaker: "",
            text: "Hello",
          },
        ],
      }),
    ).rejects.toThrow("Conversation contains an invalid message.");

    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it("rejects an empty Gemini response", async () => {
    mocks.generateContent.mockResolvedValue({
      text: "",
      usageMetadata: {},
    });

    const { evaluateWithGemini } = await loadEvaluator();

    await expect(evaluateWithGemini(validInput)).rejects.toThrow(
      "Gemini returned an empty response.",
    );
  });

  it("rejects invalid JSON returned by Gemini", async () => {
    mocks.generateContent.mockResolvedValue({
      text: "{invalid json",
      usageMetadata: {},
    });

    const { evaluateWithGemini } = await loadEvaluator();

    await expect(evaluateWithGemini(validInput)).rejects.toThrow(
      "Gemini returned invalid JSON.",
    );
  });

  it("rejects a response that fails schema validation", async () => {
    mockGeminiSuccess({
      summary: "Invalid response",
      criteria: [
        {
          criterionId: "accuracy",
          score: 90,
        },
      ],
    });

    const { evaluateWithGemini } = await loadEvaluator();

    await expect(evaluateWithGemini(validInput)).rejects.toThrow(
      "Gemini response failed evaluation schema validation.",
    );
  });

  it("rejects duplicate criterion IDs", async () => {
    mockGeminiSuccess({
      summary: "Duplicate criteria",
      criteria: [
        validGeminiResponse.criteria[0],
        validGeminiResponse.criteria[0],
      ],
    });

    const { evaluateWithGemini } = await loadEvaluator();

    await expect(evaluateWithGemini(validInput)).rejects.toThrow(
      "Gemini returned duplicate evaluation criteria.",
    );
  });

  it("rejects missing criterion results", async () => {
    mockGeminiSuccess({
      summary: "Missing criterion",
      criteria: [validGeminiResponse.criteria[0]],
    });

    const { evaluateWithGemini } = await loadEvaluator();

    await expect(evaluateWithGemini(validInput)).rejects.toThrow(
      "Gemini returned an incorrect number of criterion results.",
    );
  });

  it("rejects unknown criterion IDs", async () => {
    mockGeminiSuccess({
      summary: "Unknown criterion",
      criteria: [
        validGeminiResponse.criteria[0],
        validGeminiResponse.criteria[1],
        {
          ...validGeminiResponse.criteria[1],
          criterionId: "unknown-criterion",
        },
      ],
    });

    const { evaluateWithGemini } = await loadEvaluator();

    await expect(evaluateWithGemini(validInput)).rejects.toThrow(
      "Gemini returned an incorrect number of criterion results.",
    );
  });

  it("rejects evidence that does not exist in the conversation", async () => {
    mockGeminiSuccess({
      summary: "Unsupported evidence",
      criteria: [
        {
          ...validGeminiResponse.criteria[0],
          evidence: ["The agent verified the customer's identity."],
        },
        validGeminiResponse.criteria[1],
      ],
    });

    const { evaluateWithGemini } = await loadEvaluator();

    await expect(evaluateWithGemini(validInput)).rejects.toThrow(
      "Gemini returned unsupported evidence for criterion: greeting",
    );
  });

  it("rejects scores outside the allowed range", async () => {
    mockGeminiSuccess({
      summary: "Invalid score",
      criteria: [
        {
          ...validGeminiResponse.criteria[0],
          score: 150,
        },
        validGeminiResponse.criteria[1],
      ],
    });

    const { evaluateWithGemini } = await loadEvaluator();

    await expect(evaluateWithGemini(validInput)).rejects.toThrow(
      "Invalid score returned for criterion: greeting",
    );
  });

  it("calculates estimated cost when pricing is configured", async () => {
    mockGeminiSuccess();

    const { evaluateWithGemini } = await loadEvaluator();

    const result = await evaluateWithGemini({
      ...validInput,
      settings: {
        pricing: {
          inputCostPerMillionTokens: 1,
          outputCostPerMillionTokens: 2,
        },
      },
    });

    expect(result.estimatedCostUsd).toBeCloseTo(0.00022, 10);
  });

  it("does not invent estimated cost when pricing is missing", async () => {
    mockGeminiSuccess();

    const { evaluateWithGemini } = await loadEvaluator();

    const result = await evaluateWithGemini(validInput);

    expect(result.estimatedCostUsd).toBeUndefined();
  });

  it("uses the selected model ID in the Gemini request", async () => {
    mockGeminiSuccess();

    const { evaluateWithGemini } = await loadEvaluator();

    await evaluateWithGemini({
      ...validInput,
      modelId: "gemini-test-model",
    });

    expect(mocks.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-test-model",
      }),
    );
  });

  it("passes policy context into the evaluation prompt", async () => {
    mockGeminiSuccess();

    const { evaluateWithGemini } = await loadEvaluator();

    await evaluateWithGemini({
      ...validInput,
      policyContext: "Identity verification is mandatory.",
    });

    const request = mocks.generateContent.mock.calls[0][0];

    expect(request.contents).toContain("Identity verification is mandatory.");
  });

  it("passes the configured system prompt to Gemini", async () => {
    mockGeminiSuccess();

    const { evaluateWithGemini } = await loadEvaluator();

    await evaluateWithGemini({
      ...validInput,
      systemPrompt: "Evaluate according to the organization rules.",
    });

    const request = mocks.generateContent.mock.calls[0][0];

    expect(request.config.systemInstruction).toBe(
      "Evaluate according to the organization rules.",
    );
  });

  it("uses zero temperature by default", async () => {
    mockGeminiSuccess();

    const { evaluateWithGemini } = await loadEvaluator();

    await evaluateWithGemini(validInput);

    const request = mocks.generateContent.mock.calls[0][0];

    expect(request.config.temperature).toBe(0);
    expect(request.config.maxOutputTokens).toBe(4096);

    expect(request.config.responseMimeType).toBe("application/json");
  });
});
