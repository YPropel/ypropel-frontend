import React, { useState } from "react";
import { apiFetch } from "../../apiClient";

type Summary = { added: number; closed: number; failed: string[]; preview: string[] };

export default function CompanyJobImportPage() {
  const [running, setRunning] = useState(false);
  const [mode, setMode] = useState<"early" | "hourly">("early");
  const [maxDays, setMaxDays] = useState(1);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);

  async function run(dryRun: boolean) {
    const token = localStorage.getItem("token");
    if (!token) {
      setMessage("Please log in as an admin first.");
      return;
    }
    setRunning(true);
    setSummary(null);
    setMessage(dryRun ? "Checking company career pages..." : "Importing jobs...");
    try {
      const res = await apiFetch("/admin/jobs/company-import", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ dryRun, mode, maxDays }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSummary(data);
      setMessage(
        dryRun
          ? `${data.added} new jobs found. Nothing was saved.`
          : `${data.added} jobs added, ${data.closed} closed jobs hidden.`
      );
    } catch (err: any) {
      setMessage(`Import failed: ${err.message}`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="max-w-3xl mx-auto p-6 bg-white rounded shadow my-10">
      <h1 className="text-2xl font-bold text-blue-900 mb-2">Company Career Page Import</h1>
      <p className="text-gray-600 mb-4">
        Pulls new jobs from your company lists. Preview first.
      </p>
      <label className="block mb-4">
        <span className="font-medium mr-2">Job type</span>
        <select value={mode} disabled={running} className="border rounded px-2 py-1"
          onChange={(e) => { setMode(e.target.value as "early" | "hourly"); setSummary(null); setMessage(""); }}>
          <option value="early">Internships and entry level</option>
          <option value="hourly">Hourly and part-time</option>
        </select>
      </label>
      <label className="block mb-4">
        <span className="font-medium mr-2">Posted</span>
        <select value={maxDays} disabled={running} className="border rounded px-2 py-1"
          onChange={(e) => { setMaxDays(Number(e.target.value)); setSummary(null); setMessage(""); }}>
          <option value={1}>In the last day</option>
          <option value={2}>In the last 2 days</option>
          <option value={7}>In the last 7 days</option>
          <option value={0}>Any time</option>
        </select>
      </label>
      <div className="flex gap-3 mb-4">
        <button onClick={() => run(true)} disabled={running}
          className="px-4 py-2 rounded border border-blue-900 text-blue-900 disabled:opacity-50">
          Preview
        </button>
        <button onClick={() => run(false)} disabled={running}
          className="px-4 py-2 rounded bg-blue-900 text-white disabled:opacity-50">
          Import jobs
        </button>
      </div>
      {message && <p className="font-medium mb-3">{message}</p>}
      {summary && summary.failed.length > 0 && (
        <div className="text-red-700 mb-3">
          <p>These companies could not be loaded:</p>
          <ul className="list-disc ml-6">
            {summary.failed.map((f) => <li key={f}>{f}</li>)}
          </ul>
        </div>
      )}
      {summary && (
        <ul className="list-disc ml-6 text-sm space-y-1">
          {summary.preview.map((p, i) => <li key={i}>{p}</li>)}
        </ul>
      )}
    </main>
  );
}
