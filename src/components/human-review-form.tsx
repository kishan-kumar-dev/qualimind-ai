"use client";

import { useState } from "react";

type Criterion = {
  criterionId: string;
  score: number;
};

type ReviewDecision = "ACCEPT_AI" | "OVERRIDE_AI" | "ESCALATE";

export default function HumanReviewForm({
  evaluationId,
  aiScore,
  criteria,
  alreadyReviewed = false,
}: {
  evaluationId: string;
  aiScore: number;
  criteria: Criterion[];
  alreadyReviewed?: boolean;
}) {
  const [decision, setDecision] = useState<ReviewDecision>("ACCEPT_AI");
  const [finalScore, setFinalScore] = useState(String(aiScore));
  const [notes, setNotes] = useState("");
  const [correctionsText, setCorrectionsText] = useState("[]");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function submitReview() {
    if (loading) return;

    const score = Number(finalScore);

    if (!Number.isFinite(score) || score < 0 || score > 100) {
      setMessage("Final score must be between 0 and 100.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      let corrections: unknown;

      try {
        corrections = JSON.parse(correctionsText);
      } catch {
        throw new Error("Corrections must be valid JSON.");
      }

      if (!Array.isArray(corrections)) {
        throw new Error("Corrections must be a JSON array.");
      }

      const response = await fetch(
        `/api/evaluations/${encodeURIComponent(evaluationId)}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            finalScore: score,
            notes,
            corrections,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Review submission failed.");
      }

      setMessage("Human review saved successfully.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (alreadyReviewed) {
    return (
      <p className="w-full break-words rounded-lg border bg-gray-50 p-4 text-sm leading-6 text-gray-600">
        This evaluation already has a human review. Its original review is
        preserved.
      </p>
    );
  }

  return (
    <section className="w-full min-w-0 space-y-4 overflow-hidden rounded-xl border bg-white p-4 sm:p-5">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-gray-900">
          Human Quality Review
        </h2>

        <p className="mt-1 break-words text-sm text-gray-500">
          Original AI score: {aiScore.toFixed(2)} / 100
        </p>
      </div>

      <div className="min-w-0">
        <label
          htmlFor="review-decision"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Review decision
        </label>

        <select
          id="review-decision"
          value={decision}
          disabled={loading}
          onChange={(event) =>
            setDecision(event.target.value as ReviewDecision)
          }
          className="min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white p-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
        >
          <option value="ACCEPT_AI">Accept AI result</option>
          <option value="OVERRIDE_AI">Override AI result</option>
          <option value="ESCALATE">Escalate for further review</option>
        </select>
      </div>

      <div className="min-w-0">
        <label
          htmlFor="final-score"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Human final score (0–100)
        </label>

        <input
          id="final-score"
          type="number"
          min="0"
          max="100"
          step="0.01"
          value={finalScore}
          disabled={loading}
          onChange={(event) => setFinalScore(event.target.value)}
          className="min-h-11 w-full min-w-0 rounded-lg border border-gray-300 p-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
        />

        {decision === "ACCEPT_AI" && (
          <p className="mt-1 text-xs leading-5 text-gray-500">
            When accepting AI, this must equal the original AI score.
          </p>
        )}
      </div>

      {decision === "OVERRIDE_AI" && (
        <div className="min-w-0">
          <label
            htmlFor="criterion-corrections"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Criterion corrections (JSON)
          </label>

          <textarea
            id="criterion-corrections"
            rows={7}
            value={correctionsText}
            disabled={loading}
            spellCheck={false}
            onChange={(event) => setCorrectionsText(event.target.value)}
            className="min-h-36 w-full min-w-0 resize-y rounded-lg border border-gray-300 p-3 font-mono text-xs leading-5 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
          />

          <p className="mt-1 text-xs leading-5 text-gray-500">
            Original scores must match the AI result. Corrected scores and
            reasons are saved separately.
          </p>
        </div>
      )}

      <div className="min-w-0">
        <label
          htmlFor="reviewer-notes"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Reviewer notes
        </label>

        <textarea
          id="reviewer-notes"
          rows={4}
          value={notes}
          disabled={loading}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Explain your decision..."
          className="min-h-24 w-full min-w-0 resize-y rounded-lg border border-gray-300 p-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
        />
      </div>

      <div className="min-w-0 rounded-lg bg-gray-50 p-3">
        <p className="mb-2 text-xs font-semibold text-gray-600">
          AI criterion scores
        </p>

        <div className="divide-y divide-gray-200">
          {criteria.map((item) => (
            <div
              key={item.criterionId}
              className="flex min-w-0 items-start justify-between gap-3 py-2 text-sm"
            >
              <span className="min-w-0 flex-1 break-words text-gray-700">
                {item.criterionId}
              </span>

              <strong className="shrink-0 tabular-nums text-gray-900">
                {item.score}/100
              </strong>
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={submitReview}
        disabled={loading}
        className="flex min-h-11 w-full items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
      >
        {loading ? "Saving review..." : "Submit Human Review"}
      </button>

      {message && (
        <p
          className="break-words rounded-lg bg-gray-50 p-3 text-sm leading-5 text-gray-700"
          role="status"
          aria-live="polite"
        >
          {message}
        </p>
      )}
    </section>
  );
}
