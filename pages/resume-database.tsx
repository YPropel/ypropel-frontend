import React, { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Avatar from "../components/Avatar";
import ChatWindow from "../components/ChatWindow";
import { apiFetch } from "../apiClient";

// Resume Database: premium company accounts can search members who chose
// "Let employers see my resume". Everyone else sees an upgrade screen.

type Candidate = {
  id: number;
  name: string;
  email?: string;
  title?: string;
  university?: string;
  graduation_year?: number | null;
  major?: string;
  major_other?: string | null;
  experience_level?: string;
  skills?: string;
  country?: string;
  state?: string;
  city?: string;
  photo_url?: string;
  target_roles?: string[] | null;
  target_role_other?: string | null;
  open_to_opportunities?: boolean;
  resume_url: string;
  resume_uploaded_at?: string | null;
};

const BEFORE_2015_VALUE = 2014;

function gradLabel(year?: number | null) {
  if (!year) return "";
  return Number(year) === BEFORE_2015_VALUE ? "Before 2015" : String(year);
}

function rolesOf(c: Candidate): string[] {
  const roles = Array.isArray(c.target_roles) ? c.target_roles.filter((r) => r && r.trim()) : [];
  if (c.target_role_other && c.target_role_other.trim()) roles.push(c.target_role_other.trim());
  return Array.from(new Set(roles));
}

const majorOf = (c: Candidate) => (c.major_other || c.major || "").trim();
const uniq = (vals: (string | undefined | null)[]) =>
  Array.from(new Set(vals.filter((v): v is string => !!v && v.trim() !== ""))).sort((a, b) =>
    a.localeCompare(b)
  );

export default function ResumeDatabasePage() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [lockedTotal, setLockedTotal] = useState<number | null>(null);
  const [chatWith, setChatWith] = useState<Candidate | null>(null);

  const [search, setSearch] = useState("");
  const [major, setMajor] = useState("");
  const [experience, setExperience] = useState("");
  const [university, setUniversity] = useState("");
  const [role, setRole] = useState("");
  const [gradYear, setGradYear] = useState("");
  const [location, setLocation] = useState("");
  const [openOnly, setOpenOnly] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setError("Please sign in with your company account to view the Resume Database.");
      setLoading(false);
      return;
    }
    apiFetch("/employer/resume-database", { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.status === 403) {
          setLocked(true);
          setLockedTotal(typeof data.total === "number" ? data.total : null);
          return;
        }
        if (!res.ok) throw new Error(data.error || "Failed to load resumes");
        setCandidates(data.candidates || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const options = useMemo(
    () => ({
      majors: uniq(candidates.map(majorOf)),
      experience: uniq(candidates.map((c) => c.experience_level)),
      universities: uniq(candidates.map((c) => c.university)),
      roles: uniq(candidates.flatMap(rolesOf)),
      years: Array.from(new Set(candidates.map((c) => gradLabel(c.graduation_year)).filter(Boolean))).sort(),
      locations: uniq(candidates.flatMap((c) => [c.country, c.state])),
    }),
    [candidates]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter((c) => {
      if (major && majorOf(c) !== major) return false;
      if (experience && c.experience_level !== experience) return false;
      if (university && c.university !== university) return false;
      if (role && !rolesOf(c).includes(role)) return false;
      if (gradYear && gradLabel(c.graduation_year) !== gradYear) return false;
      if (location && c.country !== location && c.state !== location) return false;
      if (openOnly && !c.open_to_opportunities) return false;
      if (q) {
        const hay = [c.name, c.title, c.skills, majorOf(c), c.university, c.city, ...rolesOf(c)]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [candidates, search, major, experience, university, role, gradYear, location, openOnly]);

  const clearFilters = () => {
    setSearch("");
    setMajor("");
    setExperience("");
    setUniversity("");
    setRole("");
    setGradYear("");
    setLocation("");
    setOpenOnly(false);
  };

  const select = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    items: string[]
  ) => (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="border rounded px-3 py-2 text-sm bg-white"
    >
      <option value="">{label}</option>
      {items.map((i) => (
        <option key={i} value={i}>
          {i}
        </option>
      ))}
    </select>
  );

  if (loading) return <p className="p-6">Loading resumes...</p>;
  if (error) return <p className="p-6 text-red-600">{error}</p>;

  if (locked) {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <Head>
          <title>Resume Database | YPropel</title>
        </Head>
        <div className="bg-white rounded-2xl shadow-xl p-8 text-center">
          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-700 bg-amber-50 px-3 py-1 rounded-full mb-3">
            Premium for companies
          </span>
          <h1 className="text-3xl font-bold text-blue-900">Resume Database</h1>
          <p className="text-gray-600 mt-3">
            Search and filter resumes from students and early-career talent (0–5 years) by major,
            target role, university, graduation year, experience and location.
          </p>
          {lockedTotal !== null && lockedTotal > 0 && (
            <p className="mt-4 text-lg font-semibold text-gray-900">
              {lockedTotal} resume{lockedTotal === 1 ? "" : "s"} available now
            </p>
          )}
          <a
            href="/subscription"
            className="inline-block mt-6 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl shadow-md"
          >
            Upgrade to the Company Premium Plan
          </a>
          <p className="text-xs text-gray-400 mt-3">
            Already subscribed? Sign in with your company account.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6">
      <Head>
        <title>Resume Database | YPropel</title>
      </Head>
      <h1 className="text-3xl font-bold text-blue-900">Resume Database</h1>
      <p className="text-gray-600 mt-1">
        Members who chose to share their resume with employers. Showing {filtered.length} of{" "}
        {candidates.length}.
      </p>

      <div className="mt-5 p-4 border rounded-lg bg-gray-50 space-y-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, skills, title, major, role..."
          className="w-full border rounded px-3 py-2"
        />
        <div className="flex flex-wrap gap-2">
          {select("All target roles", role, setRole, options.roles)}
          {select("All majors", major, setMajor, options.majors)}
          {select("All experience levels", experience, setExperience, options.experience)}
          {select("All universities", university, setUniversity, options.universities)}
          {select("Any graduation year", gradYear, setGradYear, options.years)}
          {select("Any location", location, setLocation, options.locations)}
          <label className="flex items-center gap-2 text-sm px-2">
            <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
            Open to opportunities
          </label>
          <button type="button" onClick={clearFilters} className="text-sm text-blue-600 hover:underline px-2">
            Clear filters
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.length === 0 && <p className="text-gray-600">No resumes match these filters.</p>}
        {filtered.map((c) => {
          const roles = rolesOf(c);
          const place = [c.city, c.state, c.country].filter(Boolean).join(", ");
          const grad = gradLabel(c.graduation_year);
          return (
            <div key={c.id} className="border rounded-lg p-4 bg-white shadow-sm flex gap-4">
              <Avatar name={c.name} photoUrl={c.photo_url} size={56} />
              <div className="flex-grow min-w-0">
                <h2 className="text-xl font-bold text-[#001f3f]">{c.name}</h2>
                {c.title && <p className="text-sm font-semibold text-[#001f3f]">{c.title}</p>}
                <p className="text-sm text-gray-600">
                  {[c.experience_level, majorOf(c), c.university, grad ? `Class of ${grad}` : ""]
                    .filter(Boolean)
                    .join(" | ")}
                </p>
                {place && <p className="text-xs text-gray-500 mt-0.5">{place}</p>}
                {roles.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {roles.map((r) => (
                      <span
                        key={r}
                        className="px-2 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-800 border border-blue-200"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                )}
                {c.skills && (
                  <p className="text-sm mt-1 text-gray-700 line-clamp-2">
                    <strong>Skills:</strong> {c.skills}
                  </p>
                )}
                {c.resume_uploaded_at && (
                  <p className="text-xs text-gray-400 mt-1">
                    Resume updated {new Date(c.resume_uploaded_at).toLocaleDateString()}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <a
                    href={c.resume_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 text-sm"
                  >
                    View Resume
                  </a>
                  <button
                    type="button"
                    onClick={() => setChatWith(c)}
                    className="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700 text-sm"
                  >
                    Message
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {chatWith && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
          <div className="bg-white p-6 rounded shadow-lg w-11/12 max-w-3xl max-h-[80vh] overflow-auto relative">
            <button
              onClick={() => setChatWith(null)}
              className="absolute top-2 right-2 text-gray-500 hover:text-gray-700 text-2xl font-bold"
              aria-label="Close chat"
            >
              &times;
            </button>
            <ChatWindow otherUserId={chatWith.id} />
          </div>
        </div>
      )}
    </div>
  );
}
