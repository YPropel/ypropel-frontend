/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiFetch } from "../apiClient";

type PipelineKey =
  | "all"
  | "software-engineering"
  | "product-management"
  | "marketing-growth"
  | "cybersecurity";

type PillarSlug = Exclude<PipelineKey, "all">;

interface PipelineMember {
  id: string | number;
  name?: string;
  full_name?: string;
  title?: string;
  headline?: string;
  role?: string;
  major?: string;
  major_other?: string;
  target_roles?: string[] | string;
  targetRoles?: string[] | string;
  target_role_other?: string;
  skills?: string[] | string;
  experience_level?: string;
  years_experience?: number | string;
  location?: string;
  city?: string;
  state?: string;
  country?: string;
  university?: string;
  graduation_year?: string | number;
  photo_url?: string;
  resume_url?: string;
  resumeUrl?: string;
  pipeline_opt_in?: boolean;
  pipelineOptIn?: boolean;
  include_in_pipelines?: boolean;
  includeInPipelines?: boolean;
  share_resume?: boolean;
  shareResume?: boolean;
}

const POOL_CONFIG: Record<
  PillarSlug,
  {
    label: string;
    shortLabel: string;
    keywords: string[];
  }
> = {
  "software-engineering": {
    label: "Software Engineering & AI",
    shortLabel: "Software & AI",
    keywords: [
      "software",
      "engineer",
      "developer",
      "frontend",
      "backend",
      "full stack",
      "fullstack",
      "ai",
      "machine learning",
      "python",
      "typescript",
      "javascript",
      "react",
      "node",
      "sql",
      "cloud",
    ],
  },
  "product-management": {
    label: "Product Management & Strategy",
    shortLabel: "Product & Strategy",
    keywords: [
      "product",
      "pm",
      "apm",
      "strategy",
      "roadmap",
      "analytics",
      "operations",
      "bizops",
      "business analyst",
    ],
  },
  "marketing-growth": {
    label: "Marketing, Social Media & Growth",
    shortLabel: "Marketing & Growth",
    keywords: [
      "marketing",
      "growth",
      "social media",
      "content",
      "brand",
      "seo",
      "tiktok",
      "linkedin",
      "copywriting",
      "campaign",
      "community",
    ],
  },
  cybersecurity: {
    label: "Cybersecurity & IT Operations",
    shortLabel: "Cybersecurity & IT",
    keywords: [
      "cyber",
      "security",
      "soc",
      "infosec",
      "iam",
      "it",
      "network",
      "linux",
      "compliance",
      "cloud security",
    ],
  },
};

