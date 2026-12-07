import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import HumanReviewForm from "@/components/human-review-form";

type Props = {
  params: Promise<{ id: string }>;
};

type CriterionResult = {
  criterionId: string;
  score: number;
  explanation: string;
  evidence: string[];
  verdict: string;
};

async function EvaluationDetailContent({ params }: Props) {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  const organizationId = user.organizationId;

  if (!organizationId) {
    notFound();
  }

  const { id } = await params;

  const evaluation = await prisma.evaluation.findFirst({
    where: {
      id,
      organizationId,
    },
    include: {
      conversation: true,
      humanReview: true,
    },
  });

  if (!evaluation) {
    notFound();
  }

  const rawResults: unknown = evaluation.results;

  const results: CriterionResult[] = Array.isArray(rawResults)
    ? rawResults.filter(
        (item): item is CriterionResult =>
          typeof item === "object" &&
          item !== null &&
          "criterionId" in item &&
          typeof item.criterionId === "string" &&
          "score" in item &&
          typeof item.score === "number" &&
          "explanation" in item &&
          typeof item.explanation === "string" &&
          "evidence" in item &&
          Array.isArray(item.evidence) &&
          item.evidence.every(
            (evidence: unknown) => typeof evidence === "string",
          ) &&
          "verdict" in item &&
          typeof item.verdict === "string",
      )
    : [];

  return (
    <main className="w-full min-w-0 space-y-6 p-4 sm:space-y-8 sm:p-6 lg:p-8">
      {/* PAGE HEADER */}
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-bold text-gray-900 sm:text-3xl">
          Evaluation Details
        </h1>

        <p className="mt-2 break-words text-sm leading-6 text-gray-500">
          {evaluation.conversation.subject ||
            evaluation.conversation.externalId ||
            "Conversation evaluation"}
        </p>
      </div>

      {/* SCORE SUMMARY */}
      <section
        aria-label="Evaluation score summary"
        className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
          <p className="text-sm text-gray-500">Original AI Score</p>

          <p className="mt-2 break-words text-3xl font-bold tabular-nums text-gray-900">
            {evaluation.overallScore.toFixed(2)}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
          <p className="text-sm text-gray-500">AI Decision</p>

          <p className="mt-2 break-words text-xl font-semibold text-gray-900">
            {evaluation.passed ? "Passed" : "Needs Attention"}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5 sm:col-span-2 xl:col-span-1">
          <p className="text-sm text-gray-500">Human Final Score</p>

          <p className="mt-2 break-words text-3xl font-bold tabular-nums text-gray-900">
            {evaluation.humanReview
              ? evaluation.humanReview.finalScore.toFixed(2)
              : "Pending"}
          </p>
        </div>
      </section>

      {/* AI SUMMARY */}
      <section className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
        <h2 className="mb-3 text-base font-semibold text-gray-900 sm:text-lg">
          AI Summary
        </h2>

        <p className="break-words text-sm leading-7 text-gray-700">
          {evaluation.summary}
        </p>

        <div className="mt-5 grid min-w-0 grid-cols-1 gap-3 border-t border-gray-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          <MetadataItem label="Model" value={evaluation.modelId} />

          <MetadataItem
            label="Prompt version"
            value={String(evaluation.promptVersion)}
          />

          <MetadataItem
            label="Criteria version"
            value={String(evaluation.criteriaVersion)}
          />

          <MetadataItem label="Latency" value={`${evaluation.latencyMs} ms`} />

          <MetadataItem
            label="Input tokens"
            value={evaluation.inputTokens.toLocaleString("en-IN")}
          />

          <MetadataItem
            label="Output tokens"
            value={evaluation.outputTokens.toLocaleString("en-IN")}
          />
        </div>
      </section>

      {/* CRITERION RESULTS */}
      <section className="min-w-0 space-y-4">
        <h2 className="text-lg font-semibold text-gray-900">
          Criterion Results
        </h2>

        {results.map((item, index) => (
          <article
            key={`${item.criterionId}-${index}`}
            className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5"
          >
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
              <h3 className="min-w-0 flex-1 break-words font-semibold text-gray-900">
                {item.criterionId.replaceAll("_", " ")}
              </h3>

              <strong className="shrink-0 text-base tabular-nums text-gray-900">
                {item.score}/100
              </strong>
            </div>

            <p className="mt-3 break-words text-sm leading-6 text-gray-600">
              {item.explanation}
            </p>

            <div className="mt-3">
              <p className="text-xs font-medium text-gray-500">
                Evidence verdict
              </p>

              <p className="mt-1 break-words text-xs font-semibold text-gray-700">
                {item.verdict.replaceAll("_", " ")}
              </p>
            </div>

            {item.evidence.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-medium text-gray-500">
                  Supporting Evidence
                </p>

                {item.evidence.map((quote, evidenceIndex) => (
                  <blockquote
                    key={`${item.criterionId}-${evidenceIndex}`}
                    className="min-w-0 break-words rounded-r-lg border-l-2 border-indigo-300 bg-slate-50 py-2 pl-3 pr-3 text-sm leading-6 text-gray-600"
                  >
                    {quote}
                  </blockquote>
                ))}
              </div>
            )}
          </article>
        ))}

        {results.length === 0 && (
          <p className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-500">
            No criterion results available.
          </p>
        )}
      </section>

      {/* HUMAN REVIEW FORM */}
      <section className="min-w-0">
        <HumanReviewForm
          evaluationId={evaluation.id}
          aiScore={evaluation.overallScore}
          criteria={results}
          alreadyReviewed={Boolean(evaluation.humanReview)}
        />
      </section>

      {/* SAVED HUMAN REVIEW */}
      {evaluation.humanReview && (
        <section className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
          <h2 className="text-base font-semibold text-gray-900 sm:text-lg">
            Saved Human Review
          </h2>

          <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <MetadataItem
              label="Decision"
              value={evaluation.humanReview.decision.replaceAll("_", " ")}
            />

            <MetadataItem
              label="Final score"
              value={evaluation.humanReview.finalScore.toFixed(2)}
            />
          </div>

          <div className="mt-4">
            <p className="text-xs font-medium text-gray-500">Reviewer Notes</p>

            <p className="mt-2 break-words whitespace-pre-wrap text-sm leading-6 text-gray-600">
              {evaluation.humanReview.notes || "No reviewer notes."}
            </p>
          </div>

          <p className="mt-4 break-words text-xs text-gray-500">
            Review saved:{" "}
            {evaluation.humanReview.createdAt.toLocaleString("en-IN")}
          </p>
        </section>
      )}
    </main>
  );
}

function MetadataItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-gray-500">{label}</p>

      <p className="mt-1 break-words text-sm font-medium text-gray-800">
        {value}
      </p>
    </div>
  );
}

export default function EvaluationDetailPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <main className="min-h-60 p-4 sm:p-8">
          <p className="animate-pulse text-sm text-gray-500">
            Loading evaluation details...
          </p>
        </main>
      }
    >
      <EvaluationDetailContent params={params} />
    </Suspense>
  );
}
