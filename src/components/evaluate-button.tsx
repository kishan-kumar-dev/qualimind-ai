"use client";

import { useState } from "react";

import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Loader2,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";

type Props = {
  conversationId: string;
};

type CriterionResult = {
  id?: string;
  name?: string;
  criterion?: string;
  criterionName?: string;
  score?: number;
  passed?: boolean;
  status?: string;
  feedback?: string;
  explanation?: string;
  reasoning?: string;
  evidence?: string | string[];
  weight?: number;
};

type PolicyViolation = {
  id?: string;
  policy?: string;
  name?: string;
  description?: string;
  severity?: string;
  evidence?: string;
};

type EvaluationResult = {
  score: number;
  passed: boolean;
  summary: string;
  results: CriterionResult[];
  policyViolations: PolicyViolation[];
  model?: string;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
};

function getFriendlyError(data: unknown): string {
  const payload =
    data && typeof data === "object" ? (data as Record<string, unknown>) : {};

  const code = typeof payload.code === "string" ? payload.code : "";

  const message = [payload.error, payload.details, payload.message]
    .filter((value): value is string => typeof value === "string")
    .join(" ");

  const normalized = `${code} ${message}`.toLowerCase();

  if (
    normalized.includes("gemini_daily_quota_exceeded") ||
    normalized.includes("generate_content_free_tier_requests") ||
    normalized.includes("daily quota") ||
    normalized.includes("quota exhausted")
  ) {
    return "Gemini's daily free-tier request quota has been exhausted. Please try again after the quota resets or check your Google AI Studio billing and quota limits.";
  }

  if (
    normalized.includes("503") ||
    normalized.includes("unavailable") ||
    normalized.includes("high demand") ||
    normalized.includes("overloaded")
  ) {
    return "The AI service is temporarily experiencing high demand. Please wait a moment and try again.";
  }

  if (
    normalized.includes("429") ||
    normalized.includes("quota") ||
    normalized.includes("rate limit")
  ) {
    return "The AI service has reached its temporary request limit. Please wait before trying again.";
  }

  if (
    normalized.includes("401") ||
    normalized.includes("403") ||
    normalized.includes("api key") ||
    normalized.includes("permission denied")
  ) {
    return "The AI service configuration needs attention. Please contact your administrator.";
  }

  if (
    normalized.includes("fetch failed") ||
    normalized.includes("network") ||
    normalized.includes("failed to fetch")
  ) {
    return "Unable to connect to the evaluation service. Check your connection and try again.";
  }

  return "We couldn't complete this evaluation. Please try again.";
}

function getArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function getText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeEvaluation(data: Record<string, unknown>): EvaluationResult {
  const nested =
    data.evaluation && typeof data.evaluation === "object"
      ? (data.evaluation as Record<string, unknown>)
      : data;

  const rawScore = nested.score ?? nested.overallScore;

  const score =
    typeof rawScore === "number" && Number.isFinite(rawScore) ? rawScore : 0;

  const rawResults = nested.results ?? nested.criteria;

  const rawViolations = nested.policyViolations ?? nested.policy_violations;

  const metadata =
    nested.metadata && typeof nested.metadata === "object"
      ? (nested.metadata as Record<string, unknown>)
      : {};

  return {
    score,
    passed: Boolean(nested.passed),
    summary:
      getText(nested.summary) ||
      getText(nested.overallSummary) ||
      "Evaluation completed. No summary was provided.",
    results: getArray<CriterionResult>(rawResults),
    policyViolations: getArray<PolicyViolation>(rawViolations),
    model: getText(nested.model) || getText(metadata.model),
    latencyMs:
      typeof nested.latencyMs === "number"
        ? nested.latencyMs
        : typeof metadata.latencyMs === "number"
          ? metadata.latencyMs
          : undefined,
    inputTokens:
      typeof nested.inputTokens === "number"
        ? nested.inputTokens
        : typeof metadata.inputTokens === "number"
          ? metadata.inputTokens
          : undefined,
    outputTokens:
      typeof nested.outputTokens === "number"
        ? nested.outputTokens
        : typeof metadata.outputTokens === "number"
          ? metadata.outputTokens
          : undefined,
  };
}

