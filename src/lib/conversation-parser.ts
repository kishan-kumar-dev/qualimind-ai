import { parse as parseCsv } from "csv-parse/sync";
import { z } from "zod";

const MessageSchema = z.object({
  speaker: z.string().trim().min(1).max(100),
  text: z.string().trim().min(1).max(20000),
  timestamp: z.string().optional(),
});

const ConversationSchema = z.object({
  externalId: z.string().max(191).optional(),
  subject: z.string().max(500).optional(),
  channel: z.enum(["CHAT", "EMAIL", "CALL"]).default("CHAT"),
  agentName: z.string().max(191).optional(),
  customerName: z.string().max(191).optional(),
  startedAt: z.string().optional(),
  durationSec: z.number().int().nonnegative().optional(),
  messages: z.array(MessageSchema).min(1).max(500),
});

export type NormalizedConversation = z.infer<typeof ConversationSchema>;

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_CONVERSATIONS = 500;

function getString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }

  return undefined;
}

function normalizeDate(value: unknown): string | undefined {
  const date = getString(value);

  if (!date) return undefined;

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date or timestamp: ${date}`);
  }

  return parsed.toISOString();
}

function normalizeChannel(value: unknown): "CHAT" | "EMAIL" | "CALL" {
  const channel = String(value ?? "CHAT").toUpperCase();

  if (channel.includes("EMAIL")) return "EMAIL";

  if (channel.includes("CALL") || channel.includes("PHONE")) {
    return "CALL";
  }

  return "CHAT";
}

function normalizeMessages(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value.map((message) => {
      if (!message || typeof message !== "object") {
        return message;
      }

      const item = message as Record<string, unknown>;

      const timestamp = normalizeDate(
        item.timestamp ?? item.createdAt ?? item.time,
      );

      return {
        speaker: getString(item.speaker, item.role, item.sender, item.from),
        text: getString(item.text, item.content, item.message),
        ...(timestamp ? { timestamp } : {}),
      };
    });
  }

  if (typeof value === "string") {
    return value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const separator = line.indexOf(":");

        if (separator === -1) {
          return {
            speaker: "Unknown",
            text: line,
          };
        }

        return {
          speaker: line.slice(0, separator).trim(),
          text: line.slice(separator + 1).trim(),
        };
      });
  }

  return [];
}

function normalizeRecord(record: Record<string, unknown>) {
  const customerMessage = getString(
    record.customer_message,
    record.customerMessage,
    record.customer_message_text,
  );

  const agentMessage = getString(
    record.agent_response,
    record.agentResponse,
    record.agent_message,
    record.agentMessage,
  );

  const messageTimestamp = normalizeDate(
    record.message_timestamp ?? record.messageTimestamp ?? record.timestamp,
  );

  const columnMessages = [
    ...(customerMessage
      ? [
          {
            speaker: "Customer",
            text: customerMessage,
            ...(messageTimestamp ? { timestamp: messageTimestamp } : {}),
          },
        ]
      : []),

    ...(agentMessage
      ? [
          {
            speaker: "Agent",
            text: agentMessage,
            ...(messageTimestamp ? { timestamp: messageTimestamp } : {}),
          },
        ]
      : []),
  ];

  const durationValue =
    record.durationSec ?? record.duration_sec ?? record.duration;

  const durationSec =
    durationValue === undefined || durationValue === ""
      ? undefined
      : Number(durationValue);

  return {
    externalId: getString(
      record.externalId,
      record.external_id,
      record.id,
      record.conversationId,
      record.conversation_id,
    ),

    subject: getString(record.subject, record.title, record.topic),

    channel: normalizeChannel(record.channel),

    agentName: getString(
      record.agentName,
      record.agent_name,
      record.agent,
      record.supportAgent,
      record.support_agent,
    ),

    customerName: getString(
      record.customerName,
      record.customer_name,
      record.customer,
      record.clientName,
      record.client_name,
    ),

    startedAt: normalizeDate(
      record.startedAt ??
        record.started_at ??
        record.startTime ??
        record.start_time ??
        record.timestamp ??
        record.createdAt ??
        record.created_at,
    ),

    durationSec,

    messages:
      columnMessages.length > 0
        ? columnMessages
        : normalizeMessages(
            record.messages ?? record.transcript ?? record.conversation,
          ),
  };
}

function parseTextFile(
  filename: string,
  content: string,
): Record<string, unknown> {
  return {
    subject: filename.replace(/\.txt$/i, ""),
    channel: "CHAT",
    messages: content,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseConversationFile(
  filename: string,
  content: string,
): NormalizedConversation[] {
  if (!filename.trim()) {
    throw new Error("Filename is required.");
  }

  if (!content.trim()) {
    throw new Error("Uploaded file is empty.");
  }

  if (Buffer.byteLength(content, "utf8") > MAX_FILE_SIZE) {
    throw new Error("Uploaded file exceeds the 5 MB limit.");
  }

  const extension = filename.split(".").pop()?.toLowerCase();

  let records: unknown[];

  try {
    if (extension === "json") {
      const parsed: unknown = JSON.parse(content);

      if (Array.isArray(parsed)) {
        records = parsed;
      } else if (isRecord(parsed)) {
        if (Array.isArray(parsed.conversations)) {
          records = parsed.conversations;
        } else if (Array.isArray(parsed.data)) {
          records = parsed.data;
        } else {
          records = [parsed];
        }
      } else {
        throw new Error("JSON must contain a conversation object or array.");
      }
    } else if (extension === "csv") {
      records = parseCsv(content, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
        relax_column_count: false,
      }) as unknown[];
    } else if (extension === "txt") {
      records = [parseTextFile(filename, content)];
    } else {
      throw new Error("Unsupported file type. Upload JSON, CSV, or TXT.");
    }
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Import parsing failed: ${error.message}`);
    }

    throw new Error("Could not parse the uploaded file.");
  }

  if (records.length === 0 || records.length > MAX_CONVERSATIONS) {
    throw new Error("Import must contain between 1 and 500 conversations.");
  }

  return records.map((record, index) => {
    if (!isRecord(record)) {
      throw new Error(`Conversation ${index + 1} must be an object.`);
    }

    let normalized;

    try {
      normalized = normalizeRecord(record);
    } catch (error) {
      throw new Error(
        `Conversation ${index + 1}: ${
          error instanceof Error ? error.message : "Invalid conversation data."
        }`,
      );
    }

    const result = ConversationSchema.safeParse(normalized);

    if (!result.success) {
      throw new Error(
        `Conversation ${index + 1} is invalid: ${result.error.issues
          .map((issue) => issue.message)
          .join(", ")}`,
      );
    }

    return result.data;
  });
}
