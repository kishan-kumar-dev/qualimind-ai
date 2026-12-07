import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// --------------------------------------------------
// Shared mocks
// --------------------------------------------------

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),

  conversationFindMany: vi.fn(),
  conversationCount: vi.fn(),
  conversationFindFirst: vi.fn(),
  conversationUpdateMany: vi.fn(),
  conversationDeleteMany: vi.fn(),

  evaluationFindMany: vi.fn(),
  evaluationCount: vi.fn(),

  qualityCriteriaConfigFindFirst: vi.fn(),
  promptVersionFindFirst: vi.fn(),

  knowledgeDocumentFindMany: vi.fn(),
  knowledgeChunkFindMany: vi.fn(),

  generateEmbedding: vi.fn(),
  qdrantSearch: vi.fn(),
  ensureKnowledgeCollection: vi.fn(),

  runGeminiEvaluation: vi.fn(),
}));

// --------------------------------------------------
// Module mocks
// --------------------------------------------------

vi.mock("@/lib/auth", () => ({
  requireUser: mocks.requireUser,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    // Prisma array transactions execute the supplied operations.
    $transaction: async (operations: Promise<unknown>[]) =>
      Promise.all(operations),

    conversation: {
      findMany: mocks.conversationFindMany,
      count: mocks.conversationCount,
      findFirst: mocks.conversationFindFirst,
      updateMany: mocks.conversationUpdateMany,
      deleteMany: mocks.conversationDeleteMany,
    },

    evaluation: {
      findMany: mocks.evaluationFindMany,
      count: mocks.evaluationCount,
    },

    qualityCriteriaConfig: {
      findFirst: mocks.qualityCriteriaConfigFindFirst,
    },

    promptVersion: {
      findFirst: mocks.promptVersionFindFirst,
    },

    knowledgeDocument: {
      findMany: mocks.knowledgeDocumentFindMany,
    },

    knowledgeChunk: {
      findMany: mocks.knowledgeChunkFindMany,
    },
  },
}));

vi.mock("@/lib/embeddings", () => ({
  generateEmbedding: mocks.generateEmbedding,
}));

vi.mock("@/lib/qdrant", () => ({
  qdrant: {
    search: mocks.qdrantSearch,
  },
  COLLECTION: "qualimind_knowledge",
  ensureKnowledgeCollection: mocks.ensureKnowledgeCollection,
}));

vi.mock("@/lib/gemini-evaluator", () => ({
  runGeminiEvaluation: mocks.runGeminiEvaluation,
}));

vi.mock("@/lib/scoring", () => ({
  calculateWeightedScore: vi.fn(),
}));

// --------------------------------------------------
// Route imports
// --------------------------------------------------

import { GET as listConversations } from "../conversations/route";

import {
  GET as getConversation,
  PATCH as updateConversation,
  DELETE as deleteConversation,
} from "../conversations/[id]/route";

import { GET as listEvaluations } from "../evaluations/route";

import { POST as createEvaluation } from "../evaluations/[conversationId]/route";

// --------------------------------------------------
// Test fixtures
// --------------------------------------------------

const organizationAUser = {
  id: "user-org-a",
  name: "Organization A Admin",
  email: "admin@organization-a.test",
  role: "ORG_ADMIN",
  organizationId: "organization-a",
};

const conversationId = "conversation-org-b";

// --------------------------------------------------
// Request helpers
// --------------------------------------------------

function createRequest(url: string, method = "GET", body?: unknown) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method,
    ...(body !== undefined
      ? {
          headers: {
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        }
      : {}),
  });
}

function createConversationContext(id = conversationId) {
  return {
    params: Promise.resolve({ id }),
  };
}

function createEvaluationContext(id = conversationId) {
  return {
    params: Promise.resolve({
      conversationId: id,
    }),
  };
}