function normalizeList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => String(item || "").trim())
            .filter(Boolean);
        }
      } catch {
        // fall through to delimiter split
      }
    }
    return trimmed
      .split(/[,|;/]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function getResumeUrl(member: PipelineMember): string {
  return String(member.resume_url ?? member.resumeUrl ?? "").trim();
}

function getLocationLabel(member: PipelineMember): string {
  if (member.location && String(member.location).trim()) {
    return String(member.location).trim();
  }
  return [member.city, member.state, member.country]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(", ");
}

function getTargetRolesList(member: PipelineMember): string[] {
  const baseRoles = normalizeList(
    member.target_roles ?? member.targetRoles ?? member.role ?? ""
  );
  const otherRole = String(member.target_role_other || "").trim();
  if (otherRole && !baseRoles.includes(otherRole)) {
    baseRoles.push(otherRole);
  }
  return baseRoles;
}

function isOptedInToPipeline(member: PipelineMember): boolean {
  return Boolean(
    member.pipeline_opt_in ??
      member.pipelineOptIn ??
      member.include_in_pipelines ??
      member.includeInPipelines ??
      false
  );
}

function matchesPool(member: PipelineMember, pool: PipelineKey): boolean {
  if (pool === "all") return true;
  const config = POOL_CONFIG[pool];
  if (!config) return true;

  const targetRoles = getTargetRolesList(member).map((r) => r.toLowerCase());
  const skills = normalizeList(member.skills ?? "").map((s) => s.toLowerCase());
  const headline = String(member.title || member.headline || "").toLowerCase();
  const majorText = [member.major, member.major_other]
    .map((m) => String(m || "").toLowerCase())
    .filter(Boolean);

  const haystack = [...targetRoles, ...skills, headline, ...majorText].join(" ");
  return config.keywords.some((kw) => haystack.includes(kw));
}

function inferBestPillar(member: PipelineMember): PillarSlug {
  const pillars = Object.keys(POOL_CONFIG) as PillarSlug[];
  for (const p of pillars) {
    if (matchesPool(member, p)) return p;
  }
  return "software-engineering";
}

export default function EmployerPipelinePage() {
  const router = useRouter();
  const [selectedPool, setSelectedPool] = useState<PipelineKey>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [members, setMembers] = useState<PipelineMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [addingMemberId, setAddingMemberId] = useState<string | number | null>(
    null
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsSignedIn(Boolean(localStorage.getItem("token")));
    }
  }, []);

  useEffect(() => {
    if (!router.isReady) return;
    const rawPool = String(router.query.pool || "all").toLowerCase();
    if (rawPool in POOL_CONFIG) {
      setSelectedPool(rawPool as PipelineKey);
    } else {
      setSelectedPool("all");
    }
  }, [router.isReady, router.query.pool]);

  useEffect(() => {
    let active = true;
    const loadPipelineMembers = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch("/users/pipeline-candidates", {
          method: "GET",
        });
        if (!res.ok) {
          throw new Error("Could not load opted-in pipeline members.");
        }
        const data = await res.json();
        const list: PipelineMember[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.candidates)
          ? data.candidates
          : Array.isArray(data?.users)
          ? data.users
          : [];

        const optedInOnly = list.filter(isOptedInToPipeline);
        if (active) {
          setMembers(optedInOnly);
        }
      } catch (err) {
        console.error("Error loading pipeline candidates:", err);
        if (active) {
          setError(
            "Unable to load pipeline candidates right now. Please try again or switch pools."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadPipelineMembers();
    return () => {
      active = false;
    };
  }, []);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((member) => {
      if (!matchesPool(member, selectedPool)) return false;
      if (!q) return true;

      const displayName = String(
        member.name || member.full_name || ""
      ).toLowerCase();
      const roles = getTargetRolesList(member).join(" ").toLowerCase();
      const skills = normalizeList(member.skills ?? "")
        .join(" ")
        .toLowerCase();
      const location = getLocationLabel(member).toLowerCase();
      const headline = String(
        member.title || member.headline || ""
      ).toLowerCase();

      return (
        displayName.includes(q) ||
        roles.includes(q) ||
        skills.includes(q) ||
        location.includes(q) ||
        headline.includes(q)
      );
    });
  }, [members, selectedPool, searchQuery]);

  const handlePoolChange = (nextPool: PipelineKey) => {
    setSelectedPool(nextPool);
    router.replace(
      nextPool === "all" ? "/pipeline" : `/pipeline?pool=${nextPool}`,
      undefined,
      { shallow: true }
    );
  };

  const handleAddToCompanyPool = async (member: PipelineMember) => {
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;

    const currentPath =
      selectedPool === "all" ? "/pipeline" : `/pipeline?pool=${selectedPool}`;

    if (!token) {
      try {
        sessionStorage.setItem("returnTo", currentPath);
      } catch {}
      router.push(
        `/main?next=${encodeURIComponent(currentPath)}&redirect=${encodeURIComponent(
          currentPath
        )}`
      );
      return;
    }

    const targetPillar: PillarSlug =
      selectedPool === "all" ? inferBestPillar(member) : selectedPool;

    setAddingMemberId(member.id);
    try {
      const res = await apiFetch("/company-pools/add", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          candidateId: member.id,
          pillar: targetPillar,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 404 && data?.code === "NO_COMPANY") {
        router.push("/CreateCompany?role=employer");
        return;
      }

      if (!res.ok) {
        alert(data?.error || "Could not add candidate to your company pool.");
        return;
      }

      if (data?.company?.id) {
        try {
          localStorage.setItem("companyId", String(data.company.id));
        } catch {}
      }

      router.push(
        `/company-pools?pillar=${encodeURIComponent(
          targetPillar
        )}&added=${encodeURIComponent(String(member.id))}`
      );
    } catch (err) {
      console.error("Failed to add candidate to company pool:", err);
      alert("Network error adding candidate to your company pool.");
    } finally {
      setAddingMemberId(null);
    }
  };

  return (
    <>
      <Head>
        <title>Open Talent Pipelines | YPropel for Employers</title>
      </Head>

      <div className="min-h-screen bg-gray-50">
        {/* Top Bar */}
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
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                Opted-In Pipeline View
              </span>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/employer"
                className="text-sm font-medium text-gray-700 hover:text-blue-900"
              >
                ← Employer Overview
              </Link>
              {isSignedIn && (
                <Link
                  href="/company-pools"
                  className="rounded-lg border border-blue-900 bg-white px-4 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-50"
                >
                  My Company Pools
                </Link>
              )}
              <Link
                href="/CreateCompany?role=employer"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                {isSignedIn ? "Company / Add Role" : "Create Free Company Profile"}
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 space-y-6">
          {/* Header & Controls */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-5">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-blue-900">
                {selectedPool === "all"
                  ? "All Active Early-Career Pipelines"
                  : `${POOL_CONFIG[selectedPool].label} Pipeline`}
              </h1>
              <p className="mt-1 text-sm text-gray-600">
                Showing early-career candidates (0–5 yrs) who toggled{" "}
                <strong className="text-gray-800">
                  “Include Me in Company Pipelines &amp; Share My Resume”
                </strong>{" "}
                and match this track’s target roles or skills.
              </p>
            </div>

            {/* Pool Selector Pills */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handlePoolChange("all")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedPool === "all"
                    ? "bg-blue-900 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                All Pipelines
              </button>
              {(Object.keys(POOL_CONFIG) as Array<PillarSlug>).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handlePoolChange(key)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    selectedPool === key
                      ? "bg-blue-900 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {POOL_CONFIG[key].shortLabel}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by skill (React, Python, SQL), target role, or location..."
                className="w-full sm:max-w-md rounded-lg border border-gray-300 px-3.5 py-2 text-sm focus:border-blue-900 focus:outline-none"
              />
              <span className="text-xs font-medium text-gray-500">
                {loading
                  ? "Loading matches..."
                  : `${filteredMembers.length} matched candidate${
                      filteredMembers.length === 1 ? "" : "s"
                    }`}
              </span>
            </div>
          </div>

          {/* Results */}
          {loading ? (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
              Loading opted-in pipeline members...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
              {error}
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center space-y-3">
              <h2 className="text-lg font-bold text-blue-900">
                No matching opted-in candidates for this filter yet
              </h2>
              <p className="text-sm text-gray-600 max-w-lg mx-auto">
                Try switching to another pipeline pool, clearing your search keyword, or
                emailing{" "}
                <a
                  href="mailto:ypropel@ypropel.com"
                  className="underline font-semibold text-emerald-700"
                >
                  ypropel@ypropel.com
                </a>{" "}
                to claim your 3 free matched candidates.
              </p>
              <div className="pt-2 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    handlePoolChange("all");
                  }}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Reset Filters
                </button>
                <Link
                  href="/CreateCompany?role=employer"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Open Pipeline Track
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMembers.map((member) => {
                const displayName =
                  member.name || member.full_name || "YPropel Member";
                const subtitle = member.title || member.headline || "";
                const locationText = getLocationLabel(member);
                const targetRoles = getTargetRolesList(member);
                const skills = normalizeList(member.skills ?? "");
                const resumeLink = getResumeUrl(member);
                const isAdding = addingMemberId === member.id;

                return (
                  <div
                    key={member.id}
                    className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h2 className="text-base font-bold text-blue-900">
                            {displayName}
                          </h2>
                          {subtitle && (
                            <p className="text-xs text-gray-600 mt-0.5">
                              {subtitle}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Pipeline + Resume Opt-In
                        </span>
                      </div>

                      <div className="text-xs text-gray-500 flex flex-wrap gap-x-3 gap-y-1">
                        {locationText && <span>📍 {locationText}</span>}
                        {member.university && <span>🎓 {member.university}</span>}
                        {(member.experience_level ||
                          member.years_experience !== undefined) && (
                          <span>
                            ⏱{" "}
                            {member.experience_level ||
                              `${member.years_experience} yrs exp`}
                          </span>
                        )}
                      </div>

                      {targetRoles.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-1">
                            Target Roles
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {targetRoles.map((role) => (
                              <span
                                key={role}
                                className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-900"
                              >
                                {role}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {skills.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-1">
                            Skills
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {skills.slice(0, 8).map((skill) => (
                              <span
                                key={skill}
                                className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700"
                              >
                                {skill}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-3">
                      {resumeLink ? (
                        <a
                          href={resumeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-emerald-700 underline hover:text-emerald-800"
                        >
                          View Shared Resume →
                        </a>
                      ) : (
                        <span className="text-xs text-gray-400">
                          Resume shared inside profile
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={isAdding}
                        onClick={() => handleAddToCompanyPool(member)}
                        className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
                      >
                        {isAdding ? "Adding..." : "Add to Company Pool"}
                      </button>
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