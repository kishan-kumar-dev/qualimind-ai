import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { FileText, Database, Plus, Search, BookOpen } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import KnowledgeUpload from "@/components/knowledge-upload";

function KnowledgeLoading() {
  return (
    <div className="w-full min-w-0 space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="h-4 w-40 animate-pulse rounded bg-gray-200" />
        <div className="mt-3 h-8 w-56 animate-pulse rounded bg-gray-200" />
        <div className="mt-3 h-4 w-72 max-w-full animate-pulse rounded bg-gray-200" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-32 animate-pulse rounded-xl border border-gray-200 bg-white"
          />
        ))}
      </div>

      <div className="h-40 animate-pulse rounded-xl border border-gray-200 bg-white" />
      <div className="h-72 animate-pulse rounded-xl border border-gray-200 bg-white" />
    </div>
  );
}

async function KnowledgeContent() {
  // Keep request-specific authentication and database access
  // inside the Suspense boundary.
  await connection();

  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const organizationId = user.organizationId;

  if (!organizationId) {
    redirect("/login");
  }

  const documents = await prisma.knowledgeDocument.findMany({
    where: {
      organizationId,
    },
    orderBy: {
      createdAt: "desc",
    },
    select: {
      id: true,
      title: true,
      filename: true,
      status: true,
      chunkCount: true,
      createdAt: true,
    },
  });

  const totalDocuments = documents.length;

  const readyDocuments = documents.filter(
    (document) => document.status === "READY",
  ).length;

  const processingDocuments = documents.filter(
    (document) => document.status === "PROCESSING",
  ).length;

  const failedDocuments = documents.filter(
    (document) => document.status === "FAILED",
  ).length;

  const totalChunks = documents.reduce(
    (total, document) => total + document.chunkCount,
    0,
  );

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
      case "READY":
        return "bg-green-100 text-green-700";
      case "PROCESSING":
        return "bg-yellow-100 text-yellow-700";
      case "FAILED":
        return "bg-red-100 text-red-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  }

  return (
    <div className="w-full min-w-0 space-y-6 p-4 sm:space-y-8 sm:p-6 lg:p-8">
      {/* PAGE HEADER */}
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
            <Link href="/dashboard" className="transition hover:text-blue-600">
              Dashboard
            </Link>

            <span aria-hidden="true">/</span>
            <span>Knowledge Base</span>
          </div>

          <h1 className="mt-3 break-words text-2xl font-bold text-gray-900 sm:text-3xl">
            Knowledge Base
          </h1>

          <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-500">
            Manage company policies, FAQs, product documentation, and compliance
            guidelines used by AI evaluations.
          </p>
        </div>

        <a
          href="#upload-document"
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:w-auto"
        >
          <Plus size={18} aria-hidden="true" />
          Upload Document
        </a>
      </div>

      {/* STATISTICS */}
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Documents"
          value={totalDocuments}
          description="Uploaded knowledge documents"
          icon={<FileText size={21} />}
          iconColor="bg-blue-100 text-blue-600"
        />

        <StatCard
          title="Ready Documents"
          value={readyDocuments}
          description="Available for AI retrieval"
          icon={<BookOpen size={21} />}
          iconColor="bg-green-100 text-green-600"
        />

        <StatCard
          title="Total Chunks"
          value={totalChunks}
          description="Indexed knowledge segments"
          icon={<Database size={21} />}
          iconColor="bg-purple-100 text-purple-600"
        />

        <StatCard
          title="Processing / Failed"
          value={`${processingDocuments} / ${failedDocuments}`}
          description="Processing and failed documents"
          icon={<Search size={21} />}
          iconColor="bg-orange-100 text-orange-600"
        />
      </div>

      {/* UPLOAD DOCUMENT */}
      <section
        id="upload-document"
        className="min-w-0 scroll-mt-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <div className="mb-5">
          <h2 className="text-base font-semibold text-gray-900 sm:text-lg">
            Upload Knowledge Document
          </h2>

          <p className="mt-1 text-sm leading-6 text-gray-500">
            Upload TXT or Markdown files. Documents are split into chunks,
            converted into embeddings, and indexed in Qdrant.
          </p>
        </div>

        <KnowledgeUpload />
      </section>

      {/* DOCUMENTS */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex min-w-0 flex-col gap-2 border-b border-gray-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-gray-900 sm:text-lg">
              Knowledge Documents
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Documents belonging to your organization.
            </p>
          </div>

          <span className="shrink-0 text-sm text-gray-500">
            {totalDocuments} documents
          </span>
        </div>

        {documents.length === 0 ? (
          <div className="px-4 py-12 text-center sm:px-6 sm:py-16">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <FileText size={26} aria-hidden="true" />
            </div>

            <h3 className="mt-4 text-base font-semibold text-gray-900">
              No documents found
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
              Your knowledge base is currently empty. Upload your first policy,
              FAQ, or product document to get started.
            </p>

            <a
              href="#upload-document"
              className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              <Plus size={17} aria-hidden="true" />
              Upload First Document
            </a>
          </div>
        ) : (
          <>
            {/* MOBILE DOCUMENT CARDS */}
            <div className="divide-y divide-gray-100 md:hidden">
              {documents.map((document) => (
                <div key={document.id} className="min-w-0 p-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                      <FileText size={19} aria-hidden="true" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium text-gray-900">
                        {document.title}
                      </p>

                      <p className="mt-1 break-all text-xs leading-5 text-gray-500">
                        {document.filename}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(
                            document.status,
                          )}`}
                        >
                          {document.status}
                        </span>

                        <span className="text-xs text-gray-500">
                          {document.chunkCount} chunks
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-5 text-gray-500">
                        Uploaded: {formatDate(document.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* DESKTOP DOCUMENT TABLE */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Document</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 font-semibold">Chunks</th>
                    <th className="px-6 py-4 font-semibold">Uploaded</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {documents.map((document) => (
                    <tr
                      key={document.id}
                      className="transition hover:bg-gray-50"
                    >
                      <td className="px-6 py-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                            <FileText size={19} aria-hidden="true" />
                          </div>

                          <div className="min-w-0">
                            <p className="max-w-xs truncate font-medium text-gray-900">
                              {document.title}
                            </p>

                            <p className="mt-1 max-w-xs truncate text-xs text-gray-500">
                              {document.filename}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(
                            document.status,
                          )}`}
                        >
                          {document.status}
                        </span>
                      </td>

                      <td className="px-6 py-4 font-medium text-gray-700">
                        {document.chunkCount}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-gray-500">
                        {formatDate(document.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

type StatCardProps = {
  title: string;
  value: string | number;
  description: string;
  icon: ReactNode;
  iconColor: string;
};

function StatCard({
  title,
  value,
  description,
  icon,
  iconColor,
}: StatCardProps) {
  return (
    <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="min-w-0 break-words text-sm font-medium text-gray-500">
          {title}
        </p>

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconColor}`}
        >
          {icon}
        </div>
      </div>

      <p className="mt-4 break-words text-2xl font-bold tabular-nums text-gray-900 sm:text-3xl">
        {value}
      </p>

      <p className="mt-1 break-words text-xs leading-5 text-gray-500">
        {description}
      </p>
    </div>
  );
}

export default function KnowledgePage() {
  return (
    <Suspense fallback={<KnowledgeLoading />}>
      <KnowledgeContent />
    </Suspense>
  );
}