function getCriterionName(criterion: CriterionResult): string {
  return (
    criterion.name ||
    criterion.criterionName ||
    criterion.criterion ||
    "Evaluation criterion"
  );
}

function getCriterionFeedback(criterion: CriterionResult): string {
  return (
    criterion.feedback || criterion.explanation || criterion.reasoning || ""
  );
}

function getEvidence(evidence: CriterionResult["evidence"]): string[] {
  if (typeof evidence === "string") {
    return evidence ? [evidence] : [];
  }

  return Array.isArray(evidence)
    ? evidence.filter((item): item is string => typeof item === "string")
    : [];
}

async function readApiResponse(response: Response): Promise<unknown> {
  const responseText = await response.text();

  if (!responseText.trim()) {
    return {};
  }

  try {
    return JSON.parse(responseText);
  } catch {
    return {
      error: responseText,
    };
  }
}

function getHttpErrorMessage(status: number, data: unknown): string {
  const payload =
    data && typeof data === "object" ? (data as Record<string, unknown>) : {};

  // Check the specific quota error before generic HTTP 429 handling.
  if (
    payload.code === "GEMINI_DAILY_QUOTA_EXCEEDED" ||
    payload.error === "Gemini daily quota exhausted."
  ) {
    return (
      getText(payload.message) ||
      "Gemini's daily free-tier request quota has been exhausted. Please try again after the quota resets or check your Google AI Studio billing and quota limits."
    );
  }

  if (status === 503) {
    return "The AI service is temporarily unavailable because it is experiencing high demand. Please wait a moment and try again.";
  }

  if (status === 429) {
    return getFriendlyError(data);
  }

  if (status === 401 || status === 403) {
    return "You are not authorized to run this evaluation. Please check your account permissions.";
  }

  if (status === 404) {
    return "The evaluation endpoint or conversation could not be found. Please refresh the page and try again.";
  }

  if (status === 409) {
    return "This conversation is already being evaluated. Please wait for the current evaluation to finish.";
  }

  if (status >= 500) {
    return "The evaluation server encountered an error. Please try again later.";
  }

  return getFriendlyError(data);
}

