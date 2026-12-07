import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateEmbedding } from "@/lib/embeddings";
import { chunkText } from "@/lib/chunk-text";
import { ensureKnowledgeCollection, qdrant, COLLECTION } from "@/lib/qdrant";

const MAX_FILE_SIZE = 1024 * 1024;
const MAX_CHUNKS = 100;

const ALLOWED_EXTENSIONS = [".txt", ".md"];

const ALLOWED_ROLES = ["SUPER_ADMIN", "ORG_ADMIN", "QUALITY_MANAGER"] as const;

type KnowledgePoint = {
  id: string;
  vector: number[];
  payload: {
    organizationId: string;
    documentId: string;
    chunkIndex: number;
    title: string;
    content: string;
  };
};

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

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest) {
  let documentId: string | null = null;
  let organizationId: string | null = null;

  let storedPointIds: string[] = [];

  try {
    // 1. Authenticate.
    const user = await requireUser(request);

    const tenantId = user.organizationId;

    if (!tenantId) {
      return errorResponse("Organization access is required.", 403);
    }

    organizationId = tenantId;

    // 2. Check upload permissions.
    if (!ALLOWED_ROLES.includes(user.role as (typeof ALLOWED_ROLES)[number])) {
      return errorResponse(
        "You do not have permission to upload documents.",
        403,
      );
    }

    // 3. Read uploaded file.
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return errorResponse("Please select a document to upload.", 400);
    }

    // 4. Validate filename.
    const originalFilename = file.name.trim();

    if (
      !originalFilename ||
      originalFilename.length > 255 ||
      /[\u0000-\u001F\u007F]/.test(originalFilename)
    ) {
      return errorResponse("Invalid document filename.", 400);
    }

    const filename = originalFilename.replace(/^.*[\\/]/, "");

    if (!filename || filename.length > 255) {
      return errorResponse("Invalid document filename.", 400);
    }

    const extension = filename.toLowerCase().slice(filename.lastIndexOf("."));

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      return errorResponse("Only TXT and Markdown files are supported.", 400);
    }

    // 5. Validate file size.
    if (file.size === 0) {
      return errorResponse("The uploaded document is empty.", 400);
    }

    if (file.size > MAX_FILE_SIZE) {
      return errorResponse("Maximum document size is 1 MB.", 400);
    }

    // 6. Validate UTF-8 document content.
    let content: string;

    try {
      const buffer = await file.arrayBuffer();

      content = new TextDecoder("utf-8", {
        fatal: true,
      }).decode(buffer);

      content = content.replace(/^\uFEFF/, "").trim();
    } catch {
      return errorResponse("The document must contain valid UTF-8 text.", 400);
    }

    if (!content) {
      return errorResponse("The document does not contain readable text.", 400);
    }

    // 7. Split document into chunks.
    const chunks = chunkText(content);

    if (!chunks.length) {
      return errorResponse("No usable text chunks were created.", 400);
    }

    if (chunks.length > MAX_CHUNKS) {
      return errorResponse(
        `The document creates too many chunks. Maximum allowed: ${MAX_CHUNKS}.`,
        400,
      );
    }

    // 8. Create processing document in MySQL.
    const title = filename.replace(/\.[^/.]+$/, "");

    const document = await prisma.knowledgeDocument.create({
      data: {
        title,
        filename,
        status: "PROCESSING",
        chunkCount: 0,
        organizationId: tenantId,
      },
    });

    documentId = document.id;

    // 9. Ensure Qdrant collection exists.
    await ensureKnowledgeCollection();

    // 10. Generate embeddings.
    const points: KnowledgePoint[] = [];

    for (let index = 0; index < chunks.length; index++) {
      const chunk = chunks[index];

      const vector = await generateEmbedding(chunk, "RETRIEVAL_DOCUMENT");

      if (!isValidEmbedding(vector)) {
        throw new Error(`Invalid embedding generated for chunk ${index}.`);
      }

      const pointId = randomUUID();

      points.push({
        id: pointId,
        vector,
        payload: {
          organizationId: tenantId,
          documentId: document.id,
          chunkIndex: index,
          title,
          content: chunk,
        },
      });
    }

    // Record IDs before upsert to support cleanup after partial failures.
    storedPointIds = points.map((point) => point.id);

    // 11. Store vectors in Qdrant.
    await qdrant.upsert(COLLECTION, {
      wait: true,
      points,
    });

    // 12. Store chunks and mark document READY atomically in MySQL.
    await prisma.$transaction(async (tx) => {
      await tx.knowledgeChunk.createMany({
        data: points.map((point, index) => ({
          content: chunks[index],
          chunkIndex: index,
          qdrantPointId: point.id,
          documentId: document.id,
          organizationId: tenantId,
        })),
      });

      const updated = await tx.knowledgeDocument.updateMany({
        where: {
          id: document.id,
          organizationId: tenantId,
          status: "PROCESSING",
        },
        data: {
          status: "READY",
          chunkCount: chunks.length,
        },
      });

      if (updated.count !== 1) {
        throw new Error("Could not mark the knowledge document as ready.");
      }
    });

    // 13. Return successful response.
    return NextResponse.json(
      {
        success: true,
        message: "Knowledge document uploaded successfully.",

        document: {
          id: document.id,
          title: document.title,
          filename: document.filename,
          status: "READY",
          chunkCount: chunks.length,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    // 14. Authentication errors.
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return errorResponse("Authentication required.", 401);
    }

    if (error instanceof Error && error.message === "FORBIDDEN") {
      return errorResponse(
        "You do not have permission to perform this action.",
        403,
      );
    }

    console.error("[KNOWLEDGE_IMPORT_ERROR]", error);

    // 15. Remove potentially stored Qdrant vectors.
    if (storedPointIds.length > 0) {
      try {
        await qdrant.delete(COLLECTION, {
          wait: true,
          points: storedPointIds,
        });
      } catch (cleanupError) {
        console.error("[KNOWLEDGE_IMPORT_QDRANT_CLEANUP_ERROR]", cleanupError);
      }
    }

    // 16. Mark failed document within the same organization.
    if (documentId && organizationId) {
      try {
        await prisma.knowledgeDocument.updateMany({
          where: {
            id: documentId,
            organizationId,
          },
          data: {
            status: "FAILED",
          },
        });
      } catch (updateError) {
        console.error("[KNOWLEDGE_IMPORT_STATUS_UPDATE_ERROR]", updateError);
      }
    }

    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      {
        success: false,
        error: "Knowledge document processing failed.",
        details: process.env.NODE_ENV === "development" ? message : undefined,
      },
      { status: 500 },
    );
  }
}
