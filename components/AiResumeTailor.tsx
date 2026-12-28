/* components/AiResumeTailor.tsx
 * Premium "Tailor resume with AI" button + modal.
 * Flow: upload resume -> AI tailors it to THIS job -> member reviews/edits
 *       (plus gap analysis & interview guide) -> confirms -> downloads PDF/Word.
 * Nothing is saved to the member's profile; the file is only used for this job.
 */
import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "../apiClient";

type ResumeItem = { title?: string; subtitle?: string; dates?: string; bullets?: string[] };
type ResumeSection = { heading: string; items: ResumeItem[] };
type TailoredResume = { name: string; contactLine: string; summary: string; sections: ResumeSection[] };
type TailorResult = {
  tailoredResume: TailoredResume;
  keywordsAdded: string[];
  changesMade: string[];
  atsScoreBefore: number;
  atsScoreAfter: number;
  gapAnalysis: {
    matchedRequirements: string[];
    missingSkills: { skill: string; howToClose: string }[];
    suggestions: string[];
  };
  interviewGuide: {
    roleOverview: string;
    likelyQuestions: { question: string; whyTheyAsk: string; howToAnswer: string }[];
    storiesToPrepare: string[];
    questionsToAskThem: string[];
  };
};
type Status = {
  isPremium: boolean;
  monthlyUsed: number;
  monthlyLimit: number;
  credits: number;
  freeTrialAvailable: boolean;
  canTailor: boolean;
  pricing: { premiumMonthly: number; packs: { id: string; credits: number; priceCents: number }[] };
};

type JobLite = { id: number; title: string; company?: string };

// One shared status request per page (the jobs list has many buttons)
let statusCache: Promise<Status | null> | null = null;
function loadStatus(force = false): Promise<Status | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const token = localStorage.getItem("token");
  if (!token) return Promise.resolve(null);
  if (!statusCache || force) {
    statusCache = apiFetch("/ai-resume/status", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return statusCache;
}

// Tells the admin report that a member clicked the button. Never blocks the member.
function trackClick(jobId: number) {
  const token = localStorage.getItem("token");
  if (!token) return;
  apiFetch("/ai-resume/click", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ jobId }),
    keepalive: true,
  }).catch(() => {});
}

const money = (cents: number) => `$${(cents / 100).toFixed(2).replace(/\.00$/, "")}`;

