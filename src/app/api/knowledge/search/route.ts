
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { generateEmbedding } from "@/lib/embeddings";
import { qdrant, COLLECTION } from "@/lib/qdrant";

const SearchSchema = z
  .object({
    query: z.string().trim().min(1).max(1000),
    limit: z.number().int().min(1).max(10).optional().default(5),
  })
  .strict();

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function isValidEmbedding(vector: number[]): boolean {
  const expectedDimensions = Number(
    process.env.EMBEDDING_DIMENSIONS || 768,
  );

  return (
    Number.isInteger(expectedDimensions) &&
    expectedDimensions > 0 &&
    Array.isArray(vector) &&
    vector.length === expectedDimensions &&
    vector.every(
      (value) =>
        typeof value === "number" && Number.isFinite(value),
    )
  );
}

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate the request.
    const user = await requireUser(request);

    // 2. Enforce organization isolation.
    const organizationId = user.organizationId;

    if (!organizationId) {
      return errorResponse(
        "Organization access is required.",
        403,
      );
    }

    // 3. Parse request body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "Invalid JSON request body.",
        400,
      );
    }

    // 4. Validate search input.
    const validation = SearchSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid search query.",
          details: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { query, limit } = validation.data;

    // 5. Generate query embedding.
    const queryVector = await generateEmbedding(
      query,
      "RETRIEVAL_QUERY",
    );

    // 6. Validate embedding dimensions.
    if (!isValidEmbedding(queryVector)) {
      throw new Error(
        "Invalid query embedding dimensions.",
      );
    }

    // 7. Search Qdrant with mandatory organization filter.
    const searchResponse = await qdrant.query(
      COLLECTION,
      {
        query: queryVector,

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

        limit,

        with_payload: true,
      },
    );

    // 8. Validate and format results.
    const results = searchResponse.points
      .filter((item) => {
        const payload = item.payload ?? {};

        // Defense in depth: verify tenant metadata again.
        return payload.organizationId === organizationId;
      })
      .map((item) => {
        const payload = item.payload ?? {};

        return {
          id: item.id,
          score: item.score,

          content:
            typeof payload.content === "string"
              ? payload.content
              : "",

          title:
            typeof payload.title === "string"
              ? payload.title
              : "",

          documentId:
            typeof payload.documentId === "string"
              ? payload.documentId
              : "",

          chunkIndex:
            typeof payload.chunkIndex === "number"
              ? payload.chunkIndex
              : null,
        };
      });

    // 9. Return search results.
    return NextResponse.json({
      success: true,
      query,
      count: results.length,
      results,
    });
  } catch (error) {
    // 10. Handle authentication errors.
    if (
      error instanceof Error &&
      error.message === "UNAUTHORIZED"
    ) {
      return errorResponse(
        "Authentication required.",
        401,
      );
    }

    if (
      error instanceof Error &&
      error.message === "FORBIDDEN"
    ) {
      return errorResponse(
        "You do not have permission to perform this action.",
        403,
      );
    }

    console.error("[KNOWLEDGE_SEARCH_ERROR]", error);

    return NextResponse.json(
      {
        error: "Knowledge search failed. Please try again.",
        details:
          process.env.NODE_ENV === "development" &&
          error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}
