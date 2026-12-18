// "More hourly jobs" section on /jobs?type=hourly. Jobs come live from Careerjet each time a visitor
// searches (Careerjet's rules: never stored). Links go through Careerjet so clicks count for YPropel.
import React, { useEffect, useState } from "react";
import { apiFetch } from "../apiClient";

type CjJob = { title: string; company: string; location: string; salary: string; date: string; description: string; url: string };

export function CareerjetHourlyJobs({ state, city }: { state?: string; city?: string }) {
  const [keywords, setKeywords] = useState("");
  const [where, setWhere] = useState([city, state].filter(Boolean).join(", "));
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [jobs, setJobs] = useState<CjJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function search(p = 1) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ keywords, location: where, page: String(p) });
      const res = await apiFetch(`/careerjet/hourly?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setJobs(data.jobs);
      setPage(data.page);
      setPages(data.pages);
    } catch (err: any) {
      setError(err.message);
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }

  // Follow the page's state and city filters
  useEffect(() => {
    setWhere([city, state].filter(Boolean).join(", "));
  }, [state, city]);
  useEffect(() => {
    search(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where]);

  return (
    <section className="mt-10 bg-white rounded shadow p-6">
      <h2 className="text-xl font-bold text-blue-900 mb-1">More hourly jobs at well-known employers</h2>
      <p className="text-gray-600 mb-4 text-sm">Fresh openings from stores, restaurants and warehouses near you.</p>
      <form className="flex flex-wrap gap-2 mb-4" onSubmit={(e) => { e.preventDefault(); search(1); }}>
        <input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Job (e.g. cashier, barista)"
          className="border rounded px-3 py-2 flex-1 min-w-[180px]" />
        <input value={where} onChange={(e) => setWhere(e.target.value)} placeholder="City or state"
          className="border rounded px-3 py-2 flex-1 min-w-[160px]" />
        <button type="submit" className="px-4 py-2 rounded bg-blue-900 text-white">Search</button>
      </form>

      {loading && <p className="text-gray-600">Loading...</p>}
      {error && <p className="text-red-700">{error}</p>}
      {!loading && !error && jobs.length === 0 && (
        <p className="text-gray-600">No hourly jobs at well-known employers on this page. Try another city or the next page.</p>
      )}

      <ul className="space-y-3">
        {jobs.map((j, i) => (
          <li key={i} className="border rounded p-4">
            <a href={j.url} target="_blank" rel="nofollow noopener noreferrer" className="font-semibold text-blue-900 hover:underline">
              {j.title}
            </a>
            <p className="text-sm text-gray-700">
              {j.company}{j.location ? ` · ${j.location}` : ""}{j.salary ? ` · ${j.salary}` : ""}
            </p>
            {j.description && <p className="text-sm text-gray-600 mt-1">{j.description}</p>}
            <a href={j.url} target="_blank" rel="nofollow noopener noreferrer"
              className="inline-block mt-2 text-sm px-3 py-1 rounded border border-blue-900 text-blue-900">
              View and apply
            </a>
          </li>
        ))}
      </ul>

      {pages > 1 && (
        <div className="flex gap-3 mt-4">
          <button disabled={loading || page <= 1} onClick={() => search(page - 1)} className="px-3 py-1 border rounded disabled:opacity-50">Previous</button>
          <span className="py-1 text-sm">Page {page} of {pages}</span>
          <button disabled={loading || page >= pages} onClick={() => search(page + 1)} className="px-3 py-1 border rounded disabled:opacity-50">Next</button>
        </div>
      )}
      <p className="text-xs text-gray-500 mt-4">
        Jobs by <a href="https://www.careerjet.com" target="_blank" rel="noopener noreferrer" className="underline">Careerjet</a>
      </p>
    </section>
  );
}
