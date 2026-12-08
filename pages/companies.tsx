/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import Avatar from "../components/Avatar";
import ChatWindow from "../components/ChatWindow";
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
  candidate_user_id?: number;
  user_id?: number;
  pillar: string;
  stage?: string;
  notes: string;
  created_at: string;
  updated_at: string;
  name?: string;
  email?: string;
  title?: string;
  tagline?: string;
  major?: string;
  major_other?: string | null;
  university?: string;
  graduation_year?: string | number | null;
  experience_level?: string;
  skills?: string[] | string;
  courses_completed?: string;
  projects_completed?: string;
  volunteering_work?: string;
  company?: string;
  city?: string;
  state?: string;
  country?: string;
  photo_url?: string;
  resume_url?: string | null;
  open_to_opportunities?: boolean;
  pipeline_opt_in?: boolean;
  target_roles?: string[] | string;
  target_role_other?: string | null;
}

const BEFORE_2015_VALUE = 2014;

function formatGraduationYear(year?: string | number | null): string | null {
  if (!year) return null;
  return Number(year) === BEFORE_2015_VALUE ? "Before 2015" : String(year);
}

function formatSkillsText(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((v) => String(v || "").trim())
      .filter(Boolean)
      .join(", ");
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((v) => String(v || "").trim())
            .filter(Boolean)
            .join(", ");
        }
      } catch {}
    }
    return trimmed;
  }
  return "";
}

