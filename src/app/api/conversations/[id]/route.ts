import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

const EDIT_ROLES = new Set([
  "SUPER_ADMIN",
  "ORG_ADMIN",
  "QUALITY_MANAGER",
  "SUPPORT_AGENT",
]);

const DELETE_ROLES = new Set(["SUPER_ADMIN", "ORG_ADMIN"]);

const UpdateConversationSchema = z
  .object({
    subject: z.string().trim().max(500).nullable().optional(),
    channel: z.enum(["CHAT", "EMAIL", "CALL"]).optional(),
    agentName: z.string().trim().max(200).nullable().optional(),
    customerName: z.string().trim().max(200).nullable().optional(),
    startedAt: z.coerce.date().nullable().optional(),
    durationSec: z.number().int().min(0).max(86400).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function validId(id: string) {
  return Boolean(id) && id.length <= 128;
}

// GET /api/conversations/[id]
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireUser(request);

    if (!user.organizationId) {
      return errorResponse("Organization access is required.", 403);
    }

    const { id } = await context.params;

    if (!validId(id)) {
      return errorResponse("Invalid conversation ID.", 400);
    }

    const conversation = await prisma.conversation.findFirst({
      where: {
        id,
        organizationId: user.organizationId,
      },
      include: {
        evaluations: {
          orderBy: {
            createdAt: "desc",
          },
        },
      },
    });

    if (!conversation) {
      return errorResponse("Conversation not found.", 404);
    }

    return NextResponse.json({
      success: true,
      conversation,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return errorResponse("Authentication required.", 401);
    }

    console.error("[CONVERSATION_GET_ERROR]", error);
    return errorResponse("Unable to fetch conversation.", 500);
  }
}

// PATCH /api/conversations/[id]
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireUser(request);

    if (!EDIT_ROLES.has(user.role)) {
      return errorResponse(
        "You do not have permission to edit conversations.",
        403,
      );
    }

    if (!user.organizationId) {
      return errorResponse("Organization access is required.", 403);
    }

    const { id } = await context.params;

    if (!validId(id)) {
      return errorResponse("Invalid conversation ID.", 400);
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON request body.", 400);
    }

    const validation = UpdateConversationSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid conversation update.",
          details: validation.error.flatten(),
        },
        { status: 400 },
      );
    }

    const existingConversation = await prisma.conversation.findFirst({
      where: {
        id,
        organizationId: user.organizationId,
      },
      select: {
        id: true,
      },
    });

    if (!existingConversation) {
      return errorResponse("Conversation not found.", 404);
    }

    const updateResult = await prisma.conversation.updateMany({
      where: {
        id,
        organizationId: user.organizationId,
      },
      data: validation.data,
    });

    if (updateResult.count === 0) {
      return errorResponse("Conversation not found.", 404);
    }

    const updatedConversation = await prisma.conversation.findFirst({
      where: {
        id,
        organizationId: user.organizationId,
      },
    });

    if (!updatedConversation) {
      return errorResponse("Conversation not found.", 404);
    }

    return NextResponse.json({
      success: true,
      message: "Conversation updated successfully.",
      conversation: updatedConversation,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return errorResponse("Authentication required.", 401);
    }

    console.error("[CONVERSATION_PATCH_ERROR]", error);
    return errorResponse("Unable to update conversation.", 500);
  }
}

// DELETE /api/conversations/[id]
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireUser(request);

    if (!DELETE_ROLES.has(user.role)) {
      return errorResponse(
        "You do not have permission to delete conversations.",
        403,
      );
    }

    if (!user.organizationId) {
      return errorResponse("Organization access is required.", 403);
    }

    const { id } = await context.params;

    if (!validId(id)) {
      return errorResponse("Invalid conversation ID.", 400);
    }

    const existingConversation = await prisma.conversation.findFirst({
      where: {
        id,
        organizationId: user.organizationId,
      },
      select: {
        id: true,
      },
    });

    if (!existingConversation) {
      return errorResponse("Conversation not found.", 404);
    }

    // Preserve AI evaluations and human-review history.
    const evaluationCount = await prisma.evaluation.count({
      where: {
        conversationId: id,
        organizationId: user.organizationId,
      },
    });

    if (evaluationCount > 0) {
      return errorResponse(
        "This conversation cannot be deleted because it has evaluation history.",
        409,
      );
    }

    // Keep tenant filtering in the delete operation itself.
    const deleteResult = await prisma.conversation.deleteMany({
      where: {
        id,
        organizationId: user.organizationId,
      },
    });

    if (deleteResult.count === 0) {
      return errorResponse("Conversation not found.", 404);
    }

    return NextResponse.json({
      success: true,
      message: "Conversation deleted successfully.",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return errorResponse("Authentication required.", 401);
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return errorResponse(
        "This conversation cannot be deleted because related records exist.",
        409,
      );
    }

    console.error("[CONVERSATION_DELETE_ERROR]", error);
    return errorResponse("Unable to delete conversation.", 500);
  }
}
