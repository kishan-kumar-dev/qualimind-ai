import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  MessageSquare,
  UserRound,
  Mail,
  Phone,
  CheckCircle2,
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

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getChannelIcon(channel: string) {
  switch (channel) {
    case "EMAIL":
      return <Mail size={16} />;
    case "CALL":
      return <Phone size={16} />;
    default:
      return <MessageSquare size={16} />;
  }
}

function getStatusStyle(status: string) {
  switch (status) {
    case "EVALUATED":
      return "bg-blue-500/10 text-blue-400 border-blue-500/20";
    case "REVIEWED":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    case "PROCESSING":
      return "bg-amber-500/10 text-amber-400 border-amber-500/20";
    case "FAILED":
      return "bg-red-500/10 text-red-400 border-red-500/20";
    default:
      return "bg-slate-500/10 text-slate-400 border-slate-500/20";
  }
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

  const latestEvaluation = conversation.evaluations[0];

  return (
    <div className="min-h-screen w-full min-w-0 space-y-6 overflow-x-hidden bg-slate-950 p-4 text-white sm:space-y-7 sm:p-6 lg:p-8">
      {/* HEADER */}
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            href="/dashboard/conversations"
            className="mb-5 inline-flex min-h-10 items-center gap-2 text-sm text-slate-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
          >
            <ArrowLeft size={16} />
            Back to conversations
          </Link>

          <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">
            Conversation Details
          </h1>

          <p className="mt-2 max-w-2xl break-words text-sm leading-6 text-slate-400">
            Review customer interactions and run AI-powered quality evaluations.
          </p>
        </div>

        <span
          className={`inline-flex w-fit shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${getStatusStyle(
            conversation.status,
          )}`}
        >
          {conversation.status.replaceAll("_", " ")}
        </span>
      </div>

      {/* CONVERSATION INFORMATION */}
      <section className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
        <InfoCard
          icon={getChannelIcon(conversation.channel)}
          label="Channel"
          value={conversation.channel}
        />

        <InfoCard
          icon={<UserRound size={16} />}
          label="Customer"
          value={conversation.customerName || "Unknown"}
        />

        <InfoCard
          icon={<UserRound size={16} />}
          label="Support Agent"
          value={conversation.agentName || "Unknown"}
        />

        <InfoCard
          icon={<Clock3 size={16} />}
          label="Duration"
          value={
            conversation.durationSec
              ? `${Math.floor(conversation.durationSec / 60)}m ${
                  conversation.durationSec % 60
                }s`
              : "Not available"
          }
        />
      </section>

      {/* CONVERSATION SUMMARY */}
      <section className="min-w-0 rounded-2xl border border-white/10 bg-slate-900 p-4 sm:p-6">
        <div className="flex min-w-0 flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-lg font-semibold sm:text-xl">
              {conversation.subject || "Untitled Conversation"}
            </h2>

            <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={14} />
                {conversation.startedAt
                  ? formatDate(conversation.startedAt)
                  : "Date not available"}
              </span>

              <span>{messages.length} messages</span>

              <span className="break-all">ID: {conversation.externalId}</span>
            </div>
          </div>

          <div className="w-full min-w-0 lg:w-auto lg:shrink-0">
            <EvaluateButton conversationId={conversation.id} />
          </div>
        </div>
      </section>

      {/* TRANSCRIPT */}
      <section className="min-w-0 rounded-2xl border border-white/10 bg-slate-900 p-4 sm:p-6">
        <div className="mb-5 flex min-w-0 items-center justify-between gap-3 sm:mb-6">
          <div className="min-w-0">
            <h2 className="break-words text-base font-semibold sm:text-lg">
              Conversation Transcript
            </h2>

            <p className="mt-1 text-xs leading-5 text-slate-400 sm:text-sm">
              Original customer and agent messages
            </p>
          </div>

          <MessageSquare className="shrink-0 text-violet-400" size={21} />
        </div>

        {messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm leading-6 text-slate-400 sm:p-8">
            No messages found for this conversation.
          </div>
        ) : (
          <div className="min-w-0 space-y-4">
            {messages.map((message, index) => {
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
                  <div
                    className={`w-fit min-w-0 max-w-[95%] rounded-2xl border p-3 sm:max-w-[80%] sm:p-4 ${
                      isAgent
                        ? "border-violet-500/20 bg-violet-500/10"
                        : "border-white/10 bg-slate-800"
                    }`}
                  >
                    <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      <span
                        className={`break-words text-xs font-semibold ${
                          isAgent ? "text-violet-300" : "text-blue-300"
                        }`}
                      >
                        {message.speaker || "Unknown"}
                      </span>

                      {message.timestamp && (
                        <span className="break-words text-[11px] text-slate-500">
                          {message.timestamp}
                        </span>
                      )}
                    </div>

                    <p className="break-words whitespace-pre-wrap text-sm leading-6 text-slate-200 sm:leading-7">
                      {message.text || ""}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* LATEST EVALUATION */}
      {latestEvaluation && (
        <section className="min-w-0 rounded-2xl border border-white/10 bg-slate-900 p-4 sm:p-6">
          <div className="mb-5 flex min-w-0 items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-base font-semibold sm:text-lg">
                Latest AI Evaluation
              </h2>

              <p className="mt-1 text-xs leading-5 text-slate-400 sm:text-sm">
                Evaluation summary and quality score
              </p>
            </div>

            <CheckCircle2 className="shrink-0 text-emerald-400" size={22} />
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 sm:gap-4">
            <div className="min-w-0 rounded-xl border border-white/10 bg-slate-800 p-4">
              <p className="text-sm text-slate-400">AI Quality Score</p>

              <p className="mt-2 text-2xl font-bold tabular-nums text-white sm:text-3xl">
                {latestEvaluation.overallScore.toFixed(1)}
                <span className="text-base text-slate-500">/100</span>
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-white/10 bg-slate-800 p-4">
              <p className="text-sm text-slate-400">Result</p>

              <p
                className={`mt-2 text-xl font-bold ${
                  latestEvaluation.passed ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {latestEvaluation.passed ? "Passed" : "Failed"}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-white/10 bg-slate-800 p-4 sm:col-span-2 lg:col-span-1">
              <p className="text-sm text-slate-400">Evaluation Latency</p>

              <p className="mt-2 break-words text-xl font-bold tabular-nums text-white">
                {latestEvaluation.latencyMs} ms
              </p>
            </div>
          </div>

          <p className="mt-5 break-words text-sm leading-6 text-slate-300 sm:leading-7">
            {latestEvaluation.summary}
          </p>

          <Link
            href={`/dashboard/evaluations/${latestEvaluation.id}`}
            className="mt-5 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-violet-400 transition hover:text-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            View full evaluation
            <ArrowLeft className="rotate-180" size={15} />
          </Link>
        </section>
      )}
    </div>
  );
}

function InfoCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-slate-900 p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2 text-slate-400">
        {icon}
        <span className="text-sm">{label}</span>
      </div>

      <p className="break-words text-base font-semibold text-white sm:text-lg">
        {value}
      </p>
    </div>
  );
}

export default function ConversationDetailPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-950 p-4 text-white sm:p-8">
          <p className="animate-pulse text-sm text-slate-400">
            Loading conversation details...
          </p>
        </main>
      }
    >
      <ConversationDetailContent params={params} />
    </Suspense>
  );
}
