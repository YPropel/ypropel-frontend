import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "../../apiClient";

type Summary = {
  added: number; closed: number; failed: string[]; preview: string[];
  skippedWorkday?: number; retryLater?: [string, string][]; workdayWaitMs?: number;
};

// Reads the server's answer. If the server sent a web page instead of data (usually: that part of the
// backend is not deployed yet), say so in plain words instead of showing a JSON error.
async function readJson(res: Response) {
  const raw = await res.text();
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(res.status === 404
      ? "The server doesn't have this feature yet. Check that the latest backend is pushed and Render finished deploying."
      : `The server sent an unexpected answer (HTTP ${res.status}). Try again in a minute.`);
  }
}

const JOB_LIMIT = 100; // stop after about this many new jobs; click again for the next batch
// Must match the names in ypropel-backend/src/services/roleGroups.json
const GROUPS = [
  "Software Engineering",
  "Data Science & AI",
  "Engineering",
  "Finance & Accounting",
  "Marketing & Communications",
  "Healthcare & Science",
  "Business, Consulting & Operations",
];


type SlowStatus = {
  running: boolean; stopRequested: boolean; mode: string; group: string; total: number; done: number;
  current: string; waitSeconds: number; added: number; closed: number; failed: string[]; gaveUp: string[];
  startedAt: number; finishedAt: number; log: string[];
};

