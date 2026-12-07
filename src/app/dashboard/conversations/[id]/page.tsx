import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  FileText,
  Hash,
  Mail,
  MessageSquare,
  Phone,
  Sparkles,
  UserRound,
} from "lucide-react";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import EvaluateButton from "@/components/evaluate-button";

type Props = {
  params: Promise<{ id: string }>;
};

type ConversationMessage = {
  speaker?: string;
  text?: string;
  timestamp?: string;
};

type CsvRecord = {
  conversationId: string;
  customerMessage: string;
  agentResponse: string;
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getChannelIcon(channel: string) {
  switch (channel) {
    case "EMAIL":
      return <Mail size={18} />;
    case "CALL":
      return <Phone size={18} />;
    default:
      return <MessageSquare size={18} />;
  }
}

function getStatusStyle(status: string) {
  switch (status) {
    case "EVALUATED":
      return "border-blue-200 bg-blue-50 text-blue-700";
    case "REVIEWED":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "PROCESSING":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "FAILED":
      return "border-red-200 bg-red-50 text-red-700";
    default:
      return "border-slate-200 bg-slate-100 text-slate-600";
  }
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let insideQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const character = line[i];

    if (character === '"') {
      if (insideQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (character === "," && !insideQuotes) {
      values.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }

  values.push(current.trim());

  return values;
}

function getCsvRecords(messages: ConversationMessage[]): CsvRecord[] | null {
  const content = messages
    .map((message) => message.text || "")
    .filter(Boolean)
    .join("\n");

  if (!content.trim()) return null;

  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) return null;

  const headers = parseCsvLine(lines[0]).map((header) =>
    header
      .replace(/^\uFEFF/, "")
      .toLowerCase()
      .trim(),
  );

  const idIndex = headers.indexOf("conversation_id");
  const customerIndex = headers.indexOf("customer_message");
  const agentIndex = headers.indexOf("agent_response");

  if (idIndex === -1 || customerIndex === -1 || agentIndex === -1) {
    return null;
  }

  const records: CsvRecord[] = [];

  for (const line of lines.slice(1)) {
    const values = parseCsvLine(line);

    const conversationId = values[idIndex] || "";
    const customerMessage = values[customerIndex] || "";
    const agentResponse = values[agentIndex] || "";

    if (!conversationId && !customerMessage && !agentResponse) {
      continue;
    }

    records.push({
      conversationId,
      customerMessage,
      agentResponse,
    });
  }

  return records.length > 0 ? records : null;
}

function InfoCard({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-4 transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition group-hover:bg-blue-50 group-hover:text-blue-600">
          {icon}
        </div>

        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {label}
          </p>

          <p className="mt-1 truncate text-sm font-semibold text-slate-900">
            {value}
          </p>
        </div>
      </div>
    </div>
  );
}

function CsvPreview({ records }: { records: CsvRecord[] }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <FileSpreadsheet size={21} />
          </div>

          <div>
            <h2 className="text-base font-bold text-slate-900">
              Imported CSV Records
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Formatted preview of the uploaded conversation data
            </p>
          </div>
        </div>

        <span className="w-fit rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
          {records.length} records detected
        </span>
      </div>

      <div className="space-y-4 bg-slate-50/70 p-4 sm:p-6">
        {records.map((record, index) => (
          <article
            key={`${record.conversationId}-${index}`}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-xs font-bold text-blue-700">
                  {index + 1}
                </span>

                <span className="text-sm font-bold text-slate-900">
                  {record.conversationId || `Record ${index + 1}`}
                </span>
              </div>

              <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                CSV record
              </span>
            </div>

            <div className="grid gap-0 md:grid-cols-2">
              <div className="p-4 sm:p-5">
                <div className="mb-3 flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                    <UserRound size={15} />
                  </div>

                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Customer
                  </span>
                </div>

                <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">
                  {record.customerMessage || "No customer message"}
                </p>
              </div>

              <div className="border-t border-slate-100 bg-blue-50/40 p-4 md:border-l md:border-t-0 sm:p-5">
                <div className="mb-3 flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                    <MessageSquare size={15} />
                  </div>

                  <span className="text-xs font-bold uppercase tracking-wide text-blue-700">
                    Support Agent
                  </span>
                </div>

                <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">
                  {record.agentResponse || "No agent response"}
                </p>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="border-t border-amber-100 bg-amber-50/70 px-5 py-3">
        <p className="text-xs leading-5 text-amber-800">
          This is a formatted preview of the imported CSV data. Each row is
          displayed separately here; the database import structure is not
          changed by this preview.
        </p>
      </div>
    </section>
  );
}

function Transcript({ messages }: { messages: ConversationMessage[] }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-5 sm:px-6">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Conversation Transcript
          </h2>

          <p className="mt-1 text-xs text-slate-500">
            Original messages between the customer and support agent
          </p>
        </div>

        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <MessageSquare size={19} />
        </div>
      </div>

      <div className="space-y-5 bg-slate-50/70 p-4 sm:p-6">
        {messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
            <MessageSquare size={30} className="mx-auto text-slate-300" />

            <p className="mt-3 text-sm font-semibold text-slate-700">
              No messages available
            </p>

            <p className="mt-1 text-xs text-slate-500">
              There are no transcript messages for this conversation.
            </p>
          </div>
        ) : (
          messages.map((message, index) => {
            const speaker = (message.speaker || "").toLowerCase();

            const isAgent =
              speaker.includes("agent") || speaker.includes("support");

            return (
              <div
                key={`${index}-${message.timestamp || ""}`}
                className={`flex min-w-0 ${
                  isAgent ? "justify-end" : "justify-start"
                }`}
              >
                <div className="w-full max-w-[90%] sm:max-w-[75%]">
                  <div
                    className={`mb-2 flex items-center gap-2 ${
                      isAgent ? "justify-end" : "justify-start"
                    }`}
                  >
                    <span
                      className={`text-xs font-bold ${
                        isAgent ? "text-blue-700" : "text-slate-700"
                      }`}
                    >
                      {message.speaker || "Unknown"}
                    </span>

                    {message.timestamp && (
                      <span className="text-[11px] text-slate-400">
                        {message.timestamp}
                      </span>
                    )}
                  </div>

                  <div
                    className={`rounded-2xl border px-4 py-3 shadow-sm ${
                      isAgent
                        ? "rounded-tr-sm border-blue-200 bg-blue-50"
                        : "rounded-tl-sm border-slate-200 bg-white"
                    }`}
                  >
                    <p className="break-words whitespace-pre-wrap text-sm leading-7 text-slate-700">
                      {message.text || "No message content"}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

async function ConversationDetailContent({ params }: Props) {
  await connection();

  const user = await getCurrentUser();

  if (!user) {
    notFound();
  }

  const { id } = await params;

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
        take: 1,
        include: {
          humanReview: true,
        },
      },
    },
  });

  if (!conversation) {
    notFound();
  }

  const messages: ConversationMessage[] = Array.isArray(conversation.messages)
    ? (conversation.messages as ConversationMessage[])
    : [];

  const csvRecords = getCsvRecords(messages);
  const latestEvaluation = conversation.evaluations[0];

  const duration = conversation.durationSec
    ? `${Math.floor(conversation.durationSec / 60)}m ${
        conversation.durationSec % 60
      }s`
    : "Not available";

  const displayName = conversation.subject || "Untitled Conversation";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 pb-36 text-slate-900 sm:px-6 sm:py-8 sm:pb-36 lg:px-8">
      <div className="mx-auto w-full max-w-7xl space-y-7">
        {/* HEADER */}
        <header className="space-y-5">
          <Link
            href="/dashboard/conversations"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to conversations
          </Link>

          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <Sparkles size={15} className="text-blue-600" />
                <span className="text-xs font-bold uppercase tracking-widest text-blue-600">
                  Quality Intelligence
                </span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                Conversation Details
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                Review customer interactions, inspect support messages, and
                evaluate conversation quality.
              </p>
            </div>

            <span
              className={`inline-flex w-fit items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold ${getStatusStyle(
                conversation.status,
              )}`}
            >
              <span className="h-2 w-2 rounded-full bg-current" />
              {conversation.status.replaceAll("_", " ")}
            </span>
          </div>
        </header>

        {/* CONVERSATION INFORMATION */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <InfoCard
            icon={getChannelIcon(conversation.channel)}
            label="Channel"
            value={conversation.channel}
          />

          <InfoCard
            icon={<UserRound size={18} />}
            label="Customer"
            value={conversation.customerName || "Unknown"}
          />

          <InfoCard
            icon={<UserRound size={18} />}
            label="Support Agent"
            value={conversation.agentName || "Unknown"}
          />

          <InfoCard
            icon={<Clock3 size={18} />}
            label="Duration"
            value={duration}
          />
        </section>

        {/* OVERVIEW */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                {csvRecords ? (
                  <FileSpreadsheet size={23} />
                ) : (
                  <FileText size={23} />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  Conversation overview
                </p>

                <h2 className="mt-2 break-words text-lg font-bold text-slate-950 sm:text-xl">
                  {displayName}
                </h2>

                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
                    <CalendarDays size={15} />
                    {conversation.startedAt
                      ? formatDate(conversation.startedAt)
                      : "Date not available"}
                  </span>

                  <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
                    <MessageSquare size={15} />
                    {csvRecords
                      ? `${csvRecords.length} CSV records`
                      : `${messages.length} messages`}
                  </span>

                  <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
                    <Hash size={15} />
                    <span className="max-w-52 truncate">
                      {conversation.externalId || conversation.id}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TRANSCRIPT OR CSV PREVIEW */}
        {csvRecords ? (
          <CsvPreview records={csvRecords} />
        ) : (
          <Transcript messages={messages} />
        )}

        {/* LATEST EVALUATION */}
        {latestEvaluation && (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-5 sm:px-6">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles size={18} className="text-blue-600" />

                  <h2 className="text-base font-bold text-slate-950">
                    Latest AI Evaluation
                  </h2>
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  Automated conversation quality assessment
                </p>
              </div>

              {latestEvaluation.passed ? (
                <CheckCircle2 size={22} className="text-emerald-500" />
              ) : (
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  Needs attention
                </span>
              )}
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">
                    AI Quality Score
                  </p>

                  <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                    {latestEvaluation.overallScore.toFixed(1)}
                    <span className="ml-1 text-sm font-medium text-slate-400">
                      /100
                    </span>
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">
                    Evaluation Result
                  </p>

                  <p
                    className={`mt-2 text-xl font-bold ${
                      latestEvaluation.passed
                        ? "text-emerald-600"
                        : "text-red-600"
                    }`}
                  >
                    {latestEvaluation.passed ? "Passed" : "Needs Attention"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">
                    Evaluation Latency
                  </p>

                  <p className="mt-2 text-xl font-bold text-slate-950">
                    {latestEvaluation.latencyMs} ms
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Evaluation Summary
                </h3>

                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-slate-600">
                  {latestEvaluation.summary ||
                    "No evaluation summary available."}
                </p>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <Link
                  href={`/dashboard/evaluations/${latestEvaluation.id}`}
                  className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-blue-600 transition hover:text-blue-800"
                >
                  View full evaluation
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* NEW EVALUATION RESULTS APPEAR HERE */}
        <section>
          <EvaluateButton conversationId={conversation.id} />
        </section>
      </div>
    </main>
  );
}

export default function ConversationDetailPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 p-6">
          <div className="mx-auto max-w-7xl animate-pulse space-y-5">
            <div className="h-4 w-36 rounded bg-slate-200" />
            <div className="h-8 w-64 rounded bg-slate-200" />
            <div className="h-4 w-96 max-w-full rounded bg-slate-200" />

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-20 rounded-2xl bg-slate-200" />
              ))}
            </div>

            <div className="h-64 rounded-2xl bg-slate-200" />
            <div className="h-40 rounded-2xl bg-slate-200" />
          </div>
        </main>
      }
    >
      <ConversationDetailContent params={params} />
    </Suspense>
  );
}
