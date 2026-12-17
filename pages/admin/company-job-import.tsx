import React, { useRef, useState } from "react";
import { apiFetch } from "../../apiClient";

type Summary = { added: number; closed: number; failed: string[]; preview: string[]; skippedWorkday?: number };

const JOB_LIMIT = 100; // stop after about this many new jobs; click again for the next batch
const GROUPS = ["Tech & AI", "Healthcare & Science", "Finance, Accounting & Insurance", "Engineering, Manufacturing & Energy", "Media, Marketing & Entertainment", "Retail, Food & Transportation", "Education, Government & Nonprofit", "Other industries"];

export default function CompanyJobImportPage() {
  const [running, setRunning] = useState(false);
  const [mode, setMode] = useState<"internship" | "entry_level" | "hourly">("internship");
  const [maxDays, setMaxDays] = useState(1);
  const [group, setGroup] = useState(GROUPS[0]);
  const [startAt, setStartAt] = useState(0);
  const stopRef = useRef(false);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);

  async function run(dryRun: boolean) {
    const token = localStorage.getItem("token");
    if (!token) {
      setMessage("Please log in as an admin first.");
      return;
    }
    setRunning(true);
    stopRef.current = false;
    const all: Summary = { added: 0, closed: 0, failed: [], preview: [], skippedWorkday: 0 };
    setSummary(all);
    let offset: number | null = startAt;
    setMessage("Starting...");
    try {
      while (offset !== null && !stopRef.current && (dryRun || all.added < JOB_LIMIT)) {
        const res: Response = await apiFetch("/admin/jobs/company-import", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ dryRun, mode, maxDays, group, offset }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        all.added += data.added;
        all.closed += data.closed;
        all.skippedWorkday = (all.skippedWorkday || 0) + (data.skippedWorkday || 0);
        all.failed = [...all.failed, ...data.failed];
        all.preview = [...all.preview, ...data.preview];
        setSummary({ ...all });
        offset = data.next;
        setMessage(
          `Checked ${offset ?? data.total} of ${data.total} companies. ` +
          (dryRun ? `${all.added} new jobs found, nothing saved.` : `${all.added} added, ${all.closed} hidden.`)
        );
        if (offset !== null) setStartAt(offset);
      }
      if (offset === null) {
        setStartAt(0);
      } else if (!stopRef.current && !dryRun && all.added >= JOB_LIMIT) {
        setMessage(`Added ${all.added} jobs (limit ${JOB_LIMIT} per run). Click Import jobs again to continue from company ${offset}.`);
      }
    } catch (err: any) {
      setMessage(`Stopped at company ${offset}: ${err.message}. Click again to continue from there.`);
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
          onChange={(e) => { setMode(e.target.value as "internship" | "entry_level" | "hourly"); setSummary(null); setMessage(""); }}>
          <option value="internship">Internships</option>
          <option value="entry_level">Entry-level roles</option>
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
      <label className="block mb-4">
        <span className="font-medium mr-2">Company group</span>
        <select value={group} disabled={running} className="border rounded px-2 py-1"
          onChange={(e) => { setGroup(e.target.value); setStartAt(0); setSummary(null); setMessage(""); }}>
          {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
      </label>
      <label className="block mb-4">
        <span className="font-medium mr-2">Skip the first</span>
        <input type="number" min={0} value={startAt} disabled={running} className="border rounded px-2 py-1 w-24"
          onChange={(e) => setStartAt(Math.max(0, Number(e.target.value)))} />
        <span className="ml-2">companies</span>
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
        {running && (
          <button onClick={() => { stopRef.current = true; }} className="px-4 py-2 rounded border text-red-700">
            Stop
          </button>
        )}
      </div>
      {message && <p className="font-medium mb-3">{message}</p>}
      {summary && !!summary.skippedWorkday && (
        <p className="text-amber-700 mb-3">
          {summary.skippedWorkday} Workday companies were skipped because Workday is limiting requests. Run this group
          again later to include them.
        </p>
      )}
      {summary && summary.failed.length > 0 && (
        <div className="text-red-700 mb-3">
          <p>These companies could not be loaded:</p>
          <ul className="list-disc ml-6">
            {summary.failed.map((f, i) => <li key={i}>{f}</li>)}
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
