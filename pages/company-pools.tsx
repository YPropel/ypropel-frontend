/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiFetch } from "../apiClient";

export interface PipelinePillar {
  slug: string;
  label: string;
  short_label: string;
  description: string;
  keywords: string[];
  sort_order: number;
}

interface CompanyInfo {
  id: number;
  name: string;
  logo_url?: string;
  industry?: string;
  location?: string;
}

interface PooledCandidate {
  id: number;
  company_id: number;
  candidate_user_id: number;
  pillar: string;
  stage: string;
  notes: string;
  created_at: string;
  updated_at: string;
  name?: string;
  email?: string;
  title?: string;
  major?: string;
  university?: string;
  graduation_year?: string | number;
  experience_level?: string;
  skills?: string[] | string;
  city?: string;
  state?: string;
  country?: string;
  photo_url?: string;
  resume_url?: string;
}

const STAGES = [
  "New",
  "Shortlisted",
  "Contacted",
  "Interviewing",
  "Offer",
  "Hired",
  "Archived",
];

const STAGE_STYLES: Record<string, string> = {
  New: "bg-blue-50 text-blue-800 border-blue-200",
  Shortlisted: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Contacted: "bg-indigo-50 text-indigo-800 border-indigo-200",
  Interviewing: "bg-amber-50 text-amber-800 border-amber-200",
  Offer: "bg-purple-50 text-purple-800 border-purple-200",
  Hired: "bg-green-100 text-green-900 border-green-300",
  Archived: "bg-gray-100 text-gray-600 border-gray-200",
};

function normalizeSkills(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v || "").trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v || "").trim()).filter(Boolean);
        }
      } catch {}
    }
    return trimmed
      .split(/[,|;/]+/)
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

