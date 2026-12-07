import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

export const EMBEDDING_MODEL =
  process.env.EMBEDDING_MODEL || "gemini-embedding-001";

export const EMBEDDING_DIMENSIONS = Number(
  process.env.EMBEDDING_DIMENSIONS || 768,
);

type EmbeddingTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

function validateEmbeddingConfiguration() {
  if (!Number.isInteger(EMBEDDING_DIMENSIONS) || EMBEDDING_DIMENSIONS <= 0) {
    throw new Error("EMBEDDING_DIMENSIONS must be a positive integer.");
  }

  if (!EMBEDDING_MODEL.trim()) {
    throw new Error("EMBEDDING_MODEL is not configured.");
  }
}

export async function generateEmbedding(
  text: string,
  taskType: EmbeddingTaskType,
): Promise<number[]> {
  if (!ai) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  validateEmbeddingConfiguration();

  const normalizedText = text.trim();

  if (!normalizedText) {
    throw new Error("Cannot generate an embedding for empty text.");
  }

  try {
    const result = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: normalizedText,
      config: {
        taskType,
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
    });

    const vector = result.embeddings?.[0]?.values;

    if (
      !vector ||
      vector.length !== EMBEDDING_DIMENSIONS ||
      vector.some(
        (value) => typeof value !== "number" || !Number.isFinite(value),
      )
    ) {
      throw new Error("Gemini returned an invalid embedding.");
    }

    return vector;
  } catch (error) {
    console.error("Gemini embedding generation failed:", error);

    throw new Error(
      "Unable to generate text embedding. Check Gemini API availability, model configuration, and quota.",
      { cause: error },
    );
  }
}
