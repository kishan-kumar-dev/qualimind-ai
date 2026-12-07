"use client";

import { useRef, useState } from "react";
import { Upload, FileText, CheckCircle2, AlertCircle } from "lucide-react";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["json", "csv", "txt"];

export default function ConversationImport() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0] ?? null;

    setMessage("");
    setError(false);

    if (!selectedFile) {
      setFile(null);
      return;
    }

    const extension = selectedFile.name.split(".").pop()?.toLowerCase();

    if (!ALLOWED_EXTENSIONS.includes(extension ?? "")) {
      setFile(null);
      setError(true);
      setMessage("Please select a JSON, CSV, or TXT file.");

      event.target.value = "";
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setFile(null);
      setError(true);
      setMessage("File size must not exceed 5 MB.");

      event.target.value = "";
      return;
    }

    if (selectedFile.size === 0) {
      setFile(null);
      setError(true);
      setMessage("The selected file is empty.");

      event.target.value = "";
      return;
    }

    setFile(selectedFile);
  }

  async function handleImport() {
    if (!file || loading) return;

    setLoading(true);
    setMessage("");
    setError(false);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/conversations/import", {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          typeof result?.message === "string"
            ? result.message
            : "Import failed. Please try again.",
        );
      }

      if (
        typeof result?.imported !== "number" ||
        typeof result?.duplicates !== "number"
      ) {
        throw new Error("The server returned an invalid import response.");
      }

      setMessage(
        `Imported ${result.imported} conversations. Duplicates skipped: ${result.duplicates}.`,
      );

      setFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      // Refresh server-rendered conversation data.
      window.location.reload();
    } catch (err) {
      setError(true);

      setMessage(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      {/* HEADING */}
      <div className="flex min-w-0 items-start gap-3">
        <div className="shrink-0 rounded-xl bg-indigo-50 p-3 text-indigo-600">
          <Upload size={22} aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="break-words font-semibold text-slate-900">
            Import Conversations
          </h3>

          <p className="mt-1 text-sm leading-5 text-slate-500">
            Upload JSON, CSV, or TXT files (maximum 5 MB).
          </p>
        </div>
      </div>

      {/* FILE SELECTION */}
      <label
        htmlFor="conversation-file"
        className="mt-5 flex min-h-40 w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 p-4 text-center transition hover:border-indigo-400 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-200 sm:p-7"
      >
        <FileText
          size={28}
          className="shrink-0 text-slate-400"
          aria-hidden="true"
        />

        <span className="mt-2 max-w-full break-all text-sm font-medium text-slate-700">
          {file ? file.name : "Choose a conversation file"}
        </span>

        <span className="mt-1 text-xs text-slate-400">
          JSON, CSV, TXT · Maximum 5 MB
        </span>

        <input
          ref={fileInputRef}
          id="conversation-file"
          type="file"
          accept=".json,.csv,.txt"
          disabled={loading}
          aria-describedby="conversation-file-help"
          className="sr-only"
          onChange={handleFileChange}
        />
      </label>

      <p id="conversation-file-help" className="mt-2 text-xs text-slate-400">
        Select one file. Empty files and unsupported formats are not accepted.
      </p>

      {/* IMPORT BUTTON */}
      <button
        type="button"
        onClick={handleImport}
        disabled={!file || loading}
        aria-busy={loading}
        className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Importing..." : "Import Conversations"}
      </button>

      {/* STATUS MESSAGE */}
      {message && (
        <div
          role={error ? "alert" : "status"}
          aria-live="polite"
          className={`mt-4 flex min-w-0 items-start gap-2 rounded-lg p-3 text-sm leading-5 ${
            error ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"
          }`}
        >
          {error ? (
            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              size={18}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
          )}

          <span className="min-w-0 break-words">{message}</span>
        </div>
      )}
    </section>
  );
}
