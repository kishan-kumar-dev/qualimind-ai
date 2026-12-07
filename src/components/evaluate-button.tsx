"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

type EvaluationData = {
  id: string;
  conversationId: string;
  score: number;
  passed: boolean;
  summary: string;
  results: Array<{
    criterionId: string;
    score: number;
    explanation: string;
    evidence: string[];
    verdict: string;
  }>;
  policyViolations: string[];
  modelId: string;
  promptVersion: number;
  criteriaVersion: number;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  createdAt: string;
};

type Props = {
  conversationId: string;
};

export default function EvaluateButton({ conversationId }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState<EvaluationData | null>(null);

  async function evaluateConversation() {
    if (loading) return;

    setLoading(true);
    setError("");
    setEvaluation(null);

    try {
      const response = await fetch(
        `/api/evaluations/${encodeURIComponent(conversationId)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
        },
      );

      const data = await response.json();

      if (!response.ok) {
        const details = typeof data.details === "string" ? data.details : "";

        throw new Error(
          details
            ? `${data.error || "Evaluation failed"}: ${details}`
            : data.error || "Evaluation failed.",
        );
      }

      if (!data.evaluation) {
        throw new Error("The server did not return evaluation results.");
      }

      setEvaluation(data.evaluation);
    } catch (err) {
      console.error("[EVALUATION_BUTTON_ERROR]", err);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while evaluating.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Evaluation button */}
      <button
        type="button"
        onClick={evaluateConversation}
        disabled={loading}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            Evaluating conversation...
          </>
        ) : (
          <>
            <Play className="h-4 w-4 shrink-0" />
            Run AI Evaluation
          </>
        )}
      </button>

      {/* Loading information */}
      {loading && (
        <div className="flex min-w-0 items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3 sm:p-4">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />

          <div className="min-w-0">
            <p className="text-sm font-semibold text-blue-900">
              AI evaluation in progress
            </p>

            <p className="mt-1 text-sm leading-6 text-blue-700">
              Analyzing conversation messages, retrieving relevant policies, and
              calculating quality scores. Please wait.
            </p>
          </div>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="flex min-w-0 items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 sm:p-4"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-red-800">
              Evaluation failed
            </p>

            <p className="mt-1 break-words text-sm leading-6 text-red-700">
              {error}
            </p>

            <button
              type="button"
              onClick={evaluateConversation}
              disabled={loading}
              className="mt-3 min-h-10 text-sm font-semibold text-red-800 underline hover:text-red-900 disabled:opacity-50"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Evaluation result */}
      {evaluation && (
        <section className="w-full min-w-0 space-y-6 overflow-hidden rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
          {/* Header */}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 shrink-0 text-blue-600" />

                <h2 className="text-lg font-bold text-gray-900">
                  AI Evaluation Results
                </h2>
              </div>

              <p className="mt-1 text-sm text-gray-500">
                Original AI-generated quality assessment
              </p>
            </div>

            <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              Completed
            </span>
          </div>

          {/* Score */}
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:p-5">
              <p className="text-sm font-medium text-gray-500">
                AI Quality Score
              </p>

              <div className="mt-2 flex flex-wrap items-end gap-2">
                <span className="break-all text-4xl font-bold tracking-tight text-gray-900">
                  {Number(evaluation.score).toFixed(2)}
                </span>

                <span className="pb-1 text-sm text-gray-500">/ 100</span>
              </div>
            </div>

            <div
              className={`min-w-0 rounded-xl border p-4 sm:p-5 ${
                evaluation.passed
                  ? "border-green-200 bg-green-50"
                  : "border-amber-200 bg-amber-50"
              }`}
            >
              <p className="text-sm font-medium text-gray-500">
                Evaluation Decision
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {evaluation.passed ? (
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-green-600" />
                ) : (
                  <ShieldAlert className="h-6 w-6 shrink-0 text-amber-600" />
                )}

                <span
                  className={`text-lg font-bold ${
                    evaluation.passed ? "text-green-800" : "text-amber-800"
                  }`}
                >
                  {evaluation.passed ? "Passed" : "Needs Attention"}
                </span>
              </div>
            </div>
          </div>

          {/* Summary */}
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-gray-900">AI Summary</h3>

            <p className="mt-2 break-words text-sm leading-7 text-gray-600">
              {evaluation.summary}
            </p>
          </div>

          {/* Criterion results */}
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-900">
                Criterion Results
              </h3>

              <span className="text-xs text-gray-500">
                {evaluation.results.length} criteria
              </span>
            </div>

            <div className="space-y-3">
              {evaluation.results.map((item) => (
                <div
                  key={item.criterionId}
                  className="min-w-0 rounded-xl border border-gray-200 p-3 sm:p-4"
                >
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                    <span className="min-w-0 flex-1 break-words font-semibold capitalize text-gray-900">
                      {item.criterionId.replaceAll("_", " ")}
                    </span>

                    <span className="shrink-0 rounded-lg bg-gray-100 px-3 py-1 text-sm font-bold text-gray-800">
                      {item.score}/100
                    </span>
                  </div>

                  <p className="mt-3 break-words text-sm leading-6 text-gray-600">
                    {item.explanation}
                  </p>

                  <div className="mt-3">
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Evidence status
                    </span>

                    <p className="mt-1 break-words text-sm font-medium text-gray-700">
                      {item.verdict.replaceAll("_", " ")}
                    </p>
                  </div>

                  {item.evidence.length > 0 && (
                    <div className="mt-3 min-w-0 rounded-lg bg-gray-50 p-3">
                      <p className="text-xs font-semibold text-gray-600">
                        Supporting evidence
                      </p>

                      <ul className="mt-2 space-y-2">
                        {item.evidence.map((quote, index) => (
                          <li
                            key={`${item.criterionId}-${index}`}
                            className="break-words border-l-2 border-blue-300 pl-3 text-sm italic leading-6 text-gray-600"
                          >
                            &quot;{quote}&quot;
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Policy violations */}
          {evaluation.policyViolations.length > 0 && (
            <div className="min-w-0 rounded-xl border border-red-200 bg-red-50 p-3 sm:p-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 shrink-0 text-red-600" />

                <h3 className="font-semibold text-red-800">
                  Potential Policy Violations
                </h3>
              </div>

              <ul className="mt-3 list-disc space-y-2 break-words pl-5 text-sm text-red-700">
                {evaluation.policyViolations.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {evaluation.policyViolations.length === 0 && (
            <div className="flex min-w-0 items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-sm leading-6 text-green-800">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <span>No potential policy violations were identified.</span>
            </div>
          )}

          {/* Metadata */}
          <div className="grid min-w-0 gap-3 border-t border-gray-100 pt-4 text-xs text-gray-500 sm:grid-cols-2">
            <p className="min-w-0 break-words">
              <span className="font-semibold text-gray-700">Model:</span>{" "}
              {evaluation.modelId}
            </p>

            <p>
              <span className="font-semibold text-gray-700">Latency:</span>{" "}
              {evaluation.latencyMs} ms
            </p>

            <p>
              <span className="font-semibold text-gray-700">Input tokens:</span>{" "}
              {evaluation.inputTokens}
            </p>

            <p>
              <span className="font-semibold text-gray-700">
                Output tokens:
              </span>{" "}
              {evaluation.outputTokens}
            </p>

            <p>
              <span className="font-semibold text-gray-700">
                Prompt version:
              </span>{" "}
              {evaluation.promptVersion}
            </p>

            <p>
              <span className="font-semibold text-gray-700">
                Criteria version:
              </span>{" "}
              {evaluation.criteriaVersion}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
