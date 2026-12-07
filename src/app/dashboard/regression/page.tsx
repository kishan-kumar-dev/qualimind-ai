"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { ElementType, FormEvent } from "react";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Database,
  FlaskConical,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";

type RegressionStatus = "RUNNING" | "PASSED" | "FAILED" | "ERROR";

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
  averageScoreDeviation: number | null;
  agreementRate: number | null;
  passedGate: boolean | null;
  estimatedCostUsd: number | null;
  latencyMs: number | null;
  createdAt: string;
  completedAt: string | null;
  dataset?: {
    id: string;
    name: string;
    version: number;
  };
  modelConfiguration?: {
    id: string;
    name: string;
    provider: string;
    modelId: string;
    version: number;
  };
  createdBy?: {
    name: string | null;
    email: string;
  };
};

type DatasetOption = {
  id: string;
  name: string;
  description: string | null;
  version: number;
  scenarioCount: number;
  eligible: boolean;
  createdAt: string;
};

type ModelOption = {
  id: string;
  name: string;
  provider: string;
  modelId: string;
  version: number;
  temperature: number;
  maxOutputTokens: number;
  createdAt: string;
};

type RegressionOptionsResponse = {
  success: boolean;
  datasets: DatasetOption[];
  modelConfigurations: ModelOption[];
};