// Slow Workday import: runs on the server, one Workday company every minute or two, so Workday lets it through.
// It keeps going if this page is closed. Progress is read from the server every 10 seconds.
function SlowWorkdayPanel() {
  // Own choices, separate from the quick import above
  const [mode, setMode] = useState<"internship" | "entry_level" | "hourly">("hourly");
  const [maxDays, setMaxDays] = useState(0);
  const [status, setStatus] = useState<SlowStatus | null>(null);
  const [slowGroup, setSlowGroup] = useState("all");
  const [error, setError] = useState("");

  async function call(path: string, method = "GET", body?: object) {
    const token = localStorage.getItem("token");
    if (!token) { setError("Please log in as an admin first."); return; }
    try {
      const res = await apiFetch(path, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await readJson(res);
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setStatus(data);
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    call("/admin/jobs/slow-workday");
    const timer = setInterval(() => call("/admin/jobs/slow-workday"), 10000);
    return () => clearInterval(timer);
  }, []);

  const running = !!status?.running;
  const hoursLeft = status && running ? ((status.total - status.done) * (status.mode === "hourly" ? 9 : 2.5)) / 60 : 0;

  return (
    <section className="mt-10 pt-6 border-t">
      <h2 className="text-xl font-bold text-blue-900 mb-2">Slow Workday import (runs on the server)</h2>
      <p className="text-gray-600 mb-4">
        For stores, restaurants, banks, hospitals and big manufacturers on Workday. It reads one company every minute or two so Workday
        does not block it, and it keeps going after you close this page. All job types take several hours, so it is
        best started in the evening. It stops if the server restarts (for example after you deploy).
      </p>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <select value={mode} disabled={running} className="border rounded px-2 py-1"
          onChange={(e) => setMode(e.target.value as "internship" | "entry_level" | "hourly")}>
          <option value="hourly">Hourly and part-time</option>
          <option value="internship">Internships</option>
          <option value="entry_level">Entry-level roles</option>
        </select>
        <select value={maxDays} disabled={running} className="border rounded px-2 py-1"
          onChange={(e) => setMaxDays(Number(e.target.value))}>
          <option value={0}>Posted any time</option>
          <option value={30}>Posted in the last 30 days</option>
          <option value={7}>Posted in the last 7 days</option>
        </select>
        {mode !== "hourly" && (
          <select value={slowGroup} disabled={running} className="border rounded px-2 py-1"
            onChange={(e) => setSlowGroup(e.target.value)}>
            <option value="all">All job types</option>
            {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        )}
        <button disabled={running}
          onClick={() => call("/admin/jobs/slow-workday/start", "POST", { mode, maxDays, group: slowGroup })}
          className="px-4 py-2 rounded bg-blue-900 text-white disabled:opacity-50">
          Start slow Workday import
        </button>
        {running && (
          <button disabled={status?.stopRequested} onClick={() => call("/admin/jobs/slow-workday/stop", "POST")}
            className="px-4 py-2 rounded border text-red-700 disabled:opacity-50">
            {status?.stopRequested ? "Stopping..." : "Stop"}
          </button>
        )}
      </div>
      {mode === "hourly" && !running && (
        <p className="text-gray-600 mb-3">Hourly and part-time: reads all 76 store, restaurant and warehouse employers (about 10 hours, up to 60 new jobs per employer each run).</p>
      )}
      {error && <p className="text-red-700 mb-3">{error}</p>}
      {status && status.startedAt > 0 && (
        <div className="text-sm">
          <p className="font-medium mb-1">
            {running ? "Running" : "Not running"}: {status.done} of {status.total} companies checked,{" "}
            {status.added} jobs added{status.closed ? `, ${status.closed} hidden` : ""}
            {" "}({status.group === "all" ? "all job types" : status.group === "hourly" ? "store and service employers" : status.group}, {status.mode === "entry_level" ? "entry-level" : status.mode === "hourly" ? "hourly and part-time" : "internships"}).
          </p>
          {running && (
            <p className="mb-1">
              {status.current ? `Reading ${status.current} now.` : status.waitSeconds ? `Next company in ${status.waitSeconds} seconds.` : ""}
              {hoursLeft > 0.1 ? ` About ${hoursLeft < 1 ? "less than an hour" : `${Math.round(hoursLeft)} hours`} left.` : ""}
            </p>
          )}
          {status.gaveUp.length > 0 && (
            <p className="text-amber-700 mb-1">Workday stayed busy for: {status.gaveUp.join(", ")}.</p>
          )}
          {status.log.length > 0 && (
            <ul className="list-disc ml-6 text-gray-700 max-h-64 overflow-auto">
              {status.log.map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export default function CompanyJobImportPage() {
  const [running, setRunning] = useState(false);
  const [mode, setMode] = useState<"internship" | "entry_level" | "hourly">("internship");
  const [maxDays, setMaxDays] = useState(7);
  const [group, setGroup] = useState(GROUPS[0]);
  const [startAt, setStartAt] = useState(0);
  const stopRef = useRef(false);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [waiting, setWaiting] = useState<[string, string][]>([]); // Workday companies that were busy
  const [lastDryRun, setLastDryRun] = useState(true);
  // Workday sites are slow and often refuse our server, so they can be left out for a quick run
  const [includeWorkday, setIncludeWorkday] = useState(false); // Workday blocks quick imports from our server

  // retryList: run only these busy Workday companies again
  async function run(dryRun: boolean, retryList?: [string, string][]) {
    const token = localStorage.getItem("token");
    if (!token) {
      setMessage("Please log in as an admin first.");
      return;
    }
    setRunning(true);
    setLastDryRun(dryRun);
    setWaiting([]);
    stopRef.current = false;
    const all: Summary = { added: 0, closed: 0, failed: [], preview: [], skippedWorkday: 0 };
    setSummary(all);
    let offset: number | null = startAt;
    const pending: [string, string][] = []; // Workday companies to try again
    setMessage("Starting...");

    // Goes through one list of companies, two at a time. Returns false if it stopped early.
    const pass = async (groupParam: string, from: number, retryRound: number) => {
      offset = from;
      while (offset !== null && !stopRef.current && (dryRun || all.added < JOB_LIMIT)) {
        const res: Response = await apiFetch("/admin/jobs/company-import", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ dryRun, mode, maxDays, group: groupParam, offset }),
        });
        const data = await readJson(res);
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        all.added += data.added;
        all.closed += data.closed;
        all.failed = [...all.failed, ...data.failed];
        all.preview = [...all.preview, ...data.preview];
        for (const pair of (data.retryLater || []) as [string, string][]) {
          if (!pending.some(([, n]) => n === pair[1])) pending.push(pair);
        }
        setSummary({ ...all });
        offset = data.next;
        setMessage(
          (retryRound ? "Busy Workday companies: " : "") +
          `Checked ${offset ?? data.total} of ${data.total} companies. ` +
          (dryRun ? `${all.added} new jobs found, nothing saved.` : `${all.added} added, ${all.closed} hidden.`)
        );
        if (!retryRound && offset !== null) setStartAt(offset);
      }
      return offset === null;
    };

    try {
      // No waiting: Workday companies that are busy are listed at the end with a "try again" button
      if (retryList) {
        await pass("retry::" + JSON.stringify(retryList), 0, 1);
      } else {
        const groupParam = (includeWorkday ? "" : "noworkday::") + (mode === "hourly" ? "" : group);
        const finished = await pass(groupParam, startAt, 0);
        if (finished) setStartAt(0);
      }
      setWaiting(pending);

      if (stopRef.current) {
        setMessage(`Stopped. ${dryRun ? `${all.added} new jobs found.` : `${all.added} added, ${all.closed} hidden.`}`);
      } else if (!dryRun && all.added >= JOB_LIMIT) {
        setMessage(`Added ${all.added} jobs (limit ${JOB_LIMIT} per run). Click Import jobs again to continue.`);
      } else {
        setMessage(`Done. ${dryRun ? `${all.added} new jobs found, nothing saved.` : `${all.added} added, ${all.closed} hidden.`}`);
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
        Pulls new jobs from well-known companies. Only jobs that match the chosen job type are added. Preview first.
        Imported jobs never create company profiles: a job is linked to a company page only if that company already
        has one.
      </p>
      <label className="block mb-4">
        <span className="font-medium mr-2">Job level</span>
        <select value={mode} disabled={running} className="border rounded px-2 py-1"
          onChange={(e) => { setMode(e.target.value as "internship" | "entry_level" | "hourly"); setStartAt(0); setSummary(null); setMessage(""); }}>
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
          <option value={30}>In the last 30 days</option>
          <option value={0}>Any time</option>
        </select>
      </label>
      {mode !== "hourly" && (
        <label className="block mb-4">
          <span className="font-medium mr-2">Job type</span>
          <select value={group} disabled={running} className="border rounded px-2 py-1"
            onChange={(e) => { setGroup(e.target.value); setStartAt(0); setSummary(null); setMessage(""); }}>
            {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
      )}
      <label className="block mb-4">
        <span className="font-medium mr-2">Skip the first</span>
        <input type="number" min={0} value={startAt} disabled={running} className="border rounded px-2 py-1 w-24"
          onChange={(e) => setStartAt(Math.max(0, Number(e.target.value)))} />
        <span className="ml-2">companies</span>
      </label>
      <label className="block mb-4">
        <input type="checkbox" checked={includeWorkday} disabled={running} className="mr-2"
          onChange={(e) => { setIncludeWorkday(e.target.checked); setStartAt(0); setSummary(null); setMessage(""); }} />
        Include Workday companies (usually refused by Workday from our server; use the slow Workday import below instead)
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
      {!running && waiting.length > 0 && (
        <div className="text-amber-700 mb-3">
          <p>
            Workday was busy for {waiting.length} companies ({waiting.slice(0, 8).map(([, n]) => n).join(", ")}
            {waiting.length > 8 ? ", ..." : ""}). Wait a few minutes, then try them again.
          </p>
          <button onClick={() => run(lastDryRun, waiting)}
            className="mt-2 px-3 py-1 rounded border border-amber-700">
            Try these {waiting.length} again
          </button>
        </div>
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
      <SlowWorkdayPanel />
    </main>
  );
}
