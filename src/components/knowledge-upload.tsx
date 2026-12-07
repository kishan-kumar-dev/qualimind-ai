"use client";

import { useRef, useState } from "react";
import { Upload, FileText } from "lucide-react";

const MAX_FILE_SIZE = 1024 * 1024;

export default function KnowledgeUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function uploadDocument() {
    if (!file || loading) return;

    setLoading(true);
    setMessage("");
    setSuccess(false);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/knowledge/import", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Upload failed.");
      }

      setSuccess(true);
      setMessage(`Successfully indexed ${result.chunks} document chunks.`);

      setFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      window.location.reload();
    } catch (error) {
      setSuccess(false);
      setMessage(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setLoading(false);
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0] ?? null;

    setMessage("");
    setSuccess(false);

    if (!selectedFile) {
      setFile(null);
      return;
    }

    const extension = selectedFile.name.split(".").pop()?.toLowerCase();

    if (!["txt", "md"].includes(extension ?? "")) {
      setFile(null);
      setMessage("Please select a TXT or Markdown file.");
      event.target.value = "";
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setFile(null);
      setMessage("File size must not exceed 1 MB.");
      event.target.value = "";
      return;
    }

    setFile(selectedFile);
  }

  return (
    <section className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="flex min-w-0 items-start gap-3">
        <div className="shrink-0 rounded-xl bg-indigo-50 p-3 text-indigo-600">
          <Upload size={22} />
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="break-words font-semibold text-slate-900">
            Add Knowledge Document
          </h2>

          <p className="mt-1 text-sm leading-5 text-slate-500">
            Upload company policies, FAQs, and product documentation.
          </p>
        </div>
      </div>

      <label
        htmlFor="knowledge-file"
        className="mt-5 flex min-h-40 w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 p-5 text-center transition hover:border-indigo-400 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-200 sm:p-7"
      >
        <FileText size={28} className="shrink-0 text-slate-400" />

        <span className="mt-2 max-w-full break-all text-sm font-medium text-slate-700">
          {file ? file.name : "Choose TXT or Markdown file"}
        </span>

        <span className="mt-1 text-xs text-slate-400">Maximum size: 1 MB</span>

        <input
          ref={fileInputRef}
          id="knowledge-file"
          type="file"
          accept=".txt,.md,text/plain,text/markdown"
          className="sr-only"
          disabled={loading}
          onChange={handleFileChange}
        />
      </label>

      <button
        type="button"
        disabled={!file || loading}
        onClick={uploadDocument}
        className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Processing and indexing..." : "Upload and Index"}
      </button>

      {message && (
        <p
          role="status"
          aria-live="polite"
          className={`mt-4 break-words rounded-lg p-3 text-sm ${
            success
              ? "bg-emerald-50 text-emerald-700"
              : "bg-slate-50 text-slate-700"
          }`}
        >
          {message}
        </p>
      )}
    </section>
  );
}
