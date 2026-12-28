import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";

interface MemberRow {
  id: number | string;
  name?: string | null;
  email: string;
  created_at?: string | null;
}

interface DailySignupRow {
  day: string;
  signups: number;
}

interface TopGuestUrlRow {
  page_url: string;
  total_visits: number;
  unique_guest_visits: number;
}

interface TopPageRow {
  page_url: string;
  total_hits: number;
  guest_hits: number;
  member_hits: number;
  unique_guests: number;
  unique_members: number;
}

interface DailyVisitRow {
  day: string;
  total_visits: number;
  member_visits: number;
  guest_visits: number;
  unique_members: number;
  unique_guests: number;
}

interface RecentVisitRow {
  id: number | string;
  visit_date: string;
  page_url: string;
  user_id?: number | string | null;
  member_name?: string | null;
  member_email?: string | null;
  visitor_type: "member" | "guest";
}

interface ActivityCounts {
  clicks: number;
  click_members: number;
  free_tries: number;
  credit_purchases: number;
  subscriptions: number;
}

interface MemberActivityRow {
  user_id: number | string;
  clicks: number;
  last_click_at?: string | null;
  free_try_at?: string | null;
  credit_purchases: number;
  plan_type?: "student" | "company" | null;
  amount_cents?: number | null;
  subscription_status?: string | null;
  cancelling?: boolean | null;
  started_at?: string | null;
  ended_at?: string | null;
}

interface MembersReportResponse {
  range?: { from: string; to: string; mode: string };
  totalMembers: number;
  newMembersCount: number;
  members: MemberRow[];
  summary?: {
    totalMembers: number;
    newMembersInRange: number;
    last7DaysMembers: number;
    last30DaysMembers: number;
  };
  dailySignups?: DailySignupRow[];
  activity?: {
    totals: ActivityCounts & { active_subscriptions: number };
    daily: (ActivityCounts & { day: string })[];
    perMember: MemberActivityRow[];
  } | null;
}

interface VisitorsReportResponse {
  range?: { from: string; to: string; mode: string };
  botsExcluded?: boolean;
  visitorsFromMembers: number;
  visitorsFromGuests: number;
  uniqueMemberVisits: number;
  uniqueGuestVisits: number;
  topGuestUrls: TopGuestUrlRow[];
  summary?: {
    totalVisits: number;
    uniqueVisitors: number;
    visitorsFromMembers: number;
    visitorsFromGuests: number;
    uniqueMemberVisits: number;
    uniqueGuestVisits: number;
  };
  topPages?: TopPageRow[];
  dailyVisits?: DailyVisitRow[];
  recentVisits?: RecentVisitRow[];
}

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";

function toLocalDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftDaysLocal(daysBack: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysBack);
  return toLocalDateStr(d);
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// "Free try used · Dec 28", "Clicked 2x, didn't finish" or a dash
function resumeText(a?: MemberActivityRow): string {
  if (!a) return "—";
  const parts: string[] = [];
  if (a.free_try_at) parts.push(`Free try used ${formatDateTime(a.free_try_at)}`);
  else if (a.clicks > 0)
    parts.push(`Clicked ${a.clicks}x, no free try yet (last ${formatDateTime(a.last_click_at)})`);
  if (a.credit_purchases > 0) parts.push(`Bought credits ${a.credit_purchases}x`);
  return parts.join(" · ") || "—";
}

function subscriptionText(a?: MemberActivityRow): string {
  if (!a?.started_at) return "—";
  const plan = a.plan_type === "company" ? "Employer plan" : "Premium";
  const price = a.amount_cents ? ` $${(a.amount_cents / 100).toFixed(2).replace(/\.00$/, "")}/mo` : "";
  const active = a.subscription_status === "active" || a.subscription_status === "trialing";
  const state = a.ended_at
    ? `ended ${formatDateTime(a.ended_at)}`
    : a.cancelling
    ? "cancelling"
    : active
    ? "active"
    : String(a.subscription_status || "").replace(/_/g, " ");
  return `${plan}${price}, ${state} · since ${formatDateTime(a.started_at)}`;
}

