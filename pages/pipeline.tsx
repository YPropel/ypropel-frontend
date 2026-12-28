/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiFetch } from "../apiClient";

const FREE_POOL_CANDIDATE_LIMIT = 4;

export interface PipelinePillar {
  slug: string;
  label: string;
  short_label: string;
  description: string;
  keywords: string[];
  sort_order: number;
}

interface CompanyOption {
  id: number;
  name: string;
  is_company_premium?: boolean;
}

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
  has_resume?: boolean;
  pipeline_opt_in?: boolean;
  pipelineOptIn?: boolean;
  include_in_pipelines?: boolean;
  includeInPipelines?: boolean;
  share_resume?: boolean;
  shareResume?: boolean;
}

interface SavedPoolEntry {
  id: number;
  candidate_user_id?: number;
  user_id?: number;
  pillar: string;
}

function normalizeList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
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

function matchesPillar(
  member: PipelineMember,
  pillar?: PipelinePillar
): boolean {
  if (!pillar) return true;

  const selectedRoles = getTargetRolesList(member)
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);

  if (selectedRoles.length === 0) return false;

  const pillarMatchValues = new Set(
    [pillar.label, pillar.short_label, pillar.slug, ...(pillar.keywords || [])]
      .filter(Boolean)
      .map((v) => String(v).trim().toLowerCase())
  );

  return selectedRoles.some((role) => pillarMatchValues.has(role));
}

function inferBestPillarSlug(
  member: PipelineMember,
  pillars: PipelinePillar[]
): string {
  for (const p of pillars) {
    if (matchesPillar(member, p)) return p.slug;
  }
  return pillars[0]?.slug || "software-engineering";
}

