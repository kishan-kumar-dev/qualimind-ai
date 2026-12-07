import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import ConversationImport from "@/components/conversation-import";

type Props = {
  searchParams: Promise<{
    search?: string;
    status?: string;
  }>;
};

const validStatuses = [
  "PENDING",
  "PROCESSING",
  "EVALUATED",
  "REVIEWED",
  "FAILED",
] as const;

type ConversationStatus = (typeof validStatuses)[number];

function isValidStatus(status: string): status is ConversationStatus {
  return validStatuses.includes(status as ConversationStatus);
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getStatusStyle(status: string) {
  switch (status) {
    case "EVALUATED":
      return "bg-green-50 text-green-700";
    case "REVIEWED":
      return "bg-blue-50 text-blue-700";
    case "PROCESSING":
      return "bg-yellow-50 text-yellow-700";
    case "FAILED":
      return "bg-red-50 text-red-700";
    default:
      return "bg-amber-50 text-amber-700";
  }
}

function ConversationsLoading() {
  return (
    <div className="w-full min-w-0 space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
        <div className="mt-3 h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="mt-3 h-4 w-72 max-w-full animate-pulse rounded bg-slate-200" />
      </div>

      <div className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />

      <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}

async function ConversationsContent({ searchParams }: Props) {
  // Request-time data access stays inside the Suspense boundary.
  await connection();

  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;
  const search = (params.search ?? "").trim().slice(0, 200);
  const requestedStatus = params.status ?? "";
  const status = isValidStatus(requestedStatus) ? requestedStatus : "";

  const conversations = await prisma.conversation.findMany({
    where: {
      organizationId: user.organizationId,

      ...(status
        ? {
            status,
          }
        : {}),

      ...(search
        ? {
            OR: [
              { subject: { contains: search } },
              { agentName: { contains: search } },
              { customerName: { contains: search } },
              { externalId: { contains: search } },
            ],
          }
        : {}),
    },

    orderBy: {
      createdAt: "desc",
    },

    take: 50,

    select: {
      id: true,
      externalId: true,
      subject: true,
      channel: true,
      status: true,
      agentName: true,
      customerName: true,
      createdAt: true,
    },
  });

  return (
    <div className="w-full min-w-0 space-y-6 p-4 sm:space-y-7 sm:p-6 lg:p-8">
      {/* PAGE HEADING */}
      <div className="min-w-0">
        <p className="text-xs font-medium tracking-wide text-indigo-600 sm:text-sm">
          QUALITY MANAGEMENT
        </p>

        <h1 className="mt-2 break-words text-2xl font-bold text-slate-900 sm:text-3xl">
          Conversations
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
          Import, search, and manage customer support conversations.
        </p>
      </div>

      {/* CONVERSATION IMPORT */}
      <ConversationImport />

      {/* CONVERSATION HISTORY */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 sm:text-lg">
              Conversation History
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Showing up to 50 conversations from your organization.
            </p>
          </div>

          <span className="w-fit shrink-0 rounded-full bg-indigo-50 px-3 py-1 text-sm font-medium text-indigo-700">
            {conversations.length} records
          </span>
        </div>

        {/* SEARCH AND STATUS FILTERS */}
        <form
          action="/dashboard/conversations"
          method="GET"
          className="mt-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
        >
          <input
            name="search"
            type="search"
            defaultValue={search}
            maxLength={200}
            placeholder="Search subject, agent, customer, or ID"
            aria-label="Search conversations"
            className="h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10"
          />

          <select
            name="status"
            defaultValue={status}
            aria-label="Filter by conversation status"
            className="h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 sm:w-auto"
          >
            <option value="">All statuses</option>

            {validStatuses.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="h-11 w-full rounded-lg bg-slate-900 px-5 text-sm font-medium text-white transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 sm:w-auto"
          >
            Search
          </button>
        </form>

        {/* MOBILE CONVERSATION CARDS */}
        <div className="mt-5 divide-y divide-slate-100 md:hidden">
          {conversations.map((conversation) => (
            <article
              key={conversation.id}
              className="min-w-0 py-4 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/dashboard/conversations/${conversation.id}`}
                    className="break-words text-sm font-semibold text-indigo-700 hover:underline"
                  >
                    {conversation.subject || "Untitled conversation"}
                  </Link>

                  <p className="mt-1 break-all text-xs text-slate-400">
                    {conversation.externalId || conversation.id.slice(0, 8)}
                  </p>
                </div>

                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${getStatusStyle(
                    conversation.status,
                  )}`}
                >
                  {conversation.status}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                <div className="min-w-0">
                  <p className="text-xs text-slate-400">Channel</p>
                  <p className="mt-1 break-words font-medium text-slate-700">
                    {conversation.channel}
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="text-xs text-slate-400">Agent</p>
                  <p className="mt-1 break-words font-medium text-slate-700">
                    {conversation.agentName || "—"}
                  </p>
                </div>

                <div className="col-span-2 min-w-0">
                  <p className="text-xs text-slate-400">Customer</p>
                  <p className="mt-1 break-words font-medium text-slate-700">
                    {conversation.customerName || "—"}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-400">
                Created: {formatDate(conversation.createdAt)}
              </p>
            </article>
          ))}

          {conversations.length === 0 && (
            <div className="py-12 text-center text-sm leading-6 text-slate-500">
              No conversations found. Import a JSON, CSV, or TXT file to get
              started.
            </div>
          )}
        </div>

        {/* DESKTOP CONVERSATION TABLE */}
        <div className="mt-5 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="whitespace-nowrap px-3 py-3">Conversation</th>
                <th className="px-3 py-3">Channel</th>
                <th className="px-3 py-3">Agent</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Status</th>
                <th className="whitespace-nowrap px-3 py-3">Created</th>
              </tr>
            </thead>

            <tbody>
              {conversations.map((conversation) => (
                <tr
                  key={conversation.id}
                  className="border-b border-slate-100 transition hover:bg-slate-50"
                >
                  <td className="max-w-xs px-3 py-4">
                    <Link
                      href={`/dashboard/conversations/${conversation.id}`}
                      className="break-words font-medium text-indigo-700 hover:underline"
                    >
                      {conversation.subject || "Untitled conversation"}
                    </Link>

                    <p className="mt-1 break-all text-xs text-slate-400">
                      {conversation.externalId || conversation.id.slice(0, 8)}
                    </p>
                  </td>

                  <td className="px-3 py-4">{conversation.channel}</td>

                  <td className="max-w-[160px] break-words px-3 py-4">
                    {conversation.agentName || "—"}
                  </td>

                  <td className="max-w-[160px] break-words px-3 py-4">
                    {conversation.customerName || "—"}
                  </td>

                  <td className="px-3 py-4">
                    <span
                      className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ${getStatusStyle(
                        conversation.status,
                      )}`}
                    >
                      {conversation.status}
                    </span>
                  </td>

                  <td className="whitespace-nowrap px-3 py-4 text-slate-500">
                    {formatDate(conversation.createdAt)}
                  </td>
                </tr>
              ))}

              {conversations.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-12 text-center text-slate-500"
                  >
                    No conversations found. Import a JSON, CSV, or TXT file to
                    get started.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function ConversationsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<ConversationsLoading />}>
      <ConversationsContent searchParams={searchParams} />
    </Suspense>
  );
}