export default function CompanyPoolsPage() {
  const router = useRouter();
  const [pillars, setPillars] = useState<PipelinePillar[]>([]);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [candidates, setCandidates] = useState<PooledCandidate[]>([]);
  const [selectedPillar, setSelectedPillar] = useState<string>("all");
  const [selectedStage, setSelectedStage] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [notesDraft, setNotesDraft] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Load pillars from DB
  useEffect(() => {
    apiFetch("/pipeline-pillars")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setPillars(Array.isArray(data) ? data : []))
      .catch((err) => console.error("Failed to load pillars:", err));
  }, []);

  useEffect(() => {
    if (!router.isReady) return;
    const rawPillar = String(router.query.pillar || "all").toLowerCase();
    if (rawPillar === "all") {
      setSelectedPillar("all");
    } else if (
      pillars.length === 0 ||
      pillars.some((p) => p.slug === rawPillar)
    ) {
      setSelectedPillar(rawPillar);
    } else {
      setSelectedPillar("all");
    }

    if (router.query.added) {
      setSavedBanner("Candidate added to your company talent pool.");
    }
  }, [router.isReady, router.query.pillar, router.query.added, pillars]);

  useEffect(() => {
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      router.replace("/main?next=/company-pools&redirect=/company-pools");
      return;
    }

    let active = true;
    const fetchPools = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch("/company-pools", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));

        if (res.status === 404 && data?.code === "NO_COMPANY") {
          router.replace("/CreateCompany?role=employer");
          return;
        }

        if (!res.ok) {
          throw new Error(data?.error || "Failed to load company pools");
        }

        if (active) {
          setCompany(data.company || null);
          const list: PooledCandidate[] = Array.isArray(data.candidates)
            ? data.candidates
            : [];
          setCandidates(list);

          const initialNotes: Record<number, string> = {};
          list.forEach((c) => {
            initialNotes[c.id] = c.notes || "";
          });
          setNotesDraft(initialNotes);
        }
      } catch (err) {
        console.error("Error loading company pools:", err);
        if (active) {
          setError("Unable to load your company talent pools right now.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchPools();
    return () => {
      active = false;
    };
  }, [router]);

  const pillarMap = useMemo(() => {
    const map: Record<string, PipelinePillar> = {};
    pillars.forEach((p) => {
      map[p.slug] = p;
    });
    return map;
  }, [pillars]);

  const activePillarObj =
    selectedPillar !== "all" ? pillarMap[selectedPillar] : undefined;

  const countsByPillar = useMemo(() => {
    const counts: Record<string, number> = { all: candidates.length };
    pillars.forEach((p) => {
      counts[p.slug] = 0;
    });
    candidates.forEach((c) => {
      counts[c.pillar] = (counts[c.pillar] || 0) + 1;
    });
    return counts;
  }, [candidates, pillars]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (selectedPillar !== "all" && c.pillar !== selectedPillar) return false;
      if (selectedStage !== "ALL" && c.stage !== selectedStage) return false;
      if (!q) return true;

      const haystack = [
        c.name,
        c.email,
        c.title,
        c.major,
        c.university,
        c.city,
        c.state,
        c.country,
        c.notes,
        normalizeSkills(c.skills).join(" "),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [candidates, selectedPillar, selectedStage, searchQuery]);

  const handlePillarTab = (next: string) => {
    setSelectedPillar(next);
    router.replace(
      next === "all" ? "/company-pools" : `/company-pools?pillar=${next}`,
      undefined,
      { shallow: true }
    );
  };

  const handleUpdateEntry = async (
    entryId: number,
    updates: { stage?: string; notes?: string; pillar?: string }
  ) => {
    const token = localStorage.getItem("token");
    if (!token) return;

    setSavingId(entryId);
    try {
      const res = await apiFetch(`/company-pools/${entryId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updates),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data?.error || "Failed to update candidate.");
        return;
      }

      setCandidates((prev) =>
        prev.map((item) =>
          item.id === entryId ? { ...item, ...data.entry } : item
        )
      );
      setSavedBanner("Saved candidate update.");
    } catch (err) {
      console.error("Failed to update pool entry:", err);
      alert("Network error updating candidate.");
    } finally {
      setSavingId(null);
    }
  };

  const handleRemoveEntry = async (entryId: number, candidateName?: string) => {
    const confirmed = window.confirm(
      `Remove ${candidateName || "this candidate"} from this talent pool?`
    );
    if (!confirmed) return;

    const token = localStorage.getItem("token");
    if (!token) return;

    setSavingId(entryId);
    try {
      const res = await apiFetch(`/company-pools/${entryId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        alert("Could not remove candidate.");
        return;
      }
      setCandidates((prev) => prev.filter((item) => item.id !== entryId));
      setSavedBanner("Candidate removed from pool.");
    } catch (err) {
      console.error("Failed to remove candidate:", err);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <>
      <Head>
        <title>
          {company?.name
            ? `${company.name} — Talent Pools | YPropel`
            : "Company Talent Pools | YPropel"}
        </title>
      </Head>

      <div className="min-h-screen bg-gray-50">
        <header className="bg-white border-b border-gray-200">
          <div className="mx-auto max-w-6xl px-4 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link href="/employer" className="flex items-center gap-2.5">
                <img
                  src="/ypropel-logo.png"
                  alt="YPropel"
                  className="h-8 w-8 object-contain"
                />
                <span className="font-bold text-blue-900">YPropel</span>
              </Link>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-900">
                Company Talent Pools
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={
                  selectedPillar === "all"
                    ? "/pipeline"
                    : `/pipeline?pool=${selectedPillar}`
                }
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                + Source More Candidates
              </Link>
              {company?.id && (
                <Link
                  href={`/company/${company.id}`}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Company Profile
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 space-y-6">
          {savedBanner && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              <span>{savedBanner}</span>
              <button
                type="button"
                onClick={() => setSavedBanner(null)}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Company & Pillar Overview */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                {company?.name || "Your Company"} • Active Hiring Pools
              </p>
              <h1 className="mt-1 text-2xl md:text-3xl font-extrabold text-blue-900">
                {activePillarObj
                  ? activePillarObj.label
                  : "All Company Talent Pools"}
              </h1>
              <p className="mt-1 text-sm text-gray-600">
                {activePillarObj
                  ? activePillarObj.description
                  : "Organize shortlisted early-career candidates by pillar, track interview stages, and manage recruiter notes."}
              </p>
            </div>

            {/* Dynamic DB Pillar Tabs with Counts */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <button
                type="button"
                onClick={() => handlePillarTab("all")}
                className={`rounded-xl border p-3 text-left transition ${
                  selectedPillar === "all"
                    ? "border-blue-900 bg-blue-900 text-white"
                    : "border-gray-200 bg-gray-50 text-gray-800 hover:bg-gray-100"
                }`}
              >
                <div className="text-xs font-semibold opacity-80">All Pillars</div>
                <div className="mt-1 text-xl font-extrabold">
                  {countsByPillar.all || 0}
                </div>
              </button>

              {pillars.map((p) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => handlePillarTab(p.slug)}
                  className={`rounded-xl border p-3 text-left transition ${
                    selectedPillar === p.slug
                      ? "border-blue-900 bg-blue-900 text-white"
                      : "border-gray-200 bg-gray-50 text-gray-800 hover:bg-gray-100"
                  }`}
                >
                  <div className="text-xs font-semibold opacity-80 line-clamp-1">
                    {p.short_label}
                  </div>
                  <div className="mt-1 text-xl font-extrabold">
                    {countsByPillar[p.slug] || 0}
                  </div>
                </button>
              ))}
            </div>

            {/* Stage Filter & Search */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-2 border-t border-gray-100">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedStage("ALL")}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    selectedStage === "ALL"
                      ? "bg-blue-900 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  All Stages
                </button>
                {STAGES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedStage(st)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      selectedStage === st
                        ? "bg-blue-900 text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pooled candidates, skills, notes..."
                className="w-full md:w-72 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-900 focus:outline-none"
              />
            </div>
          </div>

          {/* Candidate List */}
          {loading ? (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
              Loading your company pools...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
              {error}
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-10 text-center space-y-3">
              <h2 className="text-lg font-bold text-blue-900">
                No candidates in this pool yet
              </h2>
              <p className="text-sm text-gray-600 max-w-md mx-auto">
                Browse opted-in early-career candidates in the open pipeline and
                click <strong>“Add to Company Pool”</strong> to build your
                shortlist.
              </p>
              <div className="pt-2">
                <Link
                  href={
                    selectedPillar === "all"
                      ? "/pipeline"
                      : `/pipeline?pool=${selectedPillar}`
                  }
                  className="inline-flex items-center rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Browse Open Talent Pipelines →
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredCandidates.map((cand) => {
                const skills = normalizeSkills(cand.skills);
                const locationText = [cand.city, cand.state, cand.country]
                  .filter(Boolean)
                  .join(", ");
                const draftNote = notesDraft[cand.id] ?? cand.notes ?? "";
                const noteChanged = draftNote !== (cand.notes || "");

                return (
                  <div
                    key={cand.id}
                    className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-bold text-blue-900">
                            {cand.name || "YPropel Member"}
                          </h2>
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-900">
                            {pillarMap[cand.pillar]?.short_label || cand.pillar}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              STAGE_STYLES[cand.stage] || STAGE_STYLES.New
                            }`}
                          >
                            {cand.stage}
                          </span>
                        </div>

                        {cand.title && (
                          <p className="text-sm text-gray-700">{cand.title}</p>
                        )}

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                          {locationText && <span>📍 {locationText}</span>}
                          {cand.major && <span>📚 {cand.major}</span>}
                          {cand.university && (
                            <span>
                              🎓 {cand.university}
                              {cand.graduation_year
                                ? ` (${cand.graduation_year})`
                                : ""}
                            </span>
                          )}
                          {cand.experience_level && (
                            <span>⏱ {cand.experience_level}</span>
                          )}
                          {cand.email && (
                            <a
                              href={`mailto:${cand.email}`}
                              className="text-blue-700 underline hover:text-blue-900"
                            >
                              ✉️ {cand.email}
                            </a>
                          )}
                        </div>

                        {skills.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {skills.slice(0, 10).map((skill) => (
                              <span
                                key={skill}
                                className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700"
                              >
                                {skill}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label="Hiring stage"
                          value={cand.stage}
                          disabled={savingId === cand.id}
                          onChange={(e) =>
                            handleUpdateEntry(cand.id, {
                              stage: e.target.value,
                            })
                          }
                          className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 focus:border-blue-900 focus:outline-none"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>
                              Stage: {st}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="Move pillar"
                          value={cand.pillar}
                          disabled={savingId === cand.id}
                          onChange={(e) =>
                            handleUpdateEntry(cand.id, {
                              pillar: e.target.value,
                            })
                          }
                          className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 focus:border-blue-900 focus:outline-none"
                        >
                          {pillars.map((p) => (
                            <option key={p.slug} value={p.slug}>
                              Pool: {p.short_label}
                            </option>
                          ))}
                        </select>

                        {cand.resume_url && (
                          <a
                            href={cand.resume_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Resume →
                          </a>
                        )}

                        <Link
                          href={`/profile/${cand.candidate_user_id}`}
                          className="rounded-lg border border-blue-900 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-50"
                        >
                          Profile
                        </Link>

                        <button
                          type="button"
                          disabled={savingId === cand.id}
                          onClick={() => handleRemoveEntry(cand.id, cand.name)}
                          className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={draftNote}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({
                            ...prev,
                            [cand.id]: e.target.value,
                          }))
                        }
                        placeholder="Add internal recruiter notes (e.g., Strong React portfolio, reach out for Summer Cohort)..."
                        className="flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs text-gray-800 focus:bg-white focus:border-blue-900 focus:outline-none"
                      />
                      {noteChanged && (
                        <button
                          type="button"
                          disabled={savingId === cand.id}
                          onClick={() =>
                            handleUpdateEntry(cand.id, { notes: draftNote })
                          }
                          className="rounded-lg bg-blue-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
                        >
                          {savingId === cand.id ? "Saving..." : "Save Note"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </>
  );
}