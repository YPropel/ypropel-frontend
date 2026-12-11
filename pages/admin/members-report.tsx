"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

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

interface MembersReportResponse {
  range: { from: string; to: string; mode: string };
  totalMembers: number;
  newMembersCount: number;
  members: MemberRow[];
  summary: {
    totalMembers: number;
    newMembersInRange: number;
    last7DaysMembers: number;
    last30DaysMembers: number;
  };
  dailySignups: DailySignupRow[];
}

interface VisitorsReportResponse {
  range: { from: string; to: string; mode: string };
  visitorsFromMembers: number;
  visitorsFromGuests: number;
  uniqueMemberVisits: number;
  uniqueGuestVisits: number;
  topGuestUrls: TopGuestUrlRow[];
  summary: {
    totalVisits: number;
    uniqueVisitors: number;
    visitorsFromMembers: number;
    visitorsFromGuests: number;
    uniqueMemberVisits: number;
    uniqueGuestVisits: number;
  };
  topPages: TopPageRow[];
  dailyVisits: DailyVisitRow[];
  recentVisits: RecentVisitRow[];
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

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
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
  const [memberScope, setMemberScope] = useState<"all" | "range">("all");
  const [activeTab, setActiveTab] = useState<
    "daily" | "guestUrls" | "allPages" | "members" | "recentVisits"
  >("daily");

  const [membersData, setMembersData] = useState<MembersReportResponse | null>(null);
  const [visitorsData, setVisitorsData] = useState<VisitorsReportResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const tzOffset = useMemo(() => new Date().getTimezoneOffset(), []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);

    const safeFrom = from <= to ? from : to;
    const safeTo = from <= to ? to : from;

    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const headers: HeadersInit = token
      ? { Authorization: `Bearer ${token}` }
      : {};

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
    });

    try {
      const [mRes, vRes] = await Promise.all([
        fetch(`${API_BASE}/reports/members?${memberParams.toString()}`, {
          headers,
          credentials: "include",
          cache: "no-store",
        }),
        fetch(`${API_BASE}/reports/visitors?${visitorParams.toString()}`, {
          headers,
          credentials: "include",
          cache: "no-store",
        }),
      ]);

      if (!mRes.ok || !vRes.ok) {
        throw new Error(
          `Failed to load report (members: ${mRes.status}, visitors: ${vRes.status})`
        );
      }

      const [mJson, vJson]: [MembersReportResponse, VisitorsReportResponse] =
        await Promise.all([mRes.json(), vRes.json()]);

      setMembersData(mJson);
      setVisitorsData(vJson);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error loading reports");
    } finally {
      setLoading(false);
    }
  }, [from, to, search, memberScope, tzOffset]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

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
      }
    >();

    for (const v of visitorsData?.dailyVisits ?? []) {
      map.set(v.day, {
        day: v.day,
        totalVisits: v.total_visits,
        guestVisits: v.guest_visits,
        uniqueGuests: v.unique_guests,
        memberVisits: v.member_visits,
        uniqueMembers: v.unique_members,
        signups: 0,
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
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.day.localeCompare(b.day));
  }, [visitorsData, membersData]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 text-slate-900">
      {/* Top Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Members &amp; Visitors Report
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Selected window:{" "}
            <span className="font-semibold text-slate-900">
              {from} → {to}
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
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            View Visits Graph
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col text-xs font-medium text-slate-700">
          From
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="flex flex-col text-xs font-medium text-slate-700">
          To
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="flex flex-col text-xs font-medium text-slate-700">
          Search Members
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name or email..."
            className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>

        <div className="flex items-end">
          <button
            type="button"
            onClick={loadReports}
            disabled={loading}
            className="w-full rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            New Members (Range)
          </div>
          <div className="mt-2 text-3xl font-bold">
            {membersData?.newMembersCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            All-time total:{" "}
            <span className="font-semibold text-slate-700">
              {membersData?.totalMembers ?? 0}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Guest Visits (Range)
          </div>
          <div className="mt-2 text-3xl font-bold">
            {visitorsData?.visitorsFromGuests ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Unique guest IPs:{" "}
            <span className="font-semibold text-slate-700">
              {visitorsData?.uniqueGuestVisits ?? 0}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Member Visits (Range)
          </div>
          <div className="mt-2 text-3xl font-bold">
            {visitorsData?.visitorsFromMembers ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Unique members:{" "}
            <span className="font-semibold text-slate-700">
              {visitorsData?.uniqueMemberVisits ?? 0}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Rolling Sign-Ups
          </div>
          <div className="mt-2 text-2xl font-bold">
            +{membersData?.summary?.last7DaysMembers ?? 0}{" "}
            <span className="text-sm font-normal text-slate-500">7d</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            30d:{" "}
            <span className="font-semibold text-slate-700">
              +{membersData?.summary?.last30DaysMembers ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            ["daily", "Daily Activity"],
            ["guestUrls", "Top Guest URLs"],
            ["allPages", "All Pages Breakdown"],
            ["members", `Members (${membersData?.members?.length ?? 0})`],
            ["recentVisits", "Recent Visits"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === key
                ? "bg-slate-900 text-white"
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
                  <th className="py-2.5 pl-4">New Sign-Ups</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {combinedDailyRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No activity recorded for this range.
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
                      <td className="py-2.5 pl-4 font-semibold text-teal-700">
                        {row.signups}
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
              <h2 className="text-lg font-semibold">Top Guest URLs</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Unauthenticated traffic ranked by unique guest IPs
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `top-guest-urls-${from}-to-${to}.csv`,
                  ["Page URL", "Unique Guest IPs", "Total Guest Visits"],
                  (visitorsData?.topGuestUrls ?? []).map((r) => [
                    r.page_url,
                    r.unique_guest_visits,
                    r.total_visits,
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
                  <th className="py-2.5 pr-4">Page URL</th>
                  <th className="py-2.5 px-4">Unique Guest IPs</th>
                  <th className="py-2.5 pl-4">Total Guest Visits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(visitorsData?.topGuestUrls ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-500">
                      No guest URL visits found for this range.
                    </td>
                  </tr>
                ) : (
                  (visitorsData?.topGuestUrls ?? []).map((row, idx) => (
                    <tr
                      key={`${row.page_url || "/"}__${idx}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-800">
                        {row.page_url || "/"}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">
                        {row.unique_guest_visits}
                      </td>
                      <td className="py-2.5 pl-4">{row.total_visits}</td>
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
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-800">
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
                {memberScope === "all"
                  ? "All Members (Newest First)"
                  : `Members Joined (${from} → ${to})`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Showing {membersData?.members?.length ?? 0} member(s)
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
                    ["ID", "Name", "Email", "Joined"],
                    (membersData?.members ?? []).map((m) => [
                      m.id,
                      m.name || "",
                      m.email,
                      m.created_at || "",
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
                  <th className="py-2.5 pl-4">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(membersData?.members ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-500">
                      No matching members found.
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
                      <td className="py-2.5 px-4 text-slate-700">{m.email}</td>
                      <td className="py-2.5 pl-4 text-xs text-slate-600">
                        {formatDateTime(m.created_at)}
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
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-800">
                        {v.page_url || "/"}
                      </td>
                      <td className="py-2.5 px-4">
                        {v.visitor_type === "member" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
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