// ------------------------------------------------------------------
// Button (drop next to any Apply button)
// ------------------------------------------------------------------
export function AiResumeTailorButton({
  job,
  isGuest,
  onRequireAuth,
  size = "md",
  autoOpen = false,
}: {
  job: JobLite;
  isGuest: boolean;
  onRequireAuth: () => void;
  size?: "sm" | "md";
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    if (autoOpen && !isGuest) setOpen(true);
  }, [autoOpen, isGuest]);

  useEffect(() => {
    if (!isGuest) loadStatus().then(setStatus);
  }, [isGuest]);

  // Guests get a free try once they sign up; members see it until they use it
  const showFreeBadge = isGuest || (!!status && !status.isPremium && status.freeTrialAvailable);

  const cls =
    size === "sm"
      ? "inline-flex items-center gap-1 rounded px-4 py-2 text-sm font-medium"
      : "inline-flex items-center gap-1 rounded-lg px-5 py-3 font-semibold";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isGuest) return onRequireAuth();
          trackClick(job.id);
          setOpen(true);
        }}
        className={`${cls} bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:from-purple-700 hover:to-indigo-700 transition`}
        title="AI rewrites your resume for THIS job's keywords, plus a gap analysis and interview guide for this role"
      >
        ✨ Tailor My Resume to This Job
        {showFreeBadge ? (
          <span className="ml-1 rounded bg-emerald-400 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-950">
            1st try free
          </span>
        ) : status ? (
          <span className="ml-1 rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
            {status.isPremium ? "Premium ✓" : "Premium"}
          </span>
        ) : null}
      </button>
      {open && (
        <AiResumeTailorModal
          job={job}
          onClose={() => {
            setOpen(false);
            loadStatus(true).then(setStatus);
          }}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------
// Modal
// ------------------------------------------------------------------
type Step = "upload" | "working" | "result" | "paywall";

export function AiResumeTailorModal({ job, onClose }: { job: JobLite; onClose: () => void }) {
  const [step, setStep] = useState<Step>("upload");
  const [status, setStatus] = useState<Status | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TailorResult | null>(null);
  const [resume, setResume] = useState<TailoredResume | null>(null);
  const [tab, setTab] = useState<"resume" | "gaps" | "interview">("resume");
  const [confirmed, setConfirmed] = useState(false);
  const [downloading, setDownloading] = useState<"pdf" | "docx" | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

  useEffect(() => {
    if (!token) return;
    apiFetch("/ai-resume/status", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (s) {
          setStatus(s);
          if (!s.canTailor) setStep("paywall");
        }
      })
      .catch(() => {});
  }, [token]);

  // Stop the job page behind the window from scrolling
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && step !== "working" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, step]);

  const pickFile = (f: File | null) => {
    setError(null);
    if (!f) return setFile(null);
    const ok = /\.(pdf|docx)$/i.test(f.name);
    if (!ok) return setError("Please choose a PDF or Word (.docx) file.");
    if (f.size > 5 * 1024 * 1024) return setError("That file is larger than 5 MB.");
    setFile(f);
  };

  const runTailor = async () => {
    if (!file || !token) return;
    setError(null);
    setStep("working");
    try {
      const fd = new FormData();
      fd.append("resume", file);
      fd.append("jobId", String(job.id));
      const res = await apiFetch("/ai-resume/tailor", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 402) {
        if (data.status) setStatus(data.status);
        setStep("paywall");
        return;
      }
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      setResult(data.result);
      setResume(data.result.tailoredResume);
      if (data.status) setStatus(data.status);
      setTab("resume");
      setConfirmed(false);
      setStep("result");
    } catch (e: any) {
      setError(e.message);
      setStep("upload");
    }
  };

  const download = async (format: "pdf" | "docx") => {
    if (!resume || !token) return;
    setDownloading(format);
    setError(null);
    try {
      const res = await apiFetch("/ai-resume/download", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ format, resume, jobTitle: job.title }),
      });
      if (!res.ok) throw new Error("Download failed. Please try again.");
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const name = /filename="([^"]+)"/.exec(cd)?.[1] || `Resume.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloaded(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setDownloading(null);
    }
  };

  const checkout = async (kind: string) => {
    if (!token) return;
    setCheckoutLoading(kind);
    setError(null);
    try {
      const res = await apiFetch("/ai-resume/checkout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ kind, jobId: job.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Couldn't start checkout.");
      window.location.href = data.url;
    } catch (e: any) {
      setError(e.message);
      setCheckoutLoading(null);
    }
  };

  // ---- resume editing helpers ----
  const updateResume = (fn: (r: TailoredResume) => void) =>
    setResume((prev) => {
      if (!prev) return prev;
      const copy: TailoredResume = JSON.parse(JSON.stringify(prev));
      fn(copy);
      return copy;
    });

  const allowanceText = () => {
    if (!status) return null;
    if (status.isPremium)
      return `Premium: ${Math.max(0, status.monthlyLimit - status.monthlyUsed)} of ${status.monthlyLimit} tailorings left this month`;
    if (status.freeTrialAvailable) return "Your first tailoring is free 🎉";
    if (status.credits > 0) return `You have ${status.credits} credit${status.credits > 1 ? "s" : ""} left`;
    return null;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative flex w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92vh]">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 rounded-t-2xl border-b bg-white px-6 py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
              ✨ Tailor your resume to this job
            </p>
            <h2 className="text-lg font-bold text-blue-900">
              {job.title}
              {job.company ? <span className="font-normal text-gray-600"> · {job.company}</span> : null}
            </h2>
          </div>
          {step !== "working" && (
            <button
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-2xl leading-none text-gray-600 hover:bg-gray-200 hover:text-gray-900"
              aria-label="Close"
              title="Close"
            >
              ×
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          {/* STEP: upload */}
          {step === "upload" && (
            <div className="space-y-5">
              {status && !status.isPremium && status.freeTrialAvailable && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                  🎁 <strong>Your first tailoring is free.</strong> No payment needed. Try it on this job.
                </div>
              )}
              <p className="text-gray-700">
                Upload your current resume. Our AI will rewrite it specifically for{" "}
                <strong>
                  {job.title}
                  {job.company ? ` at ${job.company}` : ""}
                </strong>{" "}
                using this role&apos;s key ATS keywords, then give you a <strong>gap analysis</strong> and an <strong>interview guide</strong>.
                You review everything before downloading.
              </p>
              <div
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  pickFile(e.dataTransfer.files?.[0] || null);
                }}
                className="cursor-pointer rounded-xl border-2 border-dashed border-purple-300 bg-purple-50/50 p-8 text-center hover:bg-purple-50"
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={(e) => pickFile(e.target.files?.[0] || null)}
                />
                {file ? (
                  <p className="font-medium text-purple-900">📄 {file.name}</p>
                ) : (
                  <>
                    <p className="font-medium text-purple-900">Click or drop your resume here</p>
                    <p className="mt-1 text-sm text-gray-500">PDF or Word (.docx), up to 5 MB</p>
                  </>
                )}
              </div>
              <p className="text-xs text-gray-500">
                Your resume is only used to create this tailored version. It is not saved to your profile. The AI never
                adds experience or skills you don&apos;t have; missing skills appear in your gap analysis instead.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-purple-800">{allowanceText()}</span>
                <button
                  type="button"
                  disabled={!file}
                  onClick={runTailor}
                  className="rounded-lg bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                >
                  Tailor my resume to this job
                </button>
              </div>
            </div>
          )}

          {/* STEP: working */}
          {step === "working" && (
            <div className="py-12 text-center">
              <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-purple-200 border-t-purple-600" />
              <p className="font-medium text-blue-900">Reading your resume and the job description…</p>
              <p className="mt-1 text-sm text-gray-500">This usually takes 20–40 seconds.</p>
            </div>
          )}

          {/* STEP: paywall */}
          {step === "paywall" && status && (
            <div className="space-y-5">
              <p className="text-gray-700">
                {status.isPremium
                  ? `You've used all ${status.monthlyLimit} premium tailorings this month. Grab a credit pack to keep going.`
                  : "You've used your free try. Upgrade to tailor your resume for every job you apply to."}
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {!status.isPremium && (
                  <div className="rounded-xl border-2 border-purple-500 p-5 sm:col-span-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-purple-700">Best value</p>
                    <h3 className="text-lg font-bold text-blue-900">
                      Student Premium · {money(status.pricing.premiumMonthly)}/month{" "}
                      <span className="text-sm font-semibold text-emerald-700">
                        (${(status.pricing.premiumMonthly / 100 / status.monthlyLimit).toFixed(2)}/job)
                      </span>
                    </h3>
                    <PremiumBenefits monthlyLimit={status.monthlyLimit} />
                    <button
                      onClick={() => checkout("subscription")}
                      disabled={!!checkoutLoading}
                      className="mt-4 w-full rounded-lg bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                    >
                      {checkoutLoading === "subscription" ? "Redirecting…" : "Go Premium"}
                    </button>
                    <p className="mt-2 text-center text-sm font-medium text-gray-700">Cancel anytime. No commitment.</p>
                  </div>
                )}
                {status.pricing.packs.map((p) => (
                  <div key={p.id} className="rounded-xl border p-5">
                    <h3 className="font-bold text-blue-900">
                      {p.credits} job{p.credits > 1 ? "s" : ""} · {money(p.priceCents)}{" "}
                      {p.credits > 1 && (
                        <span className="text-sm font-semibold text-gray-500">
                          (${(p.priceCents / 100 / p.credits).toFixed(2)}/job)
                        </span>
                      )}
                    </h3>
                    <p className="mt-1 text-sm text-gray-600">One-time payment, no subscription.</p>
                    <button
                      onClick={() => checkout(p.id)}
                      disabled={!!checkoutLoading}
                      className="mt-3 w-full rounded-lg border border-purple-600 px-4 py-2 font-semibold text-purple-700 hover:bg-purple-50 disabled:opacity-50"
                    >
                      {checkoutLoading === p.id ? "Redirecting…" : "Buy"}
                    </button>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-500">Secure payment by Stripe. You&apos;ll come right back to this job.</p>
            </div>
          )}

          {/* STEP: result */}
          {step === "result" && result && resume && (
            <div className="space-y-4">
              {/* Score + keywords */}
              <div className="flex flex-wrap items-center gap-4 rounded-xl bg-gradient-to-r from-purple-50 to-emerald-50 p-4">
                <div className="text-center">
                  <p className="text-xs text-gray-500">ATS match</p>
                  <p className="text-xl font-bold">
                    <span className="text-gray-400">{result.atsScoreBefore}%</span>
                    <span className="mx-1 text-gray-400">→</span>
                    <span className="text-emerald-700">{result.atsScoreAfter}%</span>
                  </p>
                </div>
                <div className="flex-1 min-w-[200px]">
                  <p className="mb-1 text-xs text-gray-500">Keywords added</p>
                  <div className="flex flex-wrap gap-1">
                    {result.keywordsAdded.map((k) => (
                      <span key={k} className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                        {k}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex gap-1 border-b">
                {(
                  [
                    ["resume", "Tailored resume"],
                    ["gaps", "Gap analysis"],
                    ["interview", "Interview guide"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`px-4 py-2 text-sm font-semibold -mb-px border-b-2 ${
                      tab === id ? "border-purple-600 text-purple-700" : "border-transparent text-gray-500 hover:text-gray-800"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === "resume" && (
                <div className="space-y-4">
                  {result.changesMade.length > 0 && (
                    <details className="rounded-lg bg-gray-50 px-4 py-2 text-sm">
                      <summary className="cursor-pointer font-medium text-gray-700">What we changed</summary>
                      <ul className="mt-2 list-disc pl-5 text-gray-600 space-y-1">
                        {result.changesMade.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <p className="text-xs text-gray-500">Review every line and edit anything that isn&apos;t accurate.</p>
                  <div className="rounded-xl border p-4 space-y-3">
                    <input
                      value={resume.name}
                      onChange={(e) => updateResume((r) => (r.name = e.target.value))}
                      className="w-full text-center text-xl font-bold outline-none focus:bg-yellow-50"
                    />
                    <input
                      value={resume.contactLine}
                      onChange={(e) => updateResume((r) => (r.contactLine = e.target.value))}
                      className="w-full text-center text-sm text-gray-600 outline-none focus:bg-yellow-50"
                    />
                    <SectionHeading text="Summary" />
                    <AutoTextarea value={resume.summary} onChange={(v) => updateResume((r) => (r.summary = v))} />
                    {resume.sections.map((s, si) => (
                      <div key={si}>
                        <SectionHeading text={s.heading} />
                        {s.items.map((it, ii) => (
                          <div key={ii} className="mb-2">
                            {(it.title || it.dates) && (
                              <div className="flex gap-2">
                                <input
                                  value={it.title || ""}
                                  onChange={(e) => updateResume((r) => (r.sections[si].items[ii].title = e.target.value))}
                                  className="flex-1 text-sm font-semibold outline-none focus:bg-yellow-50"
                                />
                                <input
                                  value={it.dates || ""}
                                  onChange={(e) => updateResume((r) => (r.sections[si].items[ii].dates = e.target.value))}
                                  className="w-40 text-right text-sm outline-none focus:bg-yellow-50"
                                />
                              </div>
                            )}
                            {it.subtitle !== undefined && it.subtitle !== "" && (
                              <input
                                value={it.subtitle}
                                onChange={(e) => updateResume((r) => (r.sections[si].items[ii].subtitle = e.target.value))}
                                className="w-full text-sm italic text-gray-700 outline-none focus:bg-yellow-50"
                              />
                            )}
                            {(it.bullets || []).map((b, bi) => (
                              <div key={bi} className="flex gap-2 pl-2">
                                <span className="pt-1 text-sm">•</span>
                                <AutoTextarea
                                  value={b}
                                  onChange={(v) =>
                                    updateResume((r) => {
                                      r.sections[si].items[ii].bullets![bi] = v;
                                    })
                                  }
                                />
                                <button
                                  type="button"
                                  title="Remove this line"
                                  onClick={() =>
                                    updateResume((r) => {
                                      r.sections[si].items[ii].bullets!.splice(bi, 1);
                                    })
                                  }
                                  className="text-gray-300 hover:text-red-500"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === "gaps" && (
                <div className="space-y-4 text-sm">
                  <ListBlock title="✅ Requirements you already meet" items={result.gapAnalysis.matchedRequirements} />
                  <div>
                    <h4 className="mb-2 font-semibold text-blue-900">⚠️ Gaps to close</h4>
                    {result.gapAnalysis.missingSkills.length === 0 ? (
                      <p className="text-gray-600">No major gaps found. Nice!</p>
                    ) : (
                      <ul className="space-y-2">
                        {result.gapAnalysis.missingSkills.map((m, i) => (
                          <li key={i} className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                            <p className="font-semibold text-amber-900">{m.skill}</p>
                            <p className="text-gray-700">{m.howToClose}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <ListBlock title="💡 Other ways to strengthen your application" items={result.gapAnalysis.suggestions} />
                </div>
              )}

              {tab === "interview" && (
                <div className="space-y-4 text-sm">
                  {result.interviewGuide.roleOverview && (
                    <p className="rounded-lg bg-blue-50 p-3 text-gray-800">{result.interviewGuide.roleOverview}</p>
                  )}
                  <div>
                    <h4 className="mb-2 font-semibold text-blue-900">🎤 Questions they&apos;ll likely ask</h4>
                    <ol className="space-y-3 list-decimal pl-5">
                      {result.interviewGuide.likelyQuestions.map((q, i) => (
                        <li key={i}>
                          <p className="font-semibold text-gray-900">{q.question}</p>
                          {q.whyTheyAsk && <p className="text-gray-500">Why they ask: {q.whyTheyAsk}</p>}
                          {q.howToAnswer && <p className="text-gray-700">How to answer: {q.howToAnswer}</p>}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <ListBlock title="📖 Stories to prepare (STAR method)" items={result.interviewGuide.storiesToPrepare} />
                  <ListBlock title="🙋 Questions to ask them" items={result.interviewGuide.questionsToAskThem} />
                </div>
              )}

              {/* Confirm + download */}
              <div className="border-t pt-4 space-y-3">
                <label className="flex items-start gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-1"
                  />
                  I reviewed my tailored resume and everything in it is accurate.
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    disabled={!confirmed || !!downloading}
                    onClick={() => download("pdf")}
                    className="rounded-lg bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                  >
                    {downloading === "pdf" ? "Preparing…" : "Download PDF"}
                  </button>
                  <button
                    disabled={!confirmed || !!downloading}
                    onClick={() => download("docx")}
                    className="rounded-lg border border-purple-600 px-5 py-2.5 font-semibold text-purple-700 hover:bg-purple-50 disabled:opacity-50"
                  >
                    {downloading === "docx" ? "Preparing…" : "Download Word"}
                  </button>
                  <button
                    onClick={onClose}
                    className="ml-auto rounded-lg border border-gray-300 px-5 py-2.5 font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    {downloaded ? "Done, close" : "Close"}
                  </button>
                </div>
                {downloaded ? (
                  <p className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
                    ✓ Downloaded! Close this window and click <strong>Apply</strong> on this job to attach your new resume.
                  </p>
                ) : (
                  <p className="text-xs text-gray-500">
                    After downloading, use the Apply button on this job and attach your new resume.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Shared Student Premium benefits list + a stand-alone upgrade window
// (used by the Freelance page; reuse it for any future premium feature)
// ------------------------------------------------------------------
export function PremiumBenefits({ monthlyLimit = 30 }: { monthlyLimit?: number }) {
  return (
    <ul className="mt-2 space-y-1 text-sm text-gray-700">
      <li>✓ Up to {monthlyLimit} tailored resumes a month</li>
      <li>✓ Gap analysis &amp; interview guide for every job</li>
      <li>✓ Post your freelance services on our Freelance page</li>
      <li>✓ Same-day alerts when companies post jobs in your target role</li>
      <li>
        ✓ Personalized interview prep for the job you land an interview for{" "}
        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
          Coming soon
        </span>
      </li>
      <li>✓ Premium mini courses</li>
    </ul>
  );
}

export async function fetchIsPremium(): Promise<boolean | null> {
  const s = await loadStatus(true);
  return s ? s.isPremium : null;
}

export function PremiumUpgradeModal({
  title,
  message,
  returnPath,
  onClose,
  singleCourse,
}: {
  title: string;
  message: string;
  returnPath: string;
  onClose: () => void;
  /** Mini courses page: also offer this one course for a one-time price */
  singleCourse?: { id: number; title: string; priceCents?: number };
}) {
  const [loading, setLoading] = useState<null | "subscription" | "course">(null);
  const [error, setError] = useState<string | null>(null);

  const subscribe = async (kind: "subscription" | "course" = "subscription") => {
    const token = localStorage.getItem("token");
    if (!token) return;
    setLoading(kind);
    setError(null);
    try {
      const res = await apiFetch("/ai-resume/checkout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(
          kind === "course"
            ? { kind: "mini_course", courseId: singleCourse?.id }
            : { kind: "subscription", returnPath }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Couldn't start checkout.");
      window.location.href = data.url;
    } catch (e: any) {
      setError(e.message);
      setLoading(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-2xl leading-none text-gray-600 hover:bg-gray-200"
          aria-label="Close"
        >
          ×
        </button>
        <p className="text-xs font-bold uppercase tracking-wide text-purple-700">⭐ Student Premium</p>
        <h2 className="mt-1 pr-10 text-xl font-bold text-blue-900">{title}</h2>
        <p className="mt-2 text-gray-700">{message}</p>
        {error && <p className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="mt-4 rounded-xl border-2 border-purple-500 p-5">
          <h3 className="text-lg font-bold text-blue-900">
            Student Premium · $8/month <span className="text-sm font-semibold text-emerald-700">($0.27/job)</span>
          </h3>
          <PremiumBenefits />
          <button
            onClick={() => subscribe("subscription")}
            disabled={!!loading}
            className="mt-4 w-full rounded-lg bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
          >
            {loading === "subscription" ? "Redirecting…" : "Go Premium"}
          </button>
          <p className="mt-2 text-center text-sm font-medium text-gray-700">Cancel anytime. No commitment.</p>
        </div>
        {singleCourse && (
          <div className="mt-4 rounded-xl border p-5">
            <h3 className="font-bold text-blue-900">
              Just this course · {money(singleCourse.priceCents ?? 499)}
            </h3>
            <p className="mt-1 text-sm text-gray-600">
              One-time payment for <strong>{singleCourse.title}</strong>, with lifetime access. No subscription.
            </p>
            <button
              onClick={() => subscribe("course")}
              disabled={!!loading}
              className="mt-3 w-full rounded-lg border border-purple-600 px-4 py-2 font-semibold text-purple-700 hover:bg-purple-50 disabled:opacity-50"
            >
              {loading === "course" ? "Redirecting…" : "Buy this course"}
            </button>
          </div>
        )}
        <p className="mt-3 text-xs text-gray-500">Secure payment by Stripe.</p>
      </div>
    </div>
  );
}

function SectionHeading({ text }: { text: string }) {
  return <h3 className="border-b border-gray-400 pb-0.5 text-sm font-bold uppercase tracking-wide text-gray-800">{text}</h3>;
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div>
      <h4 className="mb-2 font-semibold text-blue-900">{title}</h4>
      <ul className="list-disc space-y-1 pl-5 text-gray-700">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

function AutoTextarea({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.style.height = "auto";
      ref.current.style.height = `${ref.current.scrollHeight}px`;
    }
  }, [value]);
  return (
    <textarea
      ref={ref}
      value={value}
      rows={1}
      onChange={(e) => onChange(e.target.value)}
      className="w-full resize-none overflow-hidden text-sm text-gray-800 outline-none focus:bg-yellow-50"
    />
  );
}