type RegressionResponse = {
  success: boolean;
  data: RegressionRun[];
  summary: {
    totalRuns: number;
    currentPageRuns: number;
    passed: number;
    failed: number;
    running: number;
    errors: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const EMPTY_SUMMARY = {
  totalRuns: 0,
  currentPageRuns: 0,
  passed: 0,
  failed: 0,
  running: 0,
  errors: 0,
};

function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return `${(value * 100).toFixed(1)}%`;
}

function formatScore(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return value.toFixed(2);
}

function formatDate(value: string | null): string {
  if (!value) return "Not completed";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString();
}

function StatusBadge({ status }: { status: RegressionStatus }) {
  const styles: Record<RegressionStatus, string> = {
    RUNNING: "bg-blue-50 text-blue-700 border-blue-200",
    PASSED: "bg-emerald-50 text-emerald-700 border-emerald-200",
    FAILED: "bg-red-50 text-red-700 border-red-200",
    ERROR: "bg-orange-50 text-orange-700 border-orange-200",
  };

  const labels: Record<RegressionStatus, string> = {
    RUNNING: "Running",
    PASSED: "Passed",
    FAILED: "Failed",
    ERROR: "Error",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {status === "RUNNING" && (
        <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
      )}
      {status === "PASSED" && <CheckCircle2 className="mr-1.5 h-3 w-3" />}
      {status === "FAILED" && <XCircle className="mr-1.5 h-3 w-3" />}
      {status === "ERROR" && <AlertCircle className="mr-1.5 h-3 w-3" />}
      {labels[status]}
    </span>
  );
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  color,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: ElementType;
  color: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 break-words text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${color}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export default function RegressionPage() {
  const [runs, setRuns] = useState<RegressionRun[]>([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);

  const [datasets, setDatasets] = useState<DatasetOption[]>([]);
  const [models, setModels] = useState<ModelOption[]>([]);

  const [datasetId, setDatasetId] = useState("");
  const [modelConfigurationId, setModelConfigurationId] = useState("");

  const [loading, setLoading] = useState(true);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  const [error, setError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchOptions = useCallback(async () => {
    setOptionsLoading(true);
    setOptionsError("");

    try {
      const response = await fetch("/api/regression/options", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load regression options.");
      }

      const data = result as RegressionOptionsResponse;

      setDatasets(data.datasets ?? []);

      // The current regression evaluator supports Gemini only.
      const geminiModels = (data.modelConfigurations ?? []).filter((model) =>
        model.provider.toUpperCase().includes("GEMINI"),
      );

      setModels(geminiModels);

      setDatasetId((current) =>
        data.datasets?.some(
          (dataset) => dataset.id === current && dataset.eligible,
        )
          ? current
          : "",
      );

      setModelConfigurationId((current) =>
        geminiModels.some((model) => model.id === current) ? current : "",
      );
    } catch (err) {
      setOptionsError(
        err instanceof Error
          ? err.message
          : "Unable to load regression options.",
      );
    } finally {
      setOptionsLoading(false);
    }
  }, []);

  const fetchRuns = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
        status: statusFilter,
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      const response = await fetch(`/api/regression?${params.toString()}`, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load regression runs.");
      }

      const data = result as RegressionResponse;

      setRuns(data.data ?? []);
      setSummary(data.summary ?? EMPTY_SUMMARY);
      setTotalPages(data.pagination?.totalPages ?? 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading regression runs.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    void fetchOptions();
  }, [fetchOptions]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchRuns();
    }, 250);

    return () => window.clearTimeout(timer);
  }, [fetchRuns]);

  async function startRegression(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccessMessage("");

    if (!datasetId || !modelConfigurationId) {
      setError("Please select a reference dataset and model configuration.");
      return;
    }

    const selectedDataset = datasets.find(
      (dataset) => dataset.id === datasetId,
    );

    if (!selectedDataset?.eligible) {
      setError("The selected dataset must contain at least 20 scenarios.");
      return;
    }

    setStarting(true);

    try {
      const response = await fetch("/api/regression/run", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          datasetId,
          modelConfigurationId,
          thresholds: {
            minimumAccuracy: 0.9,
            minimumPrecision: 0.9,
            minimumRecall: 0.9,
            maximumAverageScoreDeviation: 5,
            minimumAgreementRate: 0.9,
          },
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to start regression testing.");
      }

      setSuccessMessage(
        result.message ||
          `Regression run finished with status: ${
            result.run?.status ?? "completed"
          }.`,
      );

      setDatasetId("");
      setModelConfigurationId("");
      setPage(1);

      await fetchRuns();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to start regression testing.",
      );

      await fetchRuns();
    } finally {
      setStarting(false);
    }
  }

  const passRate =
    summary.totalRuns > 0
      ? ((summary.passed / summary.totalRuns) * 100).toFixed(1)
      : "0.0";

  const eligibleDatasets = datasets.filter((dataset) => dataset.eligible);

  return (
    <main className="min-w-0 space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <FlaskConical className="h-4 w-4" />
            <span>Quality Intelligence</span>
            <span>/</span>
            <span>Regression Testing</span>
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Regression Testing
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Validate AI model performance before promotion.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void fetchRuns();
            void fetchOptions();
          }}
          disabled={loading || optionsLoading}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${
              loading || optionsLoading ? "animate-spin" : ""
            }`}
          />
          Refresh
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p className="min-w-0 break-words">{error}</p>
        </div>
      )}

      {optionsError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
        >
          <div className="flex min-w-0 items-start gap-2">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="break-words">{optionsError}</p>
          </div>

          <button
            type="button"
            onClick={() => void fetchOptions()}
            className="shrink-0 font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{successMessage}</p>
        </div>
      )}

      {/* KPI cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Total Runs"
          value={summary.totalRuns}
          description="All matching regression runs"
          icon={Activity}
          color="bg-violet-50 text-violet-600"
        />

        <MetricCard
          title="Passed Runs"
          value={summary.passed}
          description={`${passRate}% overall pass rate`}
          icon={CheckCircle2}
          color="bg-emerald-50 text-emerald-600"
        />

        <MetricCard
          title="Failed Runs"
          value={summary.failed}
          description="Runs below promotion thresholds"
          icon={XCircle}
          color="bg-red-50 text-red-600"
        />

        <MetricCard
          title="Running"
          value={summary.running}
          description={`${summary.errors} execution errors`}
          icon={Clock}
          color="bg-blue-50 text-blue-600"
        />
      </section>

      {/* Start regression */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
              <Play className="h-5 w-5" />
            </div>

            <div>
              <h2 className="font-semibold text-slate-900">
                Start Regression Test
              </h2>
              <p className="text-sm text-slate-500">
                Select a reference dataset and model configuration.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={startRegression} className="space-y-4 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Dataset dropdown */}
            <div className="min-w-0">
              <label
                htmlFor="datasetId"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Reference Dataset
              </label>

              <select
                id="datasetId"
                required
                value={datasetId}
                onChange={(event) => setDatasetId(event.target.value)}
                disabled={optionsLoading || eligibleDatasets.length === 0}
                className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:bg-slate-50"
              >
                <option value="">
                  {optionsLoading
                    ? "Loading datasets..."
                    : eligibleDatasets.length === 0
                      ? "No eligible datasets available"
                      : "Select a reference dataset"}
                </option>

                {eligibleDatasets.map((dataset) => (
                  <option key={dataset.id} value={dataset.id}>
                    {dataset.name} · v{dataset.version} ·{" "}
                    {dataset.scenarioCount} scenarios
                  </option>
                ))}
              </select>

              <p className="mt-1.5 text-xs text-slate-500">
                Only datasets with at least 20 scenarios are selectable.
              </p>

              {!optionsLoading &&
                datasets.length > 0 &&
                eligibleDatasets.length === 0 && (
                  <p className="mt-1 text-xs text-amber-700">
                    Your active datasets do not yet contain enough scenarios.
                  </p>
                )}
            </div>

            {/* Model dropdown */}
            <div className="min-w-0">
              <label
                htmlFor="modelConfigurationId"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Model Configuration
              </label>

              <select
                id="modelConfigurationId"
                required
                value={modelConfigurationId}
                onChange={(event) =>
                  setModelConfigurationId(event.target.value)
                }
                disabled={optionsLoading || models.length === 0}
                className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:bg-slate-50"
              >
                <option value="">
                  {optionsLoading
                    ? "Loading model configurations..."
                    : models.length === 0
                      ? "No active Gemini configurations"
                      : "Select a model configuration"}
                </option>

                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name} · {model.modelId} · v{model.version}
                  </option>
                ))}
              </select>

              <p className="mt-1.5 text-xs text-slate-500">
                Current regression evaluator supports Gemini configurations.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <div>
                <p className="text-sm font-semibold text-blue-900">
                  Default promotion thresholds
                </p>
                <p className="mt-1 text-xs leading-5 text-blue-800">
                  Accuracy 90% · Precision 90% · Recall 90% · Agreement 90% ·
                  Maximum score deviation 5 points.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              {eligibleDatasets.length} eligible dataset(s) · {models.length}{" "}
              Gemini model configuration(s)
            </p>

            <button
              type="submit"
              disabled={
                starting ||
                optionsLoading ||
                !datasetId ||
                !modelConfigurationId ||
                !!optionsError
              }
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {starting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Running evaluations...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Run Regression Test
                </>
              )}
            </button>
          </div>

          {starting && (
            <p className="text-xs text-amber-700">
              This request runs evaluations sequentially. Keep this page open
              until the request completes.
            </p>
          )}
        </form>
      </section>

      {/* Metrics explanation */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-violet-600" />
            <h3 className="font-semibold text-slate-900">Accuracy</h3>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Measures how often the model correctly predicts whether a reference
            conversation passes.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-blue-600" />
            <h3 className="font-semibold text-slate-900">Score Deviation</h3>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Measures the average absolute difference between expected reference
            scores and model scores.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <h3 className="font-semibold text-slate-900">Promotion Gate</h3>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Prevents promotion when required regression thresholds are not
            satisfied.
          </p>
        </div>
      </section>

      {/* Run history */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 className="font-semibold text-slate-900">
              Regression Run History
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Review previous model validation results.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search model or dataset..."
              aria-label="Search regression runs"
              className="min-h-10 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 sm:w-56"
            />

            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              aria-label="Filter regression status"
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            >
              <option value="ALL">All statuses</option>
              <option value="RUNNING">Running</option>
              <option value="PASSED">Passed</option>
              <option value="FAILED">Failed</option>
              <option value="ERROR">Error</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-52 items-center justify-center gap-3 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading regression runs...
          </div>
        ) : runs.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-4 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
              <FlaskConical className="h-6 w-6 text-slate-400" />
            </div>

            <h3 className="mt-4 font-semibold text-slate-900">
              No regression runs found
            </h3>

            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Start your first regression test to compare AI model performance
              against your reference dataset.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {runs.map((run) => (
                <div key={run.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={run.status} />
                    <span className="text-xs text-slate-500">
                      {formatDate(run.createdAt)}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p className="break-all text-sm font-semibold text-slate-900">
                      {run.modelConfiguration?.name || run.modelId}
                    </p>
                    <p className="mt-1 break-all text-xs text-slate-500">
                      {run.modelId}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {run.dataset?.name || "Unknown dataset"}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-slate-500">Accuracy</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {formatPercent(run.accuracy)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Precision</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {formatPercent(run.precision)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Recall</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {formatPercent(run.recall)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Score deviation</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {formatScore(run.averageScoreDeviation)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <span className="text-xs text-slate-500">
                      {run.completedScenarios}/{run.totalScenarios} scenarios
                      completed
                    </span>

                    <Link
                      href={`/dashboard/regression/${run.id}`}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-violet-700 hover:bg-violet-50"
                    >
                      View details
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Model / Dataset</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold">Accuracy</th>
                    <th className="px-5 py-3 font-semibold">Precision</th>
                    <th className="px-5 py-3 font-semibold">Recall</th>
                    <th className="px-5 py-3 font-semibold">Deviation</th>
                    <th className="px-5 py-3 font-semibold">Progress</th>
                    <th className="px-5 py-3 font-semibold">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {runs.map((run) => (
                    <tr key={run.id} className="transition hover:bg-slate-50">
                      <td className="max-w-64 px-5 py-4">
                        <p className="truncate font-semibold text-slate-900">
                          {run.modelConfiguration?.name || run.modelId}
                        </p>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {run.dataset?.name || "Unknown dataset"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={run.status} />
                      </td>

                      <td className="px-5 py-4 font-medium text-slate-700">
                        {formatPercent(run.accuracy)}
                      </td>

                      <td className="px-5 py-4 text-slate-700">
                        {formatPercent(run.precision)}
                      </td>

                      <td className="px-5 py-4 text-slate-700">
                        {formatPercent(run.recall)}
                      </td>

                      <td className="px-5 py-4 text-slate-700">
                        {formatScore(run.averageScoreDeviation)}
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-xs font-medium text-slate-700">
                          {run.completedScenarios}/{run.totalScenarios}
                        </p>
                        <div className="mt-2 h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-violet-600"
                            style={{
                              width: `${
                                run.totalScenarios > 0
                                  ? Math.min(
                                      100,
                                      (run.completedScenarios /
                                        run.totalScenarios) *
                                        100,
                                    )
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <Link
                          href={`/dashboard/regression/${run.id}`}
                          className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:text-violet-900"
                        >
                          Details
                          <ArrowUpRight className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Pagination */}
        {!loading && runs.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-xs text-slate-500">
              Page {page} of {Math.max(1, totalPages)}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                className="min-h-10 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ArrowDownRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="text-xs leading-5 text-slate-400">
        Regression results are calculated from reference scenarios. A passed
        regression run indicates that the configured thresholds were met; it
        does not guarantee that every individual AI evaluation is correct.
      </p>
    </main>
  );
}
