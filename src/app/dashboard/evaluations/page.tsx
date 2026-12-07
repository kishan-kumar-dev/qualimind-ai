import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

type Props = {
  searchParams: Promise<{
    search?: string;
    status?: string;
  }>;
};

function getReviewStatus(evaluation: {
  humanReview: {
    decision: string;
  } | null;
}) {
  return evaluation.humanReview
    ? evaluation.humanReview.decision.replaceAll("_", " ")
    : "Pending review";
}

function getReviewStyle(status: string) {
  if (status === "Pending review") {
    return "bg-amber-50 text-amber-700";
  }

  if (status.includes("ACCEPT")) {
    return "bg-green-50 text-green-700";
  }

  if (status.includes("OVERRIDE")) {
    return "bg-blue-50 text-blue-700";
  }

  if (status.includes("ESCALATE")) {
    return "bg-orange-50 text-orange-700";
  }

  return "bg-gray-100 text-gray-700";
}

function EvaluationsLoading() {
  return (
    <div className="w-full min-w-0 space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="h-8 w-64 animate-pulse rounded bg-gray-200" />
        <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded bg-gray-200" />
      </div>

      <div className="h-24 animate-pulse rounded-xl border border-gray-200 bg-white" />

      <div className="h-80 animate-pulse rounded-xl border border-gray-200 bg-white" />
    </div>
  );
}