export default function EmployerPipelinePage() {
  const router = useRouter();
  const [pillars, setPillars] = useState<PipelinePillar[]>([]);
  const [selectedPool, setSelectedPool] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [members, setMembers] = useState<PipelineMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  const [namesHidden, setNamesHidden] = useState(false);
  const [addingMemberId, setAddingMemberId] = useState<string | number | null>(
    null
  );

  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [isCompanyPremium, setIsCompanyPremium] = useState(false);
  const [savedEntries, setSavedEntries] = useState<SavedPoolEntry[]>([]);
  const [upgradeModalPillar, setUpgradeModalPillar] = useState<string | null>(
    null
  );
  const [upgradingPlan, setUpgradingPlan] = useState(false);

  const queryCompanyId =
    (typeof router.query.companyId === "string" && router.query.companyId.trim()) ||
    (typeof router.query.companyid === "string" && router.query.companyid.trim()) ||
    null;

  useEffect(() => {
    if (!router.isReady) return;
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    setIsSignedIn(Boolean(token));

    if (!token) return;

    const effectiveCompanyId =
      queryCompanyId ||
      (typeof window !== "undefined" ? localStorage.getItem("companyId") : null);

    const poolsUrl = effectiveCompanyId
      ? `/company-pools?companyId=${encodeURIComponent(effectiveCompanyId)}`
      : "/company-pools";

    let active = true;
    const loadEmployerPoolState = async () => {
      try {
        const [poolsRes, meRes] = await Promise.all([
          apiFetch(poolsUrl, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          apiFetch("/users/me", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        let premiumFlag = false;

        if (poolsRes.ok) {
          const poolData = await poolsRes.json().catch(() => ({}));
          if (active) {
            const list: CompanyOption[] = Array.isArray(poolData?.companies)
              ? poolData.companies
              : poolData?.company
              ? [poolData.company]
              : [];
            setCompanies(list);
            const activeId = poolData?.company?.id
              ? String(poolData.company.id)
              : effectiveCompanyId || "";
            setSelectedCompanyId(activeId);
            if (activeId) {
              try {
                localStorage.setItem("companyId", activeId);
              } catch {}
            }
            if (Array.isArray(poolData?.candidates)) {
              setSavedEntries(poolData.candidates);
            }
          }
          premiumFlag = Boolean(
            poolData?.isCompanyPremium ??
              poolData?.is_company_premium ??
              poolData?.company?.is_company_premium
          );
        }

        if (meRes.ok) {
          const meData = await meRes.json().catch(() => ({}));
          if (typeof meData?.is_company_premium === "boolean") {
            premiumFlag = meData.is_company_premium;
          }
        }

        if (active) {
          setIsCompanyPremium(premiumFlag);
        }
      } catch (err) {
        console.error("Failed to load employer pool limits:", err);
      }
    };

    loadEmployerPoolState();
    return () => {
      active = false;
    };
  }, [router.isReady, queryCompanyId]);

  const handleCompanySwitch = (nextCompanyId: string) => {
    setSelectedCompanyId(nextCompanyId);
    try {
      localStorage.setItem("companyId", nextCompanyId);
    } catch {}
    const query: Record<string, string> = { companyId: nextCompanyId };
    if (selectedPool !== "all") query.pool = selectedPool;
    router.replace({ pathname: router.pathname, query }, undefined, {
      shallow: true,
    });
  };

  const handleUpgradeToUnlimited = async () => {
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;

    if (!token) {
      router.push("/main");
      return;
    }

    setUpgradingPlan(true);
    try {
      const res = await apiFetch(
        "/payment/create-subscription-checkout-session",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            companyId: selectedCompanyId ? Number(selectedCompanyId) : undefined,
          }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        alert(data?.error || "Could not start subscription checkout.");
        return;
      }

      window.location.href = data.url;
    } catch (err) {
      console.error("Upgrade checkout error:", err);
      alert("Network error starting subscription checkout.");
    } finally {
      setUpgradingPlan(false);
    }
  };

  useEffect(() => {
    apiFetch("/pipeline-pillars")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setPillars(Array.isArray(data) ? data : []))
      .catch((err) => console.error("Failed to load pipeline pillars:", err));
  }, []);

  const activePillars = useMemo(() => {
    if (pillars.length === 0) return [];
    if (members.length === 0) return [];
    return pillars.filter((p) => members.some((m) => matchesPillar(m, p)));
  }, [pillars, members]);

  useEffect(() => {
    if (!router.isReady) return;
    const rawPool = String(router.query.pool || "all").toLowerCase();
    if (rawPool === "all") {
      setSelectedPool("all");
    } else if (pillars.length === 0 || loading) {
      setSelectedPool(rawPool);
    } else if (activePillars.some((p) => p.slug === rawPool)) {
      setSelectedPool(rawPool);
    } else {
      setSelectedPool("all");
      router.replace(router.pathname, undefined, { shallow: true });
    }
  }, [router.isReady, router.query.pool, pillars, activePillars, loading, router]);

  useEffect(() => {
    let active = true;
    const loadPipelineMembers = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = localStorage.getItem("token");
        const res = await apiFetch("/users/pipeline-candidates", {
          method: "GET",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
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

        if (active) {
          setMembers(list.filter(isOptedInToPipeline));
          setIsPreview(data?.access === "preview");
          setNamesHidden(
            data?.access === "employer" && list.every((m) => !("name" in m))
          );
        }
      } catch (err) {
        console.error("Error loading pipeline candidates:", err);
        if (active) {
          setError(
            "Unable to load pipeline candidates right now. Please try again or switch pools."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadPipelineMembers();
    return () => {
      active = false;
    };
  }, []);

  const pillarMap = useMemo(() => {
    const map: Record<string, PipelinePillar> = {};
    pillars.forEach((p) => {
      map[p.slug] = p;
    });
    return map;
  }, [pillars]);

  const activePillar = useMemo(
    () => activePillars.find((p) => p.slug === selectedPool),
    [activePillars, selectedPool]
  );

  const savedCountsByPillar = useMemo(() => {
    const counts: Record<string, number> = { all: savedEntries.length };
    savedEntries.forEach((entry) => {
      counts[entry.pillar] = (counts[entry.pillar] || 0) + 1;
    });
    return counts;
  }, [savedEntries]);

  const currentPoolSavedCount =
    selectedPool === "all"
      ? savedCountsByPillar.all || 0
      : savedCountsByPillar[selectedPool] || 0;

  const isSelectedPoolFull =
    isSignedIn &&
    !isCompanyPremium &&
    selectedPool !== "all" &&
    currentPoolSavedCount >= FREE_POOL_CANDIDATE_LIMIT;

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((member) => {
      if (selectedPool !== "all" && !matchesPillar(member, activePillar)) {
        return false;
      }
      if (!q) return true;

      const displayName = String(
        member.name || member.full_name || ""
      ).toLowerCase();
      const roles = getTargetRolesList(member).join(" ").toLowerCase();
      const major = [member.major, member.major_other]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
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
        major.includes(q) ||
        skills.includes(q) ||
        location.includes(q) ||
        headline.includes(q)
      );
    });
  }, [members, selectedPool, activePillar, searchQuery]);

  const handlePoolChange = (nextPool: string) => {
    setSelectedPool(nextPool);
    const query: Record<string, string> = {};
    if (nextPool !== "all") query.pool = nextPool;
    if (selectedCompanyId) query.companyId = selectedCompanyId;
    router.replace(
      {
        pathname: router.pathname,
        query: Object.keys(query).length > 0 ? query : undefined,
      },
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

    // Preview cards have no real member id, so there is nobody to save yet
    if (isPreview) {
      router.push("/CreateCompany?role=employer");
      return;
    }

    const targetPillar =
      selectedPool === "all"
        ? inferBestPillarSlug(member, activePillars.length > 0 ? activePillars : pillars)
        : selectedPool;

    const alreadyInTargetPillar = savedEntries.some(
      (entry) =>
        Number(entry.candidate_user_id ?? entry.user_id) === Number(member.id) &&
        entry.pillar === targetPillar
    );

    const targetCount = savedCountsByPillar[targetPillar] || 0;

    if (
      !isCompanyPremium &&
      !alreadyInTargetPillar &&
      targetCount >= FREE_POOL_CANDIDATE_LIMIT
    ) {
      setUpgradeModalPillar(targetPillar);
      return;
    }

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
          companyId: selectedCompanyId ? Number(selectedCompanyId) : undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 404 && data?.code === "NO_COMPANY") {
        router.push("/CreateCompany?role=employer");
        return;
      }

      if (res.status === 403 && data?.code === "POOL_LIMIT_REACHED") {
        setUpgradeModalPillar(targetPillar);
        return;
      }

      if (!res.ok) {
        alert(data?.error || "Could not save candidate to your shortlist.");
        return;
      }

      const resolvedCid = String(data?.company?.id || selectedCompanyId || "");
      if (resolvedCid) {
        try {
          localStorage.setItem("companyId", resolvedCid);
        } catch {}
      }

      const nextQuery: Record<string, string> = {
        pillar: targetPillar,
        added: String(member.id),
      };
      if (resolvedCid) nextQuery.companyId = resolvedCid;

      router.push({ pathname: "/company-pools", query: nextQuery });
    } catch (err) {
      console.error("Failed to save candidate to shortlist:", err);
      alert("Network error saving candidate to your shortlist.");
    } finally {
      setAddingMemberId(null);
    }
  };

  const upgradeModalPillarLabel = upgradeModalPillar
    ? pillarMap[upgradeModalPillar]?.short_label || upgradeModalPillar
    : undefined;

  const savedCandidatesHref = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedPool !== "all") params.set("pillar", selectedPool);
    if (selectedCompanyId) params.set("companyId", selectedCompanyId);
    const qs = params.toString();
    return qs ? `/company-pools?${qs}` : "/company-pools";
  }, [selectedPool, selectedCompanyId]);

  return (
    <>
      <Head>
        <title>Open Talent Pipelines | YPropel for Employers</title>
      </Head>

      <div className="min-h-screen bg-gray-50">
        <header className="bg-white border-b border-gray-200">
          <div className="mx-auto max-w-6xl px-4 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link href="/company-pools" className="flex items-center gap-2.5">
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

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/companies"
                className="text-sm font-medium text-gray-700 hover:text-blue-900"
              >
                All Companies
              </Link>
              {isSignedIn && (
                <Link
                  href={savedCandidatesHref}
                  className="rounded-lg border border-blue-900 bg-white px-4 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-50"
                >
                  Saved Candidates
                  {!isCompanyPremium && selectedPool !== "all"
                    ? ` (${currentPoolSavedCount}/${FREE_POOL_CANDIDATE_LIMIT})`
                    : ""}
                </Link>
              )}
              <Link
                href="/CreateCompany?role=employer"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                {isSignedIn
                  ? "Create Another Company"
                  : "Create Free Company Profile"}
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 space-y-6">
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <h1 className="text-2xl md:text-3xl font-extrabold text-blue-900">
                  {activePillar
                    ? `${activePillar.label} Pipeline`
                    : "All Active Early-Career Pipelines"}
                </h1>
                <p className="mt-1 text-sm text-gray-600">
                  Showing early-career candidates (0–5 yrs) who toggled{" "}
                  <strong className="text-gray-800">
                    “Include Me in Company Pipelines &amp; Share My Resume”
                  </strong>{" "}
                  and selected this track in their target roles.
                </p>

                {companies.length > 1 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="pipeline-company-switcher"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Saving For Company:
                    </label>
                    <select
                      id="pipeline-company-switcher"
                      value={selectedCompanyId}
                      onChange={(e) => handleCompanySwitch(e.target.value)}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-1 text-xs font-semibold text-blue-900"
                    >
                      {companies.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {isSignedIn && (
                <div className="shrink-0">
                  {isCompanyPremium ? (
                    <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-900">
                      {currentPoolSavedCount} saved · Unlimited Plan
                    </span>
                  ) : selectedPool !== "all" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-bold ${
                          isSelectedPoolFull
                            ? "bg-amber-100 text-amber-900 border border-amber-300"
                            : "bg-blue-50 text-blue-900 border border-blue-200"
                        }`}
                      >
                        Free Plan: {currentPoolSavedCount} /{" "}
                        {FREE_POOL_CANDIDATE_LIMIT} candidates per pool
                      </span>
                      <button
                        type="button"
                        disabled={upgradingPlan}
                        onClick={handleUpgradeToUnlimited}
                        className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
                      >
                        {upgradingPlan
                          ? "Redirecting..."
                          : "Upgrade for Unlimited ($249/mo)"}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-200 px-3 py-1.5 text-xs font-bold text-blue-900">
                        Free Plan: Up to {FREE_POOL_CANDIDATE_LIMIT} candidates per pool
                      </span>
                      <button
                        type="button"
                        disabled={upgradingPlan}
                        onClick={handleUpgradeToUnlimited}
                        className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
                      >
                        {upgradingPlan
                          ? "Redirecting..."
                          : "Upgrade for Unlimited ($249/mo)"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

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
              {activePillars.map((p) => {
                const savedInPillar = savedCountsByPillar[p.slug] || 0;
                return (
                  <button
                    key={p.slug}
                    type="button"
                    onClick={() => handlePoolChange(p.slug)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      selectedPool === p.slug
                        ? "bg-blue-900 text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    {p.short_label}
                    {isSignedIn && !isCompanyPremium && savedInPillar > 0
                      ? ` (${savedInPillar}/${FREE_POOL_CANDIDATE_LIMIT})`
                      : ""}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by major, target role, skill (React, Accounting, UX, Physics), or city..."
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

          {!loading && !error && isPreview && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
              Candidate names and resumes are private.{" "}
              {isSignedIn ? (
                <>
                  <Link
                    href="/CreateCompany?role=employer"
                    className="font-semibold underline"
                  >
                    Create a company profile
                  </Link>{" "}
                  to save candidates and see who they are. If you already have one,{" "}
                  <Link
                    href="/main?view=login"
                    className="font-semibold underline"
                  >
                    log in again
                  </Link>
                  .
                </>
              ) : (
                <>
                  Employers can{" "}
                  <Link
                    href="/main?view=login"
                    className="font-semibold underline"
                  >
                    log in
                  </Link>{" "}
                  to save candidates and see who they are.
                </>
              )}
            </div>
          )}

          {!loading && !error && namesHidden && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
              Save a candidate to see their name and resume, up to{" "}
              {FREE_POOL_CANDIDATE_LIMIT} per pool. The Pipeline &amp; Recruiting
              Plan shows every name and resume.
            </div>
          )}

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
                Try switching to another pipeline track, clearing your search
                keyword, or emailing{" "}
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
                  member.name ||
                  member.full_name ||
                  (isPreview || namesHidden
                    ? "Private Candidate"
                    : "YPropel Member");
                const subtitle = member.title || member.headline || "";
                const majorLabel = String(
                  member.major_other || member.major || ""
                ).trim();
                const locationText = getLocationLabel(member);
                const targetRoles = getTargetRolesList(member);
                const skills = normalizeList(member.skills ?? "");
                const resumeLink = getResumeUrl(member);
                const isAdding = addingMemberId === member.id;

                const targetPillarForMember =
                  selectedPool === "all"
                    ? inferBestPillarSlug(
                        member,
                        activePillars.length > 0 ? activePillars : pillars
                      )
                    : selectedPool;

                const isAlreadySaved = savedEntries.some(
                  (entry) =>
                    Number(entry.candidate_user_id ?? entry.user_id) ===
                      Number(member.id) &&
                    entry.pillar === targetPillarForMember
                );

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
                        {majorLabel && <span>📚 {majorLabel}</span>}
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
                          {isPreview
                            ? "Resume visible to employers"
                            : member.has_resume
                            ? namesHidden
                            ? "Save to see name and resume"
                            : "Save candidate to view resume"
                            : "No resume uploaded yet"}
                        </span>
                      )}

                      {isAlreadySaved ? (
                        <Link
                          href={{
                            pathname: "/company-pools",
                            query: {
                              pillar: targetPillarForMember,
                              ...(selectedCompanyId
                                ? { companyId: selectedCompanyId }
                                : {}),
                            },
                          }}
                          className="rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          Saved ✓
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled={isAdding}
                          onClick={() => handleAddToCompanyPool(member)}
                          className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
                        >
                          {isAdding ? "Saving..." : "Save Candidate"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>

        {upgradeModalPillar && (
          <div
            className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4"
            onClick={() => setUpgradeModalPillar(null)}
          >
            <div
              className="bg-white p-6 rounded-2xl shadow-xl w-full max-w-md space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                Free Plan Limit Reached ({FREE_POOL_CANDIDATE_LIMIT} /{" "}
                {FREE_POOL_CANDIDATE_LIMIT} per pool)
              </span>
              <h2 className="text-xl font-bold text-blue-900">
                Upgrade for Unlimited Candidates in Pools
              </h2>
              <p className="text-sm text-gray-600">
                {upgradeModalPillarLabel
                  ? `The Free plan includes up to ${FREE_POOL_CANDIDATE_LIMIT} candidates per pool, and your ${upgradeModalPillarLabel} pool is full. `
                  : `The Free plan includes up to ${FREE_POOL_CANDIDATE_LIMIT} candidates per pool. `}
                Upgrade to the{" "}
                <strong>Pipeline &amp; Recruiting Plan ($249/mo)</strong> to unlock{" "}
                <strong>unlimited candidates per pool</strong>, unlimited active
                posts, and pipeline outreach.
              </p>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUpgradeModalPillar(null)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Maybe Later
                </button>
                <button
                  type="button"
                  disabled={upgradingPlan}
                  onClick={handleUpgradeToUnlimited}
                  className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
                >
                  {upgradingPlan
                    ? "Redirecting..."
                    : "Upgrade for Unlimited ($249/mo)"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}