function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
) {
  const escapeCell = (val: string | number | null | undefined) =>
    `"${String(val ?? "").replace(/"/g, '""')}"`;
  const csv = [
    headers.map(escapeCell).join(","),
    ...rows.map((r) => r.map(escapeCell).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function MembersReport() {
  const router = useRouter();

  const [from, setFrom] = useState<string>(() => toLocalDateStr());
  const [to, setTo] = useState<string>(() => toLocalDateStr());
  const [search, setSearch] = useState<string>("");
  const [excludeBots, setExcludeBots] = useState<boolean>(true);
  const [memberScope, setMemberScope] = useState<"all" | "range">("all");
  const [activeTab, setActiveTab] = useState<
    "daily" | "guestUrls" | "allPages" | "members" | "recentVisits"
  >("daily");

  const [membersData, setMembersData] = useState<MembersReportResponse | null>(null);
  const [visitorsData, setVisitorsData] = useState<VisitorsReportResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string | null>(null);

  const tzOffset = useMemo(() => new Date().getTimezoneOffset(), []);

  function getAuthHeaders() {
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return {
      "Content-Type": "application/json",
      Authorization: token ? `Bearer ${token}` : "",
    };
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErr(null);

    const safeFrom = from <= to ? from : to;
    const safeTo = from <= to ? to : from;

    const memberParams = new URLSearchParams({
      from: safeFrom,
      to: safeTo,
      tzOffset: String(tzOffset),
      scope: memberScope,
    });
    if (search.trim()) memberParams.set("search", search.trim());

    const visitorParams = new URLSearchParams({
      from: safeFrom,
      to: safeTo,
      tzOffset: String(tzOffset),
      topLimit: "100",
      includeBots: String(!excludeBots),
    });

    try {
      const [mRes, vRes] = await Promise.all([
        fetch(`${apiBase}/reports/members?${memberParams.toString()}`, {
          headers: getAuthHeaders(),
        }),
        fetch(`${apiBase}/reports/visitors?${visitorParams.toString()}`, {
          headers: getAuthHeaders(),
        }),
      ]);

      if (
        mRes.status === 401 ||
        mRes.status === 403 ||
        vRes.status === 401 ||
        vRes.status === 403
      ) {
        setErr("Unauthorized. Please log in as an admin.");
        return;
      }
      if (!mRes.ok) throw new Error(`Failed to fetch members report (${mRes.status})`);
      if (!vRes.ok) throw new Error(`Failed to fetch visitors report (${vRes.status})`);

      const [mJson, vJson]: [MembersReportResponse, VisitorsReportResponse] =
        await Promise.all([mRes.json(), vRes.json()]);

      setMembersData(mJson);
      setVisitorsData(vJson);
    } catch (e: any) {
      setErr(e?.message || "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [from, to, search, excludeBots, memberScope, tzOffset]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const applyPreset = (daysBack: number) => {
    setFrom(shiftDaysLocal(daysBack));
    setTo(toLocalDateStr());
  };

  const combinedDailyRows = useMemo(() => {
    const map = new Map<
      string,
      {
        day: string;
        totalVisits: number;
        guestVisits: number;
        uniqueGuests: number;
        memberVisits: number;
        uniqueMembers: number;
        signups: number;
        clicks: number;
        freeTries: number;
        subscriptions: number;
      }
    >();
    const noActivity = { clicks: 0, freeTries: 0, subscriptions: 0 };

    for (const v of visitorsData?.dailyVisits ?? []) {
      map.set(v.day, {
        day: v.day,
        totalVisits: v.total_visits,
        guestVisits: v.guest_visits,
        uniqueGuests: v.unique_guests,
        memberVisits: v.member_visits,
        uniqueMembers: v.unique_members,
        signups: 0,
        ...noActivity,
      });
    }

    for (const s of membersData?.dailySignups ?? []) {
      const existing = map.get(s.day);
      if (existing) {
        existing.signups = s.signups;
      } else {
        map.set(s.day, {
          day: s.day,
          totalVisits: 0,
          guestVisits: 0,
          uniqueGuests: 0,
          memberVisits: 0,
          uniqueMembers: 0,
          signups: s.signups,
          ...noActivity,
        });
      }
    }

    for (const a of membersData?.activity?.daily ?? []) {
      const row = map.get(a.day) ?? {
        day: a.day,
        totalVisits: 0,
        guestVisits: 0,
        uniqueGuests: 0,
        memberVisits: 0,
        uniqueMembers: 0,
        signups: 0,
        ...noActivity,
      };
      row.clicks = a.clicks;
      row.freeTries = a.free_tries;
      row.subscriptions = a.subscriptions;
      map.set(a.day, row);
    }

    return Array.from(map.values()).sort((a, b) => a.day.localeCompare(b.day));
  }, [visitorsData, membersData]);

  const activityTotals = membersData?.activity?.totals;
  const activityByMember = useMemo(
    () =>
      new Map(
        (membersData?.activity?.perMember ?? []).map((a) => [String(a.user_id), a] as const)
      ),
    [membersData]
  );

  const todayMax = toLocalDateStr();

  const totalVisits =
    visitorsData?.summary?.totalVisits ??
    (visitorsData
      ? (visitorsData.visitorsFromMembers ?? 0) +
        (visitorsData.visitorsFromGuests ?? 0)
      : null);

  const totalUniqueVisitors =
    visitorsData?.summary?.uniqueVisitors ??
    (visitorsData
      ? (visitorsData.uniqueMemberVisits ?? 0) +
        (visitorsData.uniqueGuestVisits ?? 0)
      : null);

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6 text-slate-900">
      {/* Header & Quick Presets */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Members &amp; Visitors Report
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Showing data for <b>{from}</b> → <b>{to}</b>{" "}
            <span className="text-xs text-slate-400">
              (admin activity excluded{excludeBots ? " · bots excluded" : " · bots included"})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyPreset(0)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => applyPreset(6)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
          >
            Last 7 Days
          </button>
          <button
            type="button"
            onClick={() => applyPreset(29)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
          >
            Last 30 Days
          </button>
          <button
            type="button"
            onClick={() => router.push("/admin/VisitsReportGraph")}
            className="px-4 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition"
          >
            View Visits Report Graph
          </button>
        </div>
      </div>

      {/* Filters & Bots Excluded Toggle */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="grid sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              From
            </label>
            <input
              type="date"
              value={from}
              max={todayMax}
              onChange={(e) => setFrom(e.target.value)}
              className="border border-slate-300 p-2 rounded-lg w-full text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              To
            </label>
            <input
              type="date"
              value={to}
              max={todayMax}
              onChange={(e) => setTo(e.target.value)}
              className="border border-slate-300 p-2 rounded-lg w-full text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Filter Members
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or email..."
              className="border border-slate-300 p-2 rounded-lg w-full text-sm"
            />
          </div>
          <div>
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="w-full bg-blue-600 text-white rounded-lg px-4 py-2 text-sm font-semibold hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? "Loading…" : "Apply"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={excludeBots}
              onChange={(e) => setExcludeBots(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Bots Excluded (filter known crawlers, scrapers &amp; /api/* paths)</span>
          </label>

          <span className="text-[11px] text-slate-500">
            Status:{" "}
            <b className={excludeBots ? "text-emerald-700" : "text-amber-700"}>
              {excludeBots ? "Clean human traffic only" : "Showing all raw traffic (including bots)"}
            </b>
          </span>
        </div>

        {err && <p className="text-sm text-red-600">{err}</p>}
      </div>

      {/* Selected Period Totals (Pillars with small-font Unique breakdown) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-xl font-semibold">Selected Period Totals</h2>
          <span className="text-xs text-slate-500">
            All-Time Members:{" "}
            <b className="text-slate-800">{membersData?.totalMembers ?? "N/A"}</b>
            {membersData?.summary && (
              <>
                {" "}
                · Last 7d: <b>+{membersData.summary.last7DaysMembers}</b> · Last
                30d: <b>+{membersData.summary.last30DaysMembers}</b>
              </>
            )}
          </span>
        </div>

        <div className="grid sm:grid-cols-4 gap-3">
          <Stat
            label="Total Visits"
            value={totalVisits ?? "N/A"}
            subtext={`Unique visits: ${totalUniqueVisitors ?? 0} (${
              visitorsData?.uniqueGuestVisits ?? 0
            } guests · ${visitorsData?.uniqueMemberVisits ?? 0} members)`}
          />
          <Stat
            label="Visits — Guests"
            value={visitorsData?.visitorsFromGuests ?? "N/A"}
            subtext={`Unique guest IPs: ${visitorsData?.uniqueGuestVisits ?? 0}`}
          />
          <Stat
            label="Visits — Members"
            value={visitorsData?.visitorsFromMembers ?? "N/A"}
            subtext={`Unique members: ${visitorsData?.uniqueMemberVisits ?? 0}`}
          />
          <Stat
            label="New Members Signed Up"
            value={membersData?.newMembersCount ?? "N/A"}
            subtext={`All-time members: ${membersData?.totalMembers ?? 0}`}
          />
        </div>

        <div className="mt-3 grid sm:grid-cols-4 gap-3">
          <Stat
            label="Tailor My Resume Clicks"
            value={activityTotals?.clicks ?? "N/A"}
            subtext={`By ${activityTotals?.click_members ?? 0} signed-in members`}
          />
          <Stat
            label="Free Tries Used"
            value={activityTotals?.free_tries ?? "N/A"}
            subtext="Uploaded a resume and got the result"
          />
          <Stat
            label="New Subscriptions"
            value={activityTotals?.subscriptions ?? "N/A"}
            subtext={`Active now: ${activityTotals?.active_subscriptions ?? 0}`}
          />
          <Stat
            label="Resume Credit Packs Bought"
            value={activityTotals?.credit_purchases ?? "N/A"}
            subtext="One-time purchases"
          />
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Clicks are counted from the day click tracking was added. Free tries,
          credits and subscriptions include earlier ones.
        </p>
      </div>

      {/* Detailed Report Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            ["daily", "Daily Activity"],
            ["guestUrls", "Top Guest URLs"],
            ["allPages", "All Pages Breakdown"],
            [
              "members",
              `Members (${membersData?.members?.length ?? 0} / ${
                membersData?.totalMembers ?? 0
              })`,
            ],
            ["recentVisits", "Recent Visits"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === key
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Daily Breakdown */}
      {activeTab === "daily" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">
            Daily Visits &amp; Sign-Ups ({from} → {to})
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 px-4">Total Visits</th>
                  <th className="py-2.5 px-4">Guest Visits (Unique IPs)</th>
                  <th className="py-2.5 px-4">Member Visits (Unique)</th>
                  <th className="py-2.5 px-4">New Sign-Ups</th>
                  <th className="py-2.5 px-4">Resume Clicks</th>
                  <th className="py-2.5 px-4">Free Tries Used</th>
                  <th className="py-2.5 pl-4">New Subscriptions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {combinedDailyRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-500">
                      No activity recorded in this range.
                    </td>
                  </tr>
                ) : (
                  combinedDailyRows.map((row) => (
                    <tr key={row.day} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4 font-medium">{row.day}</td>
                      <td className="py-2.5 px-4 font-semibold">
                        {row.totalVisits}
                      </td>
                      <td className="py-2.5 px-4">
                        {row.guestVisits}{" "}
                        <span className="text-xs text-slate-500">
                          ({row.uniqueGuests} unique)
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        {row.memberVisits}{" "}
                        <span className="text-xs text-slate-500">
                          ({row.uniqueMembers} unique)
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-blue-700">
                        {row.signups}
                      </td>
                      <td className="py-2.5 px-4">{row.clicks}</td>
                      <td className="py-2.5 px-4">{row.freeTries}</td>
                      <td className="py-2.5 pl-4 font-semibold text-emerald-700">
                        {row.subscriptions}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Top Guest URLs */}
      {activeTab === "guestUrls" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">
                Top Guest URLs (Guests Only)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Ranked by unique guest IPs in {from} → {to}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `top-guest-urls-${from}-to-${to}.csv`,
                  ["URL Path", "Total Visits", "Unique Guest Visits"],
                  (visitorsData?.topGuestUrls ?? []).map((r) => [
                    r.page_url,
                    r.total_visits,
                    r.unique_guest_visits,
                  ])
                )
              }
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
            >
              Export CSV
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">URL Path</th>
                  <th className="py-2.5 px-4">Total Visits</th>
                  <th className="py-2.5 pl-4">Unique Guest Visits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(visitorsData?.topGuestUrls ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-500">
                      No data in this range.
                    </td>
                  </tr>
                ) : (
                  (visitorsData?.topGuestUrls ?? []).map((row, idx) => (
                    <tr
                      key={`${row.page_url || "/"}__${idx}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="py-2.5 pr-4 font-mono text-xs">
                        {row.page_url || "/"}
                      </td>
                      <td className="py-2.5 px-4">{row.total_visits}</td>
                      <td className="py-2.5 pl-4 font-semibold">
                        {row.unique_guest_visits}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: All Pages Breakdown */}
      {activeTab === "allPages" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">
            All Pages Breakdown (Guests + Members)
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Page URL</th>
                  <th className="py-2.5 px-4">Total Hits</th>
                  <th className="py-2.5 px-4">Guest Hits (Unique IPs)</th>
                  <th className="py-2.5 pl-4">Member Hits (Unique)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(visitorsData?.topPages ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No page visits found for this range.
                    </td>
                  </tr>
                ) : (
                  (visitorsData?.topPages ?? []).map((row, idx) => (
                    <tr
                      key={`${row.page_url || "/"}__${idx}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="py-2.5 pr-4 font-mono text-xs">
                        {row.page_url || "/"}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">
                        {row.total_hits}
                      </td>
                      <td className="py-2.5 px-4">
                        {row.guest_hits}{" "}
                        <span className="text-xs text-slate-500">
                          ({row.unique_guests} IPs)
                        </span>
                      </td>
                      <td className="py-2.5 pl-4">
                        {row.member_hits}{" "}
                        <span className="text-xs text-slate-500">
                          ({row.unique_members} members)
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Members List */}
      {activeTab === "members" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Total Members: {membersData?.totalMembers ?? "N/A"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {memberScope === "all"
                  ? "Showing all non-admin members (newest first)"
                  : `Showing members who joined ${from} → ${to}`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={memberScope}
                onChange={(e) =>
                  setMemberScope(e.target.value as "all" | "range")
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
              >
                <option value="all">All-Time Members</option>
                <option value="range">Joined in Selected Range</option>
              </select>

              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    `members-${memberScope}-${from}-to-${to}.csv`,
                    ["ID", "Name", "Email", "Joined", "Tailor My Resume", "Subscription"],
                    (membersData?.members ?? []).map((m) => [
                      m.id,
                      m.name || "",
                      m.email,
                      m.created_at || "",
                      resumeText(activityByMember.get(String(m.id))),
                      subscriptionText(activityByMember.get(String(m.id))),
                    ])
                  )
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
              >
                Export CSV
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Name</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Joined</th>
                  <th className="py-2.5 px-4">Tailor My Resume</th>
                  <th className="py-2.5 pl-4">Subscription</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(membersData?.members ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No members found.
                    </td>
                  </tr>
                ) : (
                  (membersData?.members ?? []).map((m, idx) => (
                    <tr
                      key={`${m.id ?? m.email}__${idx}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="py-2.5 pr-4 font-medium">
                        {m.name || "—"}
                      </td>
                      <td className="py-2.5 px-4">{m.email}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">
                        {formatDateTime(m.created_at)}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        {resumeText(activityByMember.get(String(m.id)))}
                      </td>
                      <td className="py-2.5 pl-4 text-xs">
                        {subscriptionText(activityByMember.get(String(m.id)))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 5: Recent Visits */}
      {activeTab === "recentVisits" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">
            Recent Visits ({from} → {to})
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Page URL</th>
                  <th className="py-2.5 px-4">Visitor</th>
                  <th className="py-2.5 pl-4">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(visitorsData?.recentVisits ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-500">
                      No recent visits in this range.
                    </td>
                  </tr>
                ) : (
                  (visitorsData?.recentVisits ?? []).map((v, idx) => (
                    <tr
                      key={`${v.id ?? v.visit_date}__${idx}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="py-2.5 pr-4 font-mono text-xs">
                        {v.page_url || "/"}
                      </td>
                      <td className="py-2.5 px-4">
                        {v.visitor_type === "member" ? (
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                            Member:{" "}
                            {v.member_name ||
                              v.member_email ||
                              `#${v.user_id}`}
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                            Guest
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pl-4 text-xs text-slate-600">
                        {v.visit_date}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  subtext,
}: {
  label: string;
  value: number | string;
  subtext?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3.5 text-center">
      <div className="text-xs uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className="mt-1 text-2xl font-bold text-blue-900">{value}</div>
      {subtext && (
        <div className="mt-1 text-[11px] leading-tight text-slate-500">
          {subtext}
        </div>
      )}
    </div>
  );
}