async function EvaluationsContent({ searchParams }: Props) {
  // Request-time authentication and database access belong
  // inside this Suspense boundary.
  await connection();

  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;

  const search = (params.search ?? "").trim().slice(0, 200);
  const status = params.status ?? "all";

  const validStatuses = ["all", "pending", "reviewed"];

  const selectedStatus = validStatuses.includes(status) ? status : "all";

  const evaluations = await prisma.evaluation.findMany({
    where: {
      organizationId: user.organizationId,

      ...(selectedStatus === "reviewed"
        ? {
            humanReview: {
              isNot: null,
            },
          }
        : {}),

      ...(selectedStatus === "pending"
        ? {
            humanReview: null,
          }
        : {}),

      ...(search
        ? {
            OR: [
              {
                summary: {
                  contains: search,
                },
              },
              {
                modelId: {
                  contains: search,
                },
              },
              {
                conversation: {
                  is: {
                    OR: [
                      { subject: { contains: search } },
                      { externalId: { contains: search } },
                      { agentName: { contains: search } },
                      { customerName: { contains: search } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    },

    include: {
      conversation: {
        select: {
          id: true,
          externalId: true,
          subject: true,
          agentName: true,
          channel: true,
        },
      },

      humanReview: {
        select: {
          finalScore: true,
          decision: true,
          createdAt: true,
        },
      },
    },

    orderBy: {
      createdAt: "desc",
    },

    take: 50,
  });

  function formatDate(date: Date) {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  }

  return (
    <main className="w-full min-w-0 space-y-6 p-4 sm:p-6 lg:p-8">
      {/* PAGE HEADER */}
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-bold text-gray-900 sm:text-3xl">
          Evaluation History
        </h1>

        <p className="mt-2 text-sm leading-6 text-gray-500">
          AI evaluations and their separate human-review results.
        </p>
      </div>

      {/* SEARCH AND FILTER */}
      <section className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
        <form
          action="/dashboard/evaluations"
          method="GET"
          className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
        >
          <input
            type="search"
            name="search"
            defaultValue={search}
            maxLength={200}
            placeholder="Search conversation, agent, customer, or model"
            aria-label="Search evaluations"
            className="h-11 w-full min-w-0 rounded-lg border border-gray-300 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
          />

          <select
            name="status"
            defaultValue={selectedStatus}
            aria-label="Filter evaluations by review status"
            className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 sm:w-auto"
          >
            <option value="all">All evaluations</option>
            <option value="pending">Pending review</option>
            <option value="reviewed">Reviewed</option>
          </select>

          <button
            type="submit"
            className="h-11 w-full rounded-lg bg-slate-900 px-5 text-sm font-medium text-white transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 sm:w-auto"
          >
            Search
          </button>
        </form>
      </section>

      {/* EVALUATION COUNT */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-gray-900">
          Evaluation Records
        </h2>

        <span className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-medium text-indigo-700">
          {evaluations.length} records
        </span>
      </div>

      {/* EVALUATION TABLE AND MOBILE CARDS */}
      <div className="min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {/* MOBILE CARDS */}
        <div className="divide-y divide-gray-100 md:hidden">
          {evaluations.map((evaluation) => {
            const reviewStatus = getReviewStatus(evaluation);

            return (
              <article key={evaluation.id} className="min-w-0 space-y-3 p-4">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/dashboard/evaluations/${evaluation.id}`}
                      className="break-words text-sm font-semibold text-blue-600 hover:underline"
                    >
                      {evaluation.conversation.subject ||
                        evaluation.conversation.externalId ||
                        "Untitled conversation"}
                    </Link>

                    <p className="mt-1 break-all text-xs text-gray-500">
                      {evaluation.conversation.externalId}
                    </p>

                    <p className="mt-1 text-xs text-gray-500">
                      {evaluation.conversation.channel}
                    </p>
                  </div>

                  <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                    {evaluation.overallScore.toFixed(1)} AI
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-xs text-gray-500">Agent</p>

                    <p className="mt-1 break-words font-medium text-gray-800">
                      {evaluation.conversation.agentName || "Unknown"}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs text-gray-500">Human Score</p>

                    <p className="mt-1 font-medium text-gray-800">
                      {evaluation.humanReview
                        ? evaluation.humanReview.finalScore.toFixed(1)
                        : "—"}
                    </p>
                  </div>

                  <div className="col-span-2 min-w-0">
                    <p className="text-xs text-gray-500">Review Status</p>

                    <span
                      className={`mt-1 inline-flex max-w-full rounded-full px-2.5 py-1 text-xs font-medium ${getReviewStyle(
                        reviewStatus,
                      )}`}
                    >
                      {reviewStatus}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-gray-500">
                  Created: {formatDate(evaluation.createdAt)}
                </p>
              </article>
            );
          })}

          {evaluations.length === 0 && (
            <div className="p-8 text-center text-sm leading-6 text-gray-500">
              No evaluations found. Evaluate a conversation first.
            </div>
          )}
        </div>

        {/* DESKTOP TABLE */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="whitespace-nowrap p-4">Conversation</th>
                <th className="p-4">Agent</th>
                <th className="whitespace-nowrap p-4">AI Score</th>
                <th className="whitespace-nowrap p-4">Human Score</th>
                <th className="whitespace-nowrap p-4">Review Status</th>
                <th className="whitespace-nowrap p-4">Date</th>
              </tr>
            </thead>

            <tbody>
              {evaluations.map((evaluation) => {
                const reviewStatus = getReviewStatus(evaluation);

                return (
                  <tr
                    key={evaluation.id}
                    className="border-t border-gray-100 transition hover:bg-gray-50"
                  >
                    <td className="max-w-xs p-4">
                      <Link
                        href={`/dashboard/evaluations/${evaluation.id}`}
                        className="break-words font-medium text-blue-600 hover:underline"
                      >
                        {evaluation.conversation.subject ||
                          evaluation.conversation.externalId ||
                          "Untitled conversation"}
                      </Link>

                      <p className="mt-1 break-all text-xs text-gray-500">
                        {evaluation.conversation.externalId}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {evaluation.conversation.channel}
                      </p>
                    </td>

                    <td className="max-w-[160px] break-words p-4">
                      {evaluation.conversation.agentName || "Unknown"}
                    </td>

                    <td className="whitespace-nowrap p-4 font-semibold">
                      {evaluation.overallScore.toFixed(1)}
                    </td>

                    <td className="whitespace-nowrap p-4">
                      {evaluation.humanReview
                        ? evaluation.humanReview.finalScore.toFixed(1)
                        : "—"}
                    </td>

                    <td className="p-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getReviewStyle(
                          reviewStatus,
                        )}`}
                      >
                        {reviewStatus}
                      </span>
                    </td>

                    <td className="whitespace-nowrap p-4 text-gray-500">
                      {formatDate(evaluation.createdAt)}
                    </td>
                  </tr>
                );
              })}

              {evaluations.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-500">
                    No evaluations found. Evaluate a conversation first.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

export default function EvaluationsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<EvaluationsLoading />}>
      <EvaluationsContent searchParams={searchParams} />
    </Suspense>
  );
}