// --------------------------------------------------
// Test setup
// --------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();

  // Authenticated user belongs to organization A.
  mocks.requireUser.mockResolvedValue(organizationAUser);

  // Conversation queries.
  mocks.conversationFindMany.mockResolvedValue([]);
  mocks.conversationCount.mockResolvedValue(0);
  mocks.conversationFindFirst.mockResolvedValue(null);
  mocks.conversationUpdateMany.mockResolvedValue({ count: 0 });
  mocks.conversationDeleteMany.mockResolvedValue({ count: 0 });

  // Evaluation queries.
  mocks.evaluationFindMany.mockResolvedValue([]);
  mocks.evaluationCount.mockResolvedValue(0);

  // Evaluation configuration.
  mocks.qualityCriteriaConfigFindFirst.mockResolvedValue(null);
  mocks.promptVersionFindFirst.mockResolvedValue(null);

  // Knowledge base.
  mocks.knowledgeDocumentFindMany.mockResolvedValue([]);
  mocks.knowledgeChunkFindMany.mockResolvedValue([]);

  // External services.
  mocks.generateEmbedding.mockResolvedValue([]);
  mocks.qdrantSearch.mockResolvedValue([]);
  mocks.ensureKnowledgeCollection.mockResolvedValue(undefined);
  mocks.runGeminiEvaluation.mockResolvedValue({});
});

// --------------------------------------------------
// Tenant isolation tests
// --------------------------------------------------

describe("API tenant isolation", () => {
  it("scopes conversation list queries to the authenticated organization", async () => {
    const request = createRequest("/api/conversations");

    const response = await listConversations(request);

    expect(response.status).toBe(200);

    expect(mocks.conversationFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: "organization-a",
        }),
      }),
    );

    expect(mocks.conversationCount).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: "organization-a",
        }),
      }),
    );
  });

  it("does not return another organization's conversation", async () => {
    mocks.conversationFindFirst.mockResolvedValue(null);

    const request = createRequest(`/api/conversations/${conversationId}`);

    const response = await getConversation(
      request,
      createConversationContext(),
    );

    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Conversation not found.");

    expect(mocks.conversationFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: conversationId,
          organizationId: "organization-a",
        },
      }),
    );
  });

  it("does not update another organization's conversation", async () => {
    mocks.conversationFindFirst.mockResolvedValue(null);

    // subject is a valid PATCH field in the production schema.
    const request = createRequest(
      `/api/conversations/${conversationId}`,
      "PATCH",
      {
        subject: "Updated subject",
      },
    );

    const response = await updateConversation(
      request,
      createConversationContext(),
    );

    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Conversation not found.");

    expect(mocks.conversationFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: conversationId,
          organizationId: "organization-a",
        },
      }),
    );

    expect(mocks.conversationUpdateMany).not.toHaveBeenCalled();
  });

  it("does not delete another organization's conversation", async () => {
    // ORG_ADMIN is authorized to attempt deletion.
    // Tenant isolation must still prevent access to organization B.
    mocks.conversationFindFirst.mockResolvedValue(null);

    const request = createRequest(
      `/api/conversations/${conversationId}`,
      "DELETE",
    );

    const response = await deleteConversation(
      request,
      createConversationContext(),
    );

    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Conversation not found.");

    expect(mocks.conversationFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: conversationId,
          organizationId: "organization-a",
        },
      }),
    );

    expect(mocks.conversationDeleteMany).not.toHaveBeenCalled();
  });

  it("scopes evaluation list queries to the authenticated organization", async () => {
    const request = createRequest("/api/evaluations");

    const response = await listEvaluations(request);

    expect(response.status).toBe(200);

    expect(mocks.evaluationFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: "organization-a",
        }),
      }),
    );

    expect(mocks.evaluationCount).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: "organization-a",
        }),
      }),
    );
  });

  it("does not evaluate another organization's conversation", async () => {
    mocks.conversationFindFirst.mockResolvedValue(null);

    const request = createRequest(`/api/evaluations/${conversationId}`, "POST");

    const response = await createEvaluation(request, createEvaluationContext());

    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Conversation not found.");

    expect(mocks.generateEmbedding).not.toHaveBeenCalled();
    expect(mocks.qdrantSearch).not.toHaveBeenCalled();
    expect(mocks.runGeminiEvaluation).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated conversation list requests", async () => {
    // Match the real requireUser() implementation.
    mocks.requireUser.mockRejectedValue(new Error("UNAUTHORIZED"));

    const request = createRequest("/api/conversations");

    const response = await listConversations(request);

    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Authentication required.");

    expect(mocks.conversationFindMany).not.toHaveBeenCalled();
    expect(mocks.conversationCount).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated evaluation list requests", async () => {
    // Match the real requireUser() implementation.
    mocks.requireUser.mockRejectedValue(new Error("UNAUTHORIZED"));

    const request = createRequest("/api/evaluations");

    const response = await listEvaluations(request);

    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Authentication required.");

    expect(mocks.evaluationFindMany).not.toHaveBeenCalled();
    expect(mocks.evaluationCount).not.toHaveBeenCalled();
  });
});
