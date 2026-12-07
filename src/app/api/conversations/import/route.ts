import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { parseConversationFile } from "@/lib/conversation-parser";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_ROLES = [
  "SUPER_ADMIN",
  "ORG_ADMIN",
  "QUALITY_MANAGER",
  "SUPPORT_AGENT",
] as const;

function errorResponse(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate using the incoming request.
    const user = await requireUser(request);

    // 2. Check import permission.
    if (!ALLOWED_ROLES.includes(user.role as (typeof ALLOWED_ROLES)[number])) {
      return errorResponse(
        "You do not have permission to import conversations.",
        403,
      );
    }

    // 3. Read uploaded file.
    let formData: FormData;

    try {
      formData = await request.formData();
    } catch {
      return errorResponse("Invalid multipart form data.", 400);
    }

    const file = formData.get("file");

    if (!(file instanceof File)) {
      return errorResponse("Please select a valid file.", 400);
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      return errorResponse("File must be between 1 byte and 5 MB.", 400);
    }

    // 4. Validate filename and extension.
    const originalFilename = file.name.split(/[\\/]/).pop()?.trim();

    if (!originalFilename || originalFilename.length > 255) {
      return errorResponse("Invalid filename.", 400);
    }

    const filename = originalFilename.toLowerCase();

    if (!/\.(json|csv|txt)$/.test(filename)) {
      return errorResponse("Only JSON, CSV, and TXT files are supported.", 400);
    }

    // 5. Parse conversation data.
    const content = await file.text();

    let conversations;

    try {
      conversations = parseConversationFile(filename, content);
    } catch (error) {
      console.warn("[CONVERSATION_IMPORT_VALIDATION]", error);

      return errorResponse(
        error instanceof Error
          ? error.message
          : "Unable to parse the uploaded file.",
        400,
      );
    }

    if (conversations.length === 0) {
      return errorResponse("The uploaded file contains no conversations.", 400);
    }

    // 6. Import using the authenticated organization ID.
    let imported = 0;
    let duplicates = 0;

    for (const conversation of conversations) {
      try {
        await prisma.conversation.create({
          data: {
            externalId: conversation.externalId || null,
            subject: conversation.subject || null,
            channel: conversation.channel,
            agentName: conversation.agentName || null,
            customerName: conversation.customerName || null,
            startedAt: conversation.startedAt
              ? new Date(conversation.startedAt)
              : null,
            durationSec: conversation.durationSec,
            messages: conversation.messages,
            sourceFile: originalFilename,

            // Never accept organizationId from uploaded data.
            organizationId: user.organizationId,
          },
        });

        imported++;
      } catch (error) {
        // Skip duplicate external IDs within this organization.
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002" &&
          conversation.externalId
        ) {
          duplicates++;
          continue;
        }

        throw error;
      }
    }

    // 7. Return import summary.
    return NextResponse.json({
      success: true,
      message: "Import completed.",
      total: conversations.length,
      imported,
      duplicates,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return errorResponse("Please log in first.", 401);
    }

    console.error("[CONVERSATION_IMPORT_ERROR]", error);

    return errorResponse(
      "Unable to import conversations. Please try again.",
      500,
    );
  }
}
