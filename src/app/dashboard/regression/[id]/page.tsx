"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Coins,
  Database,
  FileText,
  Loader2,
  ShieldCheck,
  Target,
  XCircle,
} from "lucide-react";

type RegressionStatus = "RUNNING" | "PASSED" | "FAILED" | "ERROR";

type ScenarioResult = {
  id: string;
  scenario: {
    id: string;
    name: string;
    description: string | null;
    expectedScore: number;
    expectedPassed: boolean;
    expectedPolicyViolations: unknown;
    notes: string | null;
  } | null;
  expected: {
    score: number;
    passed: boolean;
  };
  actual: {
    score: number | null;
    passed: boolean | null;
    criteria: unknown;
  };
  scoreDeviation: number | null;
  classification: string | null;
  performance: {
    latencyMs: number | null;
    inputTokens: number | null;
    outputTokens: number | null;
  };
  details: unknown;
  errorMessage: string | null;
  createdAt: string;
};

type RegressionRun = {
  id: string;
  status: RegressionStatus;
  modelId: string;
  totalScenarios: number;
  completedScenarios: number;
  failedScenarios: number;
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  f1Score?: number | null;
  averageScoreDeviation: number | null;
  agreementRate: number | null;
  truePositives: number;
  falsePositives: number;
  trueNegatives: number;
  falseNegatives: number;
  passedGate: boolean | null;
  thresholds: unknown;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number | null;
  latencyMs: number | null;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  dataset?: {
    id: string;
    name: string;
    description: string | null;
    version: number;
    isActive: boolean;
  };
  modelConfiguration?: {
    id: string;
    name: string;
    provider: string;
    modelId: string;
    version: number;
    temperature: number;
    maxOutputTokens: number;
    isActive: boolean;
  };
  createdBy?: {
    id: string;
    name: string | null;
    email: string;
    role: string;
  };
  resultSummary: {
    total: number;
    completed: number;
    failed: number;
    successful: number;
    executionErrors: number;
    correctPredictions: number;
    incorrectPredictions: number;
  };
  results: ScenarioResult[];
};

type ApiResponse = {
  success: boolean;
  data: RegressionRun;
  error?: string;
};

function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return `${(value * 100).toFixed(2)}%`;
}

function formatScore(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return value.toFixed(2);
}

function formatDate(value: string | null): string {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString();
}

function formatDuration(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  if (value < 1000) {
    return `${Math.round(value)} ms`;
  }

  return `${(value / 1000).toFixed(2)} sec`;
}

function formatCost(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return `$${value.toFixed(6)}`;
}