export default function EvaluateButton({ conversationId }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isDailyQuotaExceeded, setIsDailyQuotaExceeded] = useState(false);

  const [result, setResult] = useState<EvaluationResult | null>(null);

  async function evaluateConversation() {
    if (loading || isDailyQuotaExceeded) {
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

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

      const data = await readApiResponse(response);

      if (!response.ok) {
        console.error("[EVALUATION_ERROR]", {
          status: response.status,
          statusText: response.statusText,
          response: data,
        });

        const payload =
          data && typeof data === "object"
            ? (data as Record<string, unknown>)
            : {};

        const dailyQuotaExceeded =
          payload.code === "GEMINI_DAILY_QUOTA_EXCEEDED" ||
          payload.error === "Gemini daily quota exhausted.";

        if (dailyQuotaExceeded) {
          setIsDailyQuotaExceeded(true);
        }

        throw new Error(getHttpErrorMessage(response.status, data));
      }

      if (!data || typeof data !== "object") {
        throw new Error("The evaluation service returned an invalid response.");
      }

      const payload = data as Record<string, unknown>;

      setResult(normalizeEvaluation(payload));
    } catch (err) {
      console.error("[EVALUATION_REQUEST_FAILED]", err);

      setError(
        err instanceof Error
          ? err.message
          : "We couldn't complete this evaluation. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* FIXED FLOATING EVALUATION BUTTON */}
      <div className="fixed bottom-5 right-4 z-[60] sm:bottom-7 sm:right-7">
        <button
          type="button"
          onClick={evaluateConversation}
          disabled={loading || isDailyQuotaExceeded}
          aria-label={
            isDailyQuotaExceeded
              ? "Gemini daily quota exhausted"
              : loading
                ? "AI evaluation in progress"
                : "Run AI Evaluation"
          }
          className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-2xl border border-blue-400/30 bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-xl shadow-blue-900/25 transition duration-200 hover:-translate-y-1 hover:from-blue-800 hover:via-blue-700 hover:to-indigo-700 hover:shadow-2xl hover:shadow-blue-900/30 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 sm:px-6"
        >
          {loading ? (
            <>
              <Loader2 size={19} className="animate-spin" />
              <span>Evaluating...</span>
            </>
          ) : isDailyQuotaExceeded ? (
            <>
              <AlertCircle size={19} />
              <span>Daily Quota Reached</span>
            </>
          ) : (
            <>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 transition group-hover:bg-white/25">
                <Sparkles size={18} />
              </span>

              <span>Run AI Evaluation</span>
            </>
          )}
        </button>
      </div>

      {/* LOADING STATUS */}
      {loading && (
        <section
          aria-live="polite"
          className="mt-6 overflow-hidden rounded-2xl border border-blue-100 bg-blue-50/70 p-5 sm:p-6"
        >
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <Loader2 size={22} className="animate-spin" />
            </div>

            <div>
              <h3 className="text-sm font-bold text-blue-950">
                AI evaluation in progress
              </h3>

              <p className="mt-1 text-sm leading-6 text-blue-800">
                Analyzing the conversation, checking quality criteria, and
                reviewing compliance policies. Please wait.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* FRIENDLY ERROR */}
      {error && !loading && (
        <section
          role="alert"
          className={`mt-6 overflow-hidden rounded-2xl border p-5 shadow-sm sm:p-6 ${
            isDailyQuotaExceeded
              ? "border-red-200 bg-red-50"
              : "border-amber-200 bg-amber-50"
          }`}
        >
          <div className="flex items-start gap-4">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                isDailyQuotaExceeded
                  ? "bg-red-100 text-red-700"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              <AlertCircle size={22} />
            </div>

            <div className="min-w-0 flex-1">
              <h3
                className={`text-sm font-bold ${
                  isDailyQuotaExceeded ? "text-red-950" : "text-amber-950"
                }`}
              >
                {isDailyQuotaExceeded
                  ? "Gemini Daily Quota Exhausted"
                  : "Evaluation could not be completed"}
              </h3>

              <p
                className={`mt-2 text-sm leading-6 ${
                  isDailyQuotaExceeded ? "text-red-800" : "text-amber-800"
                }`}
              >
                {error}
              </p>

              {isDailyQuotaExceeded ? (
                <p className="mt-3 text-xs leading-5 text-red-700">
                  Your evaluation data has not been scored or saved. Wait for
                  the daily quota reset or check your Google AI Studio billing
                  and quota limits.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={evaluateConversation}
                  disabled={loading}
                  className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-800 disabled:opacity-60"
                >
                  <RefreshCw size={14} />
                  Try again
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* EVALUATION RESULTS */}
      {result && !loading && (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Sparkles size={21} />
              </div>

              <div>
                <h2 className="text-base font-bold text-slate-950">
                  AI Evaluation Results
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Automated conversation quality assessment
                </p>
              </div>
            </div>

            <span
              className={`inline-flex w-fit items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${
                result.passed
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {result.passed ? (
                <CheckCircle2 size={14} />
              ) : (
                <XCircle size={14} />
              )}

              {result.passed ? "Passed" : "Needs Attention"}
            </span>
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            {/* SCORE CARDS */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Overall Quality Score
                </p>

                <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                  {result.score.toFixed(1)}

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
                    result.passed ? "text-emerald-600" : "text-amber-600"
                  }`}
                >
                  {result.passed ? "Passed" : "Needs Attention"}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Evaluation Latency
                </p>

                <p className="mt-2 text-xl font-bold text-slate-950">
                  {typeof result.latencyMs === "number"
                    ? `${result.latencyMs} ms`
                    : "Not available"}
                </p>
              </div>
            </div>

            {/* SUMMARY */}
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Evaluation Summary
              </h3>

              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-slate-600">
                {result.summary}
              </p>
            </div>

            {/* CRITERIA */}
            {result.results.length > 0 && (
              <div className="border-t border-slate-100 pt-5">
                <h3 className="text-sm font-bold text-slate-900">
                  Quality Criteria Results
                </h3>

                <div className="mt-4 space-y-3">
                  {result.results.map((criterion, index) => {
                    const name = getCriterionName(criterion);
                    const feedback = getCriterionFeedback(criterion);
                    const evidence = getEvidence(criterion.evidence);

                    const passed =
                      criterion.passed ??
                      criterion.status?.toLowerCase() === "passed";

                    return (
                      <article
                        key={criterion.id || `${name}-${index}`}
                        className="rounded-xl border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900">
                            {name}
                          </h4>

                          <div className="flex items-center gap-3">
                            {typeof criterion.score === "number" && (
                              <span className="text-sm font-bold text-slate-700">
                                {criterion.score}
                              </span>
                            )}

                            {typeof passed === "boolean" && (
                              <span
                                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                  passed
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {passed ? "Passed" : "Needs attention"}
                              </span>
                            )}
                          </div>
                        </div>

                        {feedback && (
                          <p className="mt-3 text-sm leading-6 text-slate-600">
                            {feedback}
                          </p>
                        )}

                        {evidence.length > 0 && (
                          <div className="mt-3 rounded-lg bg-slate-50 p-3">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                              Evidence
                            </p>

                            {evidence.map((item, evidenceIndex) => (
                              <p
                                key={evidenceIndex}
                                className="mt-2 whitespace-pre-wrap break-words text-xs leading-6 text-slate-600"
                              >
                                {item}
                              </p>
                            ))}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* POLICY VIOLATIONS */}
            {result.policyViolations.length > 0 && (
              <div className="border-t border-slate-100 pt-5">
                <h3 className="text-sm font-bold text-slate-900">
                  Policy Violations
                </h3>

                <div className="mt-4 space-y-3">
                  {result.policyViolations.map((violation, index) => (
                    <article
                      key={violation.id || index}
                      className="rounded-xl border border-red-200 bg-red-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-red-900">
                          {violation.policy ||
                            violation.name ||
                            "Policy violation"}
                        </h4>

                        {violation.severity && (
                          <span className="rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-700">
                            {violation.severity}
                          </span>
                        )}
                      </div>

                      {violation.description && (
                        <p className="mt-2 text-sm leading-6 text-red-800">
                          {violation.description}
                        </p>
                      )}

                      {violation.evidence && (
                        <p className="mt-2 text-xs leading-6 text-red-700">
                          Evidence: {violation.evidence}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* METADATA */}
            {(result.model ||
              result.inputTokens !== undefined ||
              result.outputTokens !== undefined) && (
              <div className="border-t border-slate-100 pt-5">
                <h3 className="text-sm font-bold text-slate-900">
                  Evaluation Metadata
                </h3>

                <div className="mt-3 flex flex-wrap gap-2">
                  {result.model && (
                    <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
                      Model: {result.model}
                    </span>
                  )}

                  {result.inputTokens !== undefined && (
                    <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
                      Input tokens: {result.inputTokens}
                    </span>
                  )}

                  {result.outputTokens !== undefined && (
                    <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
                      Output tokens: {result.outputTokens}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* FOOTER */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <p className="inline-flex items-center gap-2 text-xs text-slate-400">
                <Clock3 size={14} />
                Evaluation completed
              </p>

              <button
                type="button"
                onClick={evaluateConversation}
                disabled={isDailyQuotaExceeded}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw size={14} />
                Run again
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