function normalizeSkills(value: unknown): string[] {
  const text = formatSkillsText(value);
  if (!text) return [];
  return text
    .split(/[,|;/]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

function getCandidateUserId(cand: PooledCandidate): number | null {
  const raw = cand.candidate_user_id ?? cand.user_id;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function getCandidateTargetRoles(cand: PooledCandidate): string[] {
  const roles = Array.isArray(cand.target_roles)
    ? cand.target_roles.map((r) => String(r || "").trim()).filter(Boolean)
    : typeof cand.target_roles === "string" && cand.target_roles.trim() !== ""
    ? cand.target_roles
        .split(/[,|;/]+/)
        .map((r) => r.trim())
        .filter(Boolean)
    : [];
  const other =
    typeof cand.target_role_other === "string" &&
    cand.target_role_other.trim() !== ""
      ? [cand.target_role_other.trim()]
      : [];
  return Array.from(new Set([...roles, ...other]));
}

export default function CompanyPoolsPage() {
  const router = useRouter();
  const [pillars, setPillars] = useState<PipelinePillar[]>([]);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [candidates, setCandidates] = useState<PooledCandidate[]>([]);
  const [selectedPillar, setSelectedPillar] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [notesDraft, setNotesDraft] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const [viewingCandidate, setViewingCandidate] = useState<PooledCandidate | null>(
    null
  );
  const [loadingProfileDetail, setLoadingProfileDetail] = useState(false);
  const [chatWithUserId, setChatWithUserId] = useState<number | null>(null);

  const queryCompanyId = useMemo(() => {
    if (!router.isReady) return "";
    const raw = router.query.companyId;
    return typeof raw === "string" && raw.trim() ? raw.trim() : "";
  }, [router.isReady, router.query.companyId]);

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
      setSavedBanner("Candidate saved to your open role pipeline.");
    }
  }, [router.isReady, router.query.pillar, router.query.added, pillars]);

  useEffect(() => {
    if (!router.isReady) return;

    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      const targetPath = queryCompanyId
        ? `/company-pools?companyId=${encodeURIComponent(queryCompanyId)}`
        : "/company-pools";
      router.replace(
        `/main?next=${encodeURIComponent(targetPath)}&redirect=${encodeURIComponent(
          targetPath
        )}`
      );
      return;
    }

    let active = true;
    const fetchPools = async () => {
      setLoading(true);
      setError(null);
      try {
        const endpoint = queryCompanyId
          ? `/company-pools?companyId=${encodeURIComponent(queryCompanyId)}`
          : "/company-pools";
        const res = await apiFetch(endpoint, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));

        if (res.status === 404 && data?.code === "NO_COMPANY") {
          router.replace("/CreateCompany?role=employer");
          return;
        }

        if (!res.ok) {
          throw new Error(data?.error || "Failed to load open role pipeline");
        }

        if (active) {
          setCompany(
            data.company ||
              (queryCompanyId ? { id: Number(queryCompanyId), name: "" } : null)
          );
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
        console.error("Error loading open role pipeline:", err);
        if (active) {
          setError("Unable to load the open role pipeline right now.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchPools();
    return () => {
      active = false;
    };
  }, [router, router.isReady, queryCompanyId]);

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
      if (!q) return true;

      const haystack = [
        c.name,
        c.email,
        c.title,
        c.major_other || c.major,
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
  }, [candidates, selectedPillar, searchQuery]);

  const handleOpenCandidateProfile = async (cand: PooledCandidate) => {
    setViewingCandidate(cand);
    const memberId = getCandidateUserId(cand);
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;

    if (!memberId || !token) return;

    setLoadingProfileDetail(true);
    try {
      const res = await apiFetch(`/users/${memberId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const fullUser = await res.json();
        setViewingCandidate((prev) =>
          prev && prev.id === cand.id
            ? {
                ...prev,
                ...fullUser,
                id: prev.id,
                pillar: prev.pillar,
                notes: prev.notes,
              }
            : prev
        );
      }
    } catch (err) {
      console.error("Could not load full candidate profile:", err);
    } finally {
      setLoadingProfileDetail(false);
    }
  };

  const handlePillarTab = (next: string) => {
    setSelectedPillar(next);
    const params = new URLSearchParams();
    if (queryCompanyId) params.set("companyId", queryCompanyId);
    if (next !== "all") params.set("pillar", next);
    const qs = params.toString();
    router.replace(qs ? `/company-pools?${qs}` : "/company-pools", undefined, {
      shallow: true,
    });
  };

  const handleUpdateEntry = async (
    entryId: number,
    updates: { notes?: string; pillar?: string }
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
        alert(data?.error || "Failed to update saved candidate.");
        return;
      }

      setCandidates((prev) =>
        prev.map((item) =>
          item.id === entryId ? { ...item, ...data.entry } : item
        )
      );
      setSavedBanner("Open role pipeline updated.");
    } catch (err) {
      console.error("Failed to update saved candidate:", err);
      alert("Network error updating saved candidate.");
    } finally {
      setSavingId(null);
    }
  };

  const handleRemoveEntry = async (entryId: number, candidateName?: string) => {
    const confirmed = window.confirm(
      `Remove ${candidateName || "this candidate"} from your open role pipeline?`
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
      setSavedBanner("Candidate removed from open role pipeline.");
    } catch (err) {
      console.error("Failed to remove candidate:", err);
    } finally {
      setSavingId(null);
    }
  };

  const viewingRoles = viewingCandidate
    ? getCandidateTargetRoles(viewingCandidate)
    : [];
  const viewingSkillsText = viewingCandidate
    ? formatSkillsText(viewingCandidate.skills)
    : "";
  const viewingGradYear = viewingCandidate
    ? formatGraduationYear(viewingCandidate.graduation_year)
    : null;

  const activeCompanyId = company?.id || (queryCompanyId ? Number(queryCompanyId) : null);

  const manageJobsHref = activeCompanyId
    ? `/company/${activeCompanyId}#posted-jobs`
    : "/CreateCompany?role=employer";

  return (
    <>
      <Head>
        <title>
          {company?.name
            ? `${company.name} — Open Role Pipeline | YPropel`
            : "Open Role Pipeline | YPropel"}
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
                Open Role Pipeline
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={manageJobsHref}
                className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 transition"
              >
                Manage Posted Jobs
              </Link>
              <Link
                href={
                  selectedPillar === "all"
                    ? "/pipeline"
                    : `/pipeline?pool=${selectedPillar}`
                }
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition"
              >
                + Browse More Candidates
              </Link>
              {activeCompanyId && (
                <Link
                  href={`/company/${activeCompanyId}`}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition"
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

          {/* Company & Open Role Pipeline Overview */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                {company?.name || "Your Company"} • Open Role Pipeline Across
                Different Roles
              </p>
              <h1 className="mt-1 text-2xl md:text-3xl font-extrabold text-blue-900">
                {activePillarObj
                  ? `Open Pipeline — ${activePillarObj.short_label}`
                  : "Open Role Pipeline (All Roles)"}
              </h1>
              <p className="mt-1 text-sm text-gray-600">
                Organize opted-in early-career talent across different role tracks
                and career pillars, review shared resumes, message candidates
                directly, and keep notes in one place.
              </p>
            </div>

            {/* Dynamic DB Role/Pillar Tabs with Counts */}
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
                <div className="text-xs font-semibold opacity-80">All Roles</div>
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

            {/* Search */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-gray-100">
              <span className="text-xs font-medium text-gray-500">
                {loading
                  ? "Loading open role pipeline..."
                  : `${filteredCandidates.length} candidate${
                      filteredCandidates.length === 1 ? "" : "s"
                    } in pipeline`}
              </span>

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search candidates, roles, skills, notes..."
                className="w-full sm:w-80 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-900 focus:outline-none"
              />
            </div>
          </div>

          {/* Candidate List */}
          {loading ? (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
              Loading your open role pipeline...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
              {error}
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-10 text-center space-y-3">
              <h2 className="text-lg font-bold text-blue-900">
                No candidates in this role track yet
              </h2>
              <p className="text-sm text-gray-600 max-w-md mx-auto">
                Browse opted-in early-career candidates across different roles and
                click <strong>“Save Candidate”</strong> to add them to this
                pipeline.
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
                  Browse Talent Pipelines →
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredCandidates.map((cand) => {
                const skills = normalizeSkills(cand.skills);
                const majorDisplay = cand.major_other || cand.major;
                const locationText = [cand.city, cand.state, cand.country]
                  .filter(Boolean)
                  .join(", ");
                const draftNote = notesDraft[cand.id] ?? cand.notes ?? "";
                const noteChanged = draftNote !== (cand.notes || "");
                const memberUserId = getCandidateUserId(cand);

                return (
                  <div
                    key={cand.id}
                    className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <Avatar
                          name={cand.name || "YPropel Member"}
                          photoUrl={cand.photo_url}
                          size={52}
                        />
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-blue-900">
                              {cand.name || "YPropel Member"}
                            </h2>
                            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-900">
                              {pillarMap[cand.pillar]?.short_label || cand.pillar}
                            </span>
                          </div>

                          {cand.title && (
                            <p className="text-sm text-gray-700">{cand.title}</p>
                          )}

                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                            {locationText && <span>📍 {locationText}</span>}
                            {majorDisplay && <span>📚 {majorDisplay}</span>}
                            {cand.university && (
                              <span>
                                🎓 {cand.university}
                                {formatGraduationYear(cand.graduation_year)
                                  ? ` (${formatGraduationYear(cand.graduation_year)})`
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
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label="Role track"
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
                              Role Track: {p.short_label}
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

                        <button
                          type="button"
                          onClick={() => handleOpenCandidateProfile(cand)}
                          className="rounded-lg border border-blue-900 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-50"
                        >
                          View Profile
                        </button>

                        {memberUserId && (
                          <button
                            type="button"
                            onClick={() => setChatWithUserId(memberUserId)}
                            className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700"
                          >
                            Message
                          </button>
                        )}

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
                        placeholder="Add a role or hiring note (e.g., Strong React portfolio, fit for Engineering or Product)..."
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

        {/* Read-Only Candidate Profile Modal */}
        {viewingCandidate && (
          <div
            className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4"
            onClick={() => setViewingCandidate(null)}
          >
            <div
              className="bg-white p-6 rounded-lg shadow-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setViewingCandidate(null)}
                className="absolute top-3 right-4 text-gray-500 hover:text-gray-800 text-2xl font-bold"
                aria-label="Close profile"
              >
                &times;
              </button>

              <div className="flex items-start gap-4 border-b pb-4 mb-4">
                <Avatar
                  name={viewingCandidate.name || "YPropel Member"}
                  photoUrl={viewingCandidate.photo_url}
                  size={80}
                />
                <div className="flex-grow">
                  <h2 className="text-2xl font-bold text-[#001f3f]">
                    {viewingCandidate.name || "YPropel Member"}
                  </h2>
                  {viewingCandidate.title && (
                    <p className="text-base font-medium text-gray-700">
                      {viewingCandidate.title}
                    </p>
                  )}
                  {viewingCandidate.tagline && (
                    <p className="text-sm text-gray-600 mt-0.5">
                      {viewingCandidate.tagline}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 mt-2">
                    {viewingCandidate.experience_level && (
                      <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                        {viewingCandidate.experience_level}
                      </span>
                    )}
                    {viewingCandidate.open_to_opportunities !== false && (
                      <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-green-100 text-green-800">
                        Open to Opportunities
                      </span>
                    )}
                    {viewingCandidate.pipeline_opt_in !== false && (
                      <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800">
                        Active in Company Pipelines
                      </span>
                    )}
                  </div>
                  {loadingProfileDetail && (
                    <p className="text-xs text-gray-400 mt-1">
                      Refreshing full profile details...
                    </p>
                  )}
                </div>
              </div>

              <div className="mb-4 pb-4 border-b">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Target Roles &amp; Pipeline Interests
                </h3>
                {viewingRoles.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {viewingRoles.map((role) => (
                      <span
                        key={role}
                        className="px-2.5 py-1 text-xs font-medium rounded-full bg-blue-50 text-blue-800 border border-blue-200"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">
                    No target roles specified yet.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-gray-800 mb-4 pb-4 border-b">
                <div>
                  <span className="block text-xs font-semibold text-gray-500">
                    University
                  </span>
                  <span>{viewingCandidate.university || "Not provided"}</span>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-gray-500">
                    Graduation Year
                  </span>
                  <span>{viewingGradYear || "Not provided"}</span>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-gray-500">
                    Major
                  </span>
                  <span>
                    {viewingCandidate.major_other ||
                      viewingCandidate.major ||
                      "Not provided"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-gray-500">
                    Experience Level
                  </span>
                  <span>
                    {viewingCandidate.experience_level || "Not provided"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-gray-500">
                    Current / Past Company
                  </span>
                  <span>{viewingCandidate.company || "Not provided"}</span>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-gray-500">
                    Location
                  </span>
                  <span>
                    {[
                      viewingCandidate.city,
                      viewingCandidate.state,
                      viewingCandidate.country,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Not provided"}
                  </span>
                </div>
              </div>

              <div className="space-y-4 text-sm text-gray-800">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Skills
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-gray-700">
                    {viewingSkillsText || "Not provided"}
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Courses Completed
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-gray-700">
                    {viewingCandidate.courses_completed &&
                    viewingCandidate.courses_completed.trim() !== ""
                      ? viewingCandidate.courses_completed
                      : "Not provided"}
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Projects Completed
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-gray-700">
                    {viewingCandidate.projects_completed &&
                    viewingCandidate.projects_completed.trim() !== ""
                      ? viewingCandidate.projects_completed
                      : "Not provided"}
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Volunteering Work
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-gray-700">
                    {viewingCandidate.volunteering_work &&
                    viewingCandidate.volunteering_work.trim() !== ""
                      ? viewingCandidate.volunteering_work
                      : "Not provided"}
                  </p>
                </div>

                {viewingCandidate.resume_url && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Resume
                    </h3>
                    <a
                      href={viewingCandidate.resume_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block mt-1 text-blue-600 hover:underline font-medium"
                    >
                      View / Download Resume
                    </a>
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t flex justify-end gap-3">
                {getCandidateUserId(viewingCandidate) && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = getCandidateUserId(viewingCandidate);
                      setViewingCandidate(null);
                      if (targetId) setChatWithUserId(targetId);
                    }}
                    className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 text-sm font-medium"
                  >
                    Send Message
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingCandidate(null)}
                  className="border border-gray-300 text-gray-700 px-4 py-2 rounded hover:bg-gray-100 text-sm font-medium"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Chat Modal */}
        {chatWithUserId && (
          <div
            className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4"
            onClick={() => setChatWithUserId(null)}
          >
            <div
              className="bg-white p-6 rounded shadow-lg w-11/12 max-w-3xl max-h-[80vh] overflow-auto relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setChatWithUserId(null)}
                className="absolute top-2 right-2 text-gray-500 hover:text-gray-700 text-2xl font-bold"
                aria-label="Close chat"
              >
                &times;
              </button>
              <ChatWindow otherUserId={chatWithUserId} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}