function StatusBadge({ status }: { status: RegressionStatus }) {
  const styles: Record<RegressionStatus, string> = {
    RUNNING: "bg-blue-50 text-blue-700 border-blue-200",
    PASSED: "bg-emerald-50 text-emerald-700 border-emerald-200",
    FAILED: "bg-red-50 text-red-700 border-red-200",
    ERROR: "bg-orange-50 text-orange-700 border-orange-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold ${styles[status]}`}
    >
      {status === "RUNNING" && (
        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
      )}
      {status === "PASSED" && <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />}
      {status === "FAILED" && <XCircle className="mr-1.5 h-3.5 w-3.5" />}
      {status === "ERROR" && <AlertCircle className="mr-1.5 h-3.5 w-3.5" />}
      {status}
    </span>
  );
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: React.ElementType;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 break-words text-2xl font-bold text-slate-900">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

function JsonValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <span className="text-slate-400">No data available</span>;
  }

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return <span className="break-words">{String(value)}</span>;
  }

  return (
    <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-700">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function CriteriaResults({ value }: { value: unknown }) {
  if (!Array.isArray(value) || value.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No criterion-level results available.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {value.map((item, index) => {
        if (!item || typeof item !== "object") {
          return (
            <div key={index} className="rounded-lg border border-slate-200 p-3">
              <JsonValue value={item} />
            </div>
          );
        }

        const criterion = item as Record<string, unknown>;
        const score =
          typeof criterion.score === "number" ? criterion.score : null;

        return (
          <div
            key={
              typeof criterion.criterionId === "string"
                ? criterion.criterionId
                : index
            }
            className="rounded-lg border border-slate-200 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="break-all text-sm font-semibold text-slate-900">
                {String(
                  criterion.criterionId ??
                    criterion.name ??
                    `Criterion ${index + 1}`,
                )}
              </p>

              {score !== null && (
                <span className="rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-700">
                  {score.toFixed(1)}/100
                </span>
              )}
            </div>

            {typeof criterion.verdict === "string" && (
              <p className="mt-2 text-xs font-medium text-slate-600">
                Verdict: {criterion.verdict}
              </p>
            )}

            {typeof criterion.explanation === "string" && (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {criterion.explanation}
              </p>
            )}

            {Array.isArray(criterion.evidence) &&
              criterion.evidence.length > 0 && (
                <div className="mt-3 rounded-md bg-slate-50 p-3">
                  <p className="mb-1 text-xs font-semibold text-slate-600">
                    Evidence
                  </p>
                  <ul className="list-inside list-disc space-y-1 text-xs leading-5 text-slate-600">
                    {criterion.evidence.map((evidence, evidenceIndex) => (
                      <li key={evidenceIndex} className="break-words">
                        {String(evidence)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
          </div>
        );
      })}
    </div>
  );
}

function ScenarioCard({
  result,
  index,
}: {
  result: ScenarioResult;
  index: number;
}) {
  const correct =
    result.actual.passed !== null &&
    result.expected.passed === result.actual.passed;

  const hasActualResult = result.actual.score !== null;

  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Scenario {index + 1}
          </p>

          <h3 className="mt-1 break-words font-semibold text-slate-900">
            {result.scenario?.name || "Unnamed scenario"}
          </h3>

          {result.scenario?.description && (
            <p className="mt-1 text-sm leading-6 text-slate-500">
              {result.scenario.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {hasActualResult ? (
            correct ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Prediction correct
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                <XCircle className="h-3.5 w-3.5" />
                Prediction incorrect
              </span>
            )
          ) : (
            <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">
              Execution error
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:p-5">
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Expected score</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatScore(result.expected.score)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {result.expected.passed ? "Expected: Pass" : "Expected: Fail"}
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Actual score</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatScore(result.actual.score)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {result.actual.passed === null
              ? "Actual: Not available"
              : result.actual.passed
                ? "Actual: Pass"
                : "Actual: Fail"}
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Score deviation</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatScore(result.scoreDeviation)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Absolute score difference
          </p>
        </div>
      </div>

      {result.classification && (
        <div className="px-4 pb-3 sm:px-5">
          <p className="text-xs text-slate-500">
            Classification:{" "}
            <span className="font-semibold text-slate-700">
              {result.classification.replaceAll("_", " ")}
            </span>
          </p>
        </div>
      )}

      {result.errorMessage && (
        <div className="mx-4 mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:mx-5">
          <p className="font-semibold">Evaluation error</p>
          <p className="mt-1 break-words">{result.errorMessage}</p>
        </div>
      )}

      <details className="border-t border-slate-100">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-violet-700 hover:bg-slate-50 sm:px-5">
          View criterion-level results and evidence
        </summary>

        <div className="space-y-4 p-4 sm:p-5">
          <div>
            <h4 className="mb-3 text-sm font-semibold text-slate-900">
              Actual criteria
            </h4>
            <CriteriaResults value={result.actual.criteria} />
          </div>

          {result.scenario?.notes && (
            <div>
              <h4 className="mb-2 text-sm font-semibold text-slate-900">
                Reference notes
              </h4>
              <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {result.scenario.notes}
              </p>
            </div>
          )}

          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-900">
              Expected policy violations
            </h4>
            <JsonValue value={result.scenario?.expectedPolicyViolations} />
          </div>

          {result.details !== null && result.details !== undefined && (
            <div>
              <h4 className="mb-2 text-sm font-semibold text-slate-900">
                Additional evaluation details
              </h4>
              <JsonValue value={result.details} />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
            <div>
              <p className="text-xs text-slate-500">Latency</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {formatDuration(result.performance.latencyMs)}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Input tokens</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {result.performance.inputTokens ?? "—"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Output tokens</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {result.performance.outputTokens ?? "—"}
              </p>
            </div>
          </div>
        </div>
      </details>
    </article>
  );
}

export default function RegressionDetailPage() {
  const params = useParams<{ id: string }>();
  const runId = params.id;

  const [run, setRun] = useState<RegressionRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchRun = useCallback(async () => {
    if (!runId) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/regression/${encodeURIComponent(runId)}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        },
      );

      const result = (await response.json()) as ApiResponse;

      if (!response.ok) {
        throw new Error(result.error || "Unable to load regression details.");
      }

      if (!result.data) {
        throw new Error("Regression run data was not returned.");
      }

      setRun(result.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load regression details.",
      );
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useEffect(() => {
    void fetchRun();
  }, [fetchRun]);

  if (loading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading regression details...
        </div>
      </main>
    );
  }

  if (error || !run) {
    return (
      <main className="min-w-0 space-y-5 p-4 sm:p-6 lg:p-8">
        <Link
          href="/dashboard/regression"
          className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-violet-700 hover:text-violet-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to regression testing
        </Link>

        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
            <div>
              <h2 className="font-semibold text-red-800">
                Unable to load regression run
              </h2>
              <p className="mt-1 break-words text-sm text-red-700">
                {error || "Regression run not found."}
              </p>

              <button
                type="button"
                onClick={() => void fetchRun()}
                className="mt-3 text-sm font-semibold text-red-800 underline"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const results = run.results ?? [];

  return (
    <main className="min-w-0 space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="space-y-4">
        <Link
          href="/dashboard/regression"
          className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-violet-700 hover:text-violet-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to regression testing
        </Link>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Regression Run Details
              </h1>
              <StatusBadge status={run.status} />
            </div>

            <p className="mt-2 break-all text-sm text-slate-500">
              Run ID: {run.id}
            </p>

            <p className="mt-1 text-sm text-slate-500">
              {run.modelConfiguration?.name || run.modelId}
              {" · "}
              {run.dataset?.name || "Unknown dataset"}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchRun()}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Activity className="h-4 w-4" />
            Refresh results
          </button>
        </div>
      </div>

      {/* Promotion gate */}
      <section
        className={`rounded-xl border p-4 sm:p-5 ${
          run.passedGate
            ? "border-emerald-200 bg-emerald-50"
            : run.passedGate === false
              ? "border-red-200 bg-red-50"
              : "border-slate-200 bg-white"
        }`}
      >
        <div className="flex items-start gap-3">
          {run.passedGate ? (
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
          ) : (
            <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-slate-500" />
          )}

          <div className="min-w-0">
            <h2 className="font-semibold text-slate-900">
              {run.passedGate === true
                ? "Promotion gate passed"
                : run.passedGate === false
                  ? "Promotion gate failed"
                  : "Promotion gate not completed"}
            </h2>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {run.passedGate === true
                ? "The model met the configured regression thresholds."
                : run.passedGate === false
                  ? "The model did not meet all required regression thresholds. Do not promote this configuration."
                  : "The regression run has not produced a final promotion decision."}
            </p>
          </div>
        </div>
      </section>

      {/* Performance metrics */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">
          Model Performance
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            title="Accuracy"
            value={formatPercent(run.accuracy)}
            description="Correct pass/fail predictions"
            icon={Target}
          />

          <MetricCard
            title="Precision"
            value={formatPercent(run.precision)}
            description="Correct positive predictions"
            icon={CheckCircle2}
          />

          <MetricCard
            title="Recall"
            value={formatPercent(run.recall)}
            description="Detected positive reference cases"
            icon={Activity}
          />

          <MetricCard
            title="Score Deviation"
            value={formatScore(run.averageScoreDeviation)}
            description="Average absolute score difference"
            icon={BarChartIcon}
          />
        </div>
      </section>

      {/* Confusion matrix */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="font-semibold text-slate-900">Prediction Breakdown</h2>
        <p className="mt-1 text-sm text-slate-500">
          Comparison of model pass/fail predictions against reference labels.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "True Positives",
              value: run.truePositives,
              color: "text-emerald-700 bg-emerald-50",
            },
            {
              label: "False Positives",
              value: run.falsePositives,
              color: "text-red-700 bg-red-50",
            },
            {
              label: "True Negatives",
              value: run.trueNegatives,
              color: "text-blue-700 bg-blue-50",
            },
            {
              label: "False Negatives",
              value: run.falseNegatives,
              color: "text-orange-700 bg-orange-50",
            },
          ].map((item) => (
            <div key={item.label} className={`rounded-lg p-4 ${item.color}`}>
              <p className="text-xs font-medium">{item.label}</p>
              <p className="mt-2 text-2xl font-bold">{item.value ?? 0}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-xs text-slate-500">Agreement rate</p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {formatPercent(run.agreementRate)}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-xs text-slate-500">F1 score</p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {formatPercent(run.f1Score ?? null)}
            </p>
          </div>
        </div>
      </section>

      {/* Execution summary */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">
          Execution Summary
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            title="Total Scenarios"
            value={run.totalScenarios}
            description="Reference test cases"
            icon={Database}
          />

          <MetricCard
            title="Completed"
            value={run.completedScenarios}
            description="Processed scenarios"
            icon={CheckCircle2}
          />

          <MetricCard
            title="Execution Errors"
            value={run.failedScenarios}
            description="Scenarios that failed to execute"
            icon={AlertCircle}
          />

          <MetricCard
            title="Average Latency"
            value={formatDuration(run.latencyMs)}
            description="Total run latency"
            icon={Clock}
          />
        </div>
      </section>

      {/* Cost and tokens */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-violet-600" />
            <h2 className="font-semibold text-slate-900">Estimated AI Cost</h2>
          </div>

          <p className="mt-3 text-2xl font-bold text-slate-900">
            {formatCost(run.estimatedCostUsd)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Estimated cost based on configured provider pricing.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-600" />
            <h2 className="font-semibold text-slate-900">Token Consumption</h2>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-slate-500">Input tokens</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {(run.inputTokens ?? 0).toLocaleString()}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Output tokens</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {(run.outputTokens ?? 0).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Model and dataset information */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="font-semibold text-slate-900">Model Configuration</h2>

          <dl className="mt-4 space-y-3">
            <InfoRow
              label="Configuration"
              value={run.modelConfiguration?.name || "—"}
            />
            <InfoRow
              label="Provider"
              value={run.modelConfiguration?.provider || "—"}
            />
            <InfoRow
              label="Model ID"
              value={run.modelConfiguration?.modelId || run.modelId}
            />
            <InfoRow
              label="Version"
              value={
                run.modelConfiguration
                  ? `v${run.modelConfiguration.version}`
                  : "—"
              }
            />
            <InfoRow
              label="Temperature"
              value={run.modelConfiguration?.temperature?.toString() || "—"}
            />
            <InfoRow
              label="Maximum output tokens"
              value={run.modelConfiguration?.maxOutputTokens?.toString() || "—"}
            />
          </dl>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="font-semibold text-slate-900">Reference Dataset</h2>

          <dl className="mt-4 space-y-3">
            <InfoRow label="Dataset" value={run.dataset?.name || "—"} />
            <InfoRow
              label="Version"
              value={run.dataset ? `v${run.dataset.version}` : "—"}
            />
            <InfoRow
              label="Description"
              value={run.dataset?.description || "—"}
            />
            <InfoRow
              label="Created by"
              value={run.createdBy?.name || run.createdBy?.email || "—"}
            />
            <InfoRow label="Started" value={formatDate(run.startedAt)} />
            <InfoRow label="Completed" value={formatDate(run.completedAt)} />
          </dl>
        </div>
      </section>

      {/* Thresholds */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="font-semibold text-slate-900">
          Promotion Gate Thresholds
        </h2>

        <div className="mt-3">
          <JsonValue value={run.thresholds} />
        </div>
      </section>

      {/* Run error */}
      {run.errorMessage && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-4">
          <h2 className="font-semibold text-red-800">Run error</h2>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-red-700">
            {run.errorMessage}
          </p>
        </section>
      )}

      {/* Scenario results */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Scenario Results
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Expected and actual results for each reference scenario.
          </p>
        </div>

        {results.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <Database className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 font-semibold text-slate-800">
              No scenario results available
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Results will appear here after scenarios are processed.
            </p>
          </div>
        ) : (
          results.map((result, index) => (
            <ScenarioCard key={result.id} result={result} index={index} />
          ))
        )}
      </section>

      <div className="border-t border-slate-200 pt-4">
        <Link
          href="/dashboard/regression"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to regression testing
        </Link>
      </div>
    </main>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 border-b border-slate-100 pb-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <dt className="shrink-0 text-xs text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium text-slate-800 sm:text-right">
        {value}
      </dd>
    </div>
  );
}

function BarChartIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </svg>
  );
}
