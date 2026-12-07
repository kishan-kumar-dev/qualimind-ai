import { QdrantClient } from "@qdrant/js-client-rest";
import { EMBEDDING_DIMENSIONS } from "@/lib/embeddings";

const url = process.env.QDRANT_URL || "http://localhost:6333";

const apiKey = process.env.QDRANT_API_KEY || undefined;

export const COLLECTION =
  process.env.QDRANT_COLLECTION || "qualimind_knowledge";

export const qdrant = new QdrantClient({
  url,
  apiKey,
  timeout: 10000,
});

let initializationPromise: Promise<void> | null = null;

/**
 * Checks whether Qdrant is reachable.
 */
export async function checkQdrantHealth(): Promise<boolean> {
  try {
    await qdrant.getCollections();
    return true;
  } catch (error) {
    console.error("Qdrant health check failed:", error);
    return false;
  }
}

/**
 * Ensures that the knowledge collection exists.
 * Safe against concurrent initialization within this process.
 */
export async function ensureKnowledgeCollection(): Promise<void> {
  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    try {
      if (
        !Number.isInteger(EMBEDDING_DIMENSIONS) ||
        EMBEDDING_DIMENSIONS <= 0
      ) {
        throw new Error("Invalid embedding dimensions.");
      }

      const collections = await qdrant.getCollections();

      const exists = collections.collections.some(
        (collection) => collection.name === COLLECTION,
      );

      if (!exists) {
        await qdrant.createCollection(COLLECTION, {
          vectors: {
            size: EMBEDDING_DIMENSIONS,
            distance: "Cosine",
          },
        });

        console.info(`Qdrant collection created: ${COLLECTION}`);
      }
    } catch (error) {
      initializationPromise = null;

      console.error("Qdrant collection initialization failed:", error);

      throw new Error("Unable to initialize the knowledge vector collection.", {
        cause: error,
      });
    }
  })();

  return initializationPromise;
}
