import React, { useRef, useState } from "react";
import { apiFetch } from "../apiClient";

// Admin: read every open US job from a company career page link, then add the chosen ones to YPropel.
type Level = "internship" | "entry_level" | "hourly" | "unstated" | "senior";
// new: not on YPropel yet; saved: was there before; hidden: there, but students can't see it
type Status = "new" | "saved" | "hidden" | "added" | "failed";
type FoundJob = {
  id: string;
  title: string;
  location: string;
  url: string;
  postedAt: number | null;
  postedLabel?: string; // when the site only says "Posted 30+ Days Ago"
  level: Level;
  status: Status;
  reason?: string; // why it was not added
};

const LEVELS: { value: Level; label: string }[] = [
  { value: "internship", label: "Internships" },
  { value: "entry_level", label: "Entry level / new grad" },
  { value: "hourly", label: "Hourly" },
  { value: "unstated", label: "Level not in title" },
  { value: "senior", label: "Senior / manager" },
];
const STUDENT_LEVELS: Level[] = ["internship", "entry_level", "hourly"];
const HOURLY_LEVELS: Level[] = ["hourly", "unstated"];
const BATCH = 5;
const STATUS_LABELS: Partial<Record<Status, { text: string; style: string }>> = {
  added: { text: "Added now", style: "bg-green-100 text-green-800" },
  saved: { text: "Already on YPropel", style: "bg-gray-100 text-gray-700" },
  hidden: { text: "On YPropel, but hidden from students", style: "bg-amber-100 text-amber-900" },
  failed: { text: "Not added", style: "bg-red-100 text-red-800" },
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const LOGIN_EXPIRED = "login-expired";
const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

export default function CareerPageImport({ token }: { token: string }) {
  const [url, setUrl] = useState("");
  const [days, setDays] = useState(15);
  const [hourlyOnly, setHourlyOnly] = useState(false);
  const [scannedUrl, setScannedUrl] = useState("");
  const [scannedHourly, setScannedHourly] = useState(false);
  const [perMinute, setPerMinute] = useState(0); // over 0: the site only lets us read this many pages or jobs a minute
  const [unread, setUnread] = useState<{ start: number; total: number } | null>(null); // set while the list is incomplete
  const scanned = useRef({ found: new Map<string, FoundJob>(), abroad: 0, undated: 0, insurance: 0, days: 0, hourly: false, partTime: "" });
  const [company, setCompany] = useState("");
  const [jobs, setJobs] = useState<FoundJob[] | null>(null);
  const [levels, setLevels] = useState<Level[]>(STUDENT_LEVELS);
  const [titleText, setTitleText] = useState(""); // only show jobs with these words in the title
  const [unticked, setUnticked] = useState<string[]>([]);
  const [busy, setBusy] = useState<"" | "scan" | "import">("");
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [area, setArea] = useState<"scan" | "import">("scan"); // messages show next to the button that was clicked
  const stop = useRef(false);

  async function call(path: string, body: object) {
    // Read again each time, so logging in from another tab is enough to continue here
    const login = localStorage.getItem("token") || token;
    const res = await apiFetch(`/admin/career-page/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${login}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (!data) {
      throw new Error(
        res.status === 404
          ? "The backend does not have the career page import yet. Push the backend files, then try again."
          : `The server did not answer properly (HTTP ${res.status}). Please try again.`
      );
    }
    if (res.status === 401 || (res.status === 403 && /token/i.test(data.error || ""))) throw new Error(LOGIN_EXPIRED);
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  // Waits for a busy site, but reacts to Stop right away
  async function pause(ms: number) {
    const end = Date.now() + ms; // by the clock, because browsers slow timers down in background tabs
    while (Date.now() < end && !stop.current) await wait(500);
  }

  function begin(kind: "scan" | "import") {
    stop.current = false;
    setBusy(kind);
    setArea(kind);
    setError("");
    setMessage("");
  }

  function handleScan(e: React.FormEvent) {
    e.preventDefault();
    setJobs(null);
    setUnticked([]);
    setTitleText("");
    setLevels(hourlyOnly ? HOURLY_LEVELS : STUDENT_LEVELS);
    setScannedHourly(hourlyOnly);
    setPerMinute(0);
    scanned.current = { found: new Map(), abroad: 0, undated: 0, insurance: 0, days, hourly: hourlyOnly, partTime: "" };
    readList(url.trim(), 0, 0);
  }

  // Reads the list from the given place, so a stopped or interrupted list can be continued
  async function readList(link: string, from: number, knownTotal: number) {
    begin("scan");
    setUnread(null);
    setProgress(from ? "Continuing..." : "Opening the career page...");
    const left = scanned.current;
    const { found, days } = left;
    // Jobs added since the list was read keep their label
    for (const j of jobs || []) if (from && found.has(j.id)) found.set(j.id, j);
    let start: number | null = from;
    let total = knownTotal;
    let filters = "";
    try {
      while (start !== null && !stop.current) {
        const data: any = await call("scan", { url: link, days, start, hourly: left.hourly, partTime: left.partTime });
        left.partTime = data.partTime;
        if (!start) setCompany(data.company);
        setScannedUrl(link);
        setPerMinute(data.perMinute);
        total = data.total || total; // some sites only give the total with the first page
        const used = [data.search && `the search "${data.search}"`, data.filters && plural(data.filters, "filter")].filter(Boolean);
        filters =
          (used.length ? ` Used ${used.join(" and ")} from your link.` : "") +
          (data.partTime ? " Only read jobs the company marks as part time." : "");
        for (const j of data.jobs as FoundJob[]) if (!found.has(j.id)) found.set(j.id, j);
        left.abroad += data.abroad;
        left.undated += data.undated;
        left.insurance += data.insurance;
        start = data.next;
        setJobs([...found.values()]);
        const read = start !== null && total ? ` Read ${start.toLocaleString()} of ${total.toLocaleString()} on the site${
              data.perMinute ? `, at most ${plural(Math.ceil((total - start) / (20 * data.perMinute)), "minute")} left` : ""
            }.` : "";
        if (start !== null) {
          setProgress(`${plural(found.size, "job")} found so far.${read}${data.waitMs ? waitText(data) : ""}`);
          if (data.waitMs) await pause(data.waitMs);
        }
      }
      const notes = [
        left.abroad && `${plural(left.abroad, "job")} outside the US`,
        left.insurance && plural(left.insurance, "insurance job"),
        left.undated && `${plural(left.undated, "job")} with no posting date`,
      ].filter(Boolean);
      const there = [...found.values()].filter((j) => j.status !== "new").length;
      setMessage(
        `${stop.current ? "Stopped. " : ""}Found ${plural(found.size, "US job")}${days ? ` posted in the last ${days} days` : ""}.${filters}` +
          (there ? ` ${there.toLocaleString()} already on YPropel.` : "") +
          (notes.length ? ` Left out: ${notes.join(", ")}.` : "")
      );
    } catch (err: any) {
      setError(err.message || "Could not read that career page.");
    } finally {
      if (start !== null && (start > 0 || found.size)) setUnread({ start, total });
      setProgress("");
      setBusy("");
    }
  }

  const waitText = (data: { waitMs: number; perMinute?: number }) =>
    data.perMinute || perMinute
      ? ` Workday only allows about ${data.perMinute || perMinute} requests a minute, so this continues in ${Math.ceil(data.waitMs / 1000)} seconds.`
      : " The site asked us to slow down, continuing in a moment...";
  const canAdd = (j: FoundJob) => j.status === "new" || j.status === "failed";
  const shown = (jobs || []).filter(
    (j) => levels.includes(j.level) && j.title.toLowerCase().includes(titleText.trim().toLowerCase())
  );
  const chosen = shown.filter((j) => canAdd(j) && !unticked.includes(j.id));

  async function handleImport() {
    if (!company.trim()) {
      setError("Please fill in the company name.");
      return;
    }
    begin("import");
    const all = chosen.map((j) => j.id);
    let queue = all;
    let added = 0;
    let already = 0;
    const problems: { id: string; title: string; reason: string }[] = [];
    let failed = false;
    setProgress(`Adding ${plural(all.length, "job")}...`);
    try {
      while (queue.length && !stop.current) {
        setProgress(`Adding jobs: ${all.length - queue.length} of ${all.length} done...`);
        const batch = queue.slice(0, BATCH);
        const data = await call("import", { url: scannedUrl, company, ids: batch, hourly: scannedHourly });
        added += data.added.length;
        already += data.already.length;
        problems.push(...data.skipped);
        setJobs((prev) =>
          (prev || []).map((j) => {
            const problem = data.skipped.find((s: { id: string }) => s.id === j.id);
            if (problem) return { ...j, status: "failed" as Status, reason: problem.reason };
            if (data.added.includes(j.id)) return { ...j, status: "added" as Status, reason: undefined };
            if (data.already.includes(j.id)) return { ...j, status: "saved" as Status, reason: undefined };
            return j;
          })
        );
        queue = [...data.remaining, ...queue.slice(BATCH)];
        if (data.waitMs && queue.length) {
          setProgress(`${all.length - queue.length} of ${all.length} done.${waitText(data)}`);
          await pause(data.waitMs);
        }
      }
    } catch (err: any) {
      failed = true;
      setError(err.message === LOGIN_EXPIRED ? LOGIN_EXPIRED : `${err.message} Click the green button again to continue with the rest.`);
    } finally {
      if (added || already || !failed) setMessage(
        `${stop.current ? "Stopped. " : ""}${added && !problems.length ? "✅ " : ""}Added ${plural(added, "job")} to YPropel.` +
          (already ? ` ${plural(already, "job")} already there before.` : "") +
          (problems.length ? ` ${plural(problems.length, "job")} not added, see the reasons in the list.` : "")
      );
      setProgress("");
      setBusy("");
    }
  }

  const saved = shown.filter((j) => j.status === "saved");

  async function handleMoveToTop() {
    begin("import");
    setProgress("Moving jobs to the top...");
    try {
      const data = await call("move-to-top", { url: scannedUrl, ids: saved.map((j) => j.id) });
      const rest = saved.length - data.moved.length;
      setMessage(
        `Moved ${plural(data.moved.length, "job")} to the top of the YPropel jobs pages.` +
          (rest ? ` ${plural(rest, "job")} came from another import, so the date was left as it is.` : "")
      );
    } catch (err: any) {
      setError(err.message || "Could not move the jobs.");
    } finally {
      setProgress("");
      setBusy("");
    }
  }

  const toggleLevel = (level: Level) =>
    setLevels((prev) => (prev.includes(level) ? prev.filter((l) => l !== level) : [...prev, level]));
  const toggleJob = (id: string) =>
    setUnticked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const feedback = (
    <div className="space-y-2">
      <div role="status" className="text-sm">
        {progress && <p className="text-indigo-800">{progress}</p>}
        {message && <p className="font-medium text-emerald-900">{message}</p>}
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-800 bg-red-50 border border-red-200 rounded p-3">
          {error === LOGIN_EXPIRED ? (
            <>
              Your YPropel login has expired. {area === "import" && "Your list is kept. "}
              <a href="/main?view=login" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                Log in again in a new tab
              </a>
              , then come back here and click the same button again.
            </>
          ) : (
            error
          )}
        </p>
      )}
    </div>
  );

  return (
    <section className="p-4 border rounded bg-emerald-50 mb-8 space-y-3">
      <h2 className="text-lg font-semibold text-emerald-900">Import all jobs from a company career page</h2>
      <form onSubmit={handleScan} className="space-y-3">
        <div>
          <label htmlFor="career_url" className="block font-semibold mb-1">
            Career page link
          </label>
          <input
            id="career_url"
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://jobs.nvidia.com/careers"
            className="w-full border rounded px-3 py-2 bg-white"
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="career_days" className="block font-semibold mb-1">
              Posted
            </label>
            <select
              id="career_days"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="border rounded px-3 py-2 bg-white"
            >
              <option value={5}>Last 5 days</option>
              <option value={15}>Last 15 days</option>
              <option value={30}>Last 30 days</option>
              <option value={0}>All open jobs</option>
            </select>
          </div>
          <div>
            <label htmlFor="career_kind" className="block font-semibold mb-1">
              Looking for
            </label>
            <select
              id="career_kind"
              value={hourlyOnly ? "hourly" : "student"}
              onChange={(e) => {
                const hourly = e.target.value === "hourly";
                setHourlyOnly(hourly);
                if (hourly) setDays(0); // stores keep the same hourly jobs open for months
              }}
              className="border rounded px-3 py-2 bg-white"
            >
              <option value="student">Internships, entry level and hourly</option>
              <option value="hourly">Hourly jobs (stores, restaurants, warehouses)</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={busy !== ""}
            className="bg-indigo-600 text-white px-5 py-2 rounded hover:bg-indigo-700 disabled:opacity-50"
          >
            {busy === "scan" ? "Reading jobs..." : "Find jobs"}
          </button>
          {busy !== "" && (
            <button
              type="button"
              onClick={() => {
                stop.current = true;
              }}
              className="border border-gray-400 bg-white px-4 py-2 rounded hover:bg-gray-100"
            >
              Stop
            </button>
          )}
        </div>
        <p className="text-xs text-gray-600">
          US jobs only. You can filter the list on the company&apos;s site first and paste that link. Nothing is added until you click the green button. Big companies can take a few minutes with
          &quot;All open jobs&quot;.
        </p>
      </form>

      {area === "scan" && feedback}
      {unread && busy === "" && (
        <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded p-3 flex flex-wrap items-center gap-3">
          <span>
            This list is incomplete: read {unread.start.toLocaleString()}
            {unread.total ? ` of ${unread.total.toLocaleString()}` : ""} jobs on the site.
          </span>
          <button
            type="button"
            onClick={() => readList(scannedUrl, unread.start, unread.total)}
            className="border border-amber-700 bg-white px-3 py-1 rounded font-medium hover:bg-amber-100"
          >
            Continue reading
          </button>
        </div>
      )}

      {jobs && jobs.length > 0 && (
        <div className="bg-white border rounded p-4 space-y-3">
          <div>
            <label htmlFor="career_company" className="block font-semibold mb-1">
              Company name shown on YPropel
            </label>
            <input
              id="career_company"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </div>

          <fieldset>
            <legend className="font-semibold mb-1">Which jobs to add</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {LEVELS.map(({ value, label }) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={levels.includes(value)}
                    onChange={() => toggleLevel(value)}
                    className="h-4 w-4"
                  />
                  {label} ({jobs.filter((j) => j.level === value).length})
                </label>
              ))}
            </div>
          </fieldset>
          {scannedHourly ? (
            <p className="text-xs text-gray-700">Every job you add from this list is saved under Hourly Roles.</p>
          ) : (
            (levels.includes("senior") || levels.includes("unstated")) && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                YPropel has no job type for senior jobs or jobs with no level in the title, so students will see them under
                Entry Level.
              </p>
            )
          )}

          <div>
            <label htmlFor="career_title" className="block font-semibold mb-1">
              Only jobs with these words in the title
            </label>
            <input
              id="career_title"
              value={titleText}
              onChange={(e) => setTitleText(e.target.value)}
              placeholder="For example: stock associate (leave empty for all)"
              className="w-full border rounded px-3 py-2"
            />
          </div>

          <ul className="max-h-96 overflow-y-auto border rounded divide-y">
            {shown.length === 0 && (
              <li className="p-3 text-sm text-gray-600">No jobs match the levels and title words above.</li>
            )}
            {shown.map((j) => (
              <li key={j.id} className="flex items-start gap-3 p-2.5 text-sm">
                <input
                  type="checkbox"
                  aria-label={`Add ${j.title}`}
                  checked={canAdd(j) && !unticked.includes(j.id)}
                  disabled={!canAdd(j) || busy !== ""}
                  onChange={() => toggleJob(j.id)}
                  className="h-4 w-4 mt-0.5"
                />
                <div className="min-w-0">
                  <a href={j.url} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-800 hover:underline">
                    {j.title}
                  </a>
                  <p className="text-xs text-gray-600">
                    {[
                      j.location,
                      j.postedLabel || (j.postedAt && `Posted ${new Date(j.postedAt).toLocaleDateString()}`),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {STATUS_LABELS[j.status] && (
                    <p className="mt-1 text-xs">
                      <span className={`inline-block rounded px-2 py-0.5 font-medium ${STATUS_LABELS[j.status]!.style}`}>
                        {STATUS_LABELS[j.status]!.text}
                        {j.reason && `: ${j.reason}`}
                      </span>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={handleImport}
            disabled={busy !== "" || chosen.length === 0}
            className="bg-green-600 text-white px-6 py-2 rounded font-medium hover:bg-green-700 disabled:opacity-50"
          >
            {busy === "import"
              ? "Adding..."
              : shown.length > 0 && !shown.some(canAdd)
              ? "All these jobs are already on YPropel"
              : `Add ${plural(chosen.length, "job")} to YPropel`}
          </button>
          {saved.length > 0 && (
            <button
              type="button"
              onClick={handleMoveToTop}
              disabled={busy !== ""}
              className="ml-3 border border-green-700 text-green-800 bg-white px-4 py-2 rounded font-medium hover:bg-green-50 disabled:opacity-50"
            >
              Move {plural(saved.length, "saved job")} to the top
            </button>
          )}
          {perMinute > 0 && busy === "" && chosen.length > perMinute && (
            <p className="text-xs text-gray-700">
              Workday only allows about {perMinute} requests a minute, so adding {plural(chosen.length, "job")} takes about{" "}
              {plural(Math.ceil(chosen.length / perMinute), "minute")}. Keep this page open. You can stop and continue any time.
            </p>
          )}
          {area === "import" && feedback}
        </div>
      )}
    </section>
  );
}
