/* pages/jobs.tsx */
import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Head from "next/head";
import { apiFetch } from "../apiClient";
import { EasyApplyModal } from "../components/EasyApplyModal";
import { AuthModal } from "../components/AuthModal";
import { AiResumeTailorButton } from "../components/AiResumeTailor";
import { CareerjetHourlyJobs } from "../components/CareerjetHourlyJobs";

type Job = {
  id: number;
  title: string;
  salary?: string | null;
  company: string;
  location: string;
  posted_at: string;
  description?: string;
  requirements?: string;
  apply_url?: string | null;
  country?: string;
  state?: string;
  city?: string;
  category?: string;
  categories?: string[];
};

const JOB_TYPES = [
  { label: "Internship", value: "internship" },
  { label: "Entry Level", value: "entry_level" },
  { label: "Hourly", value: "hourly" },
];

const LOCATION_OPTIONS = ["Remote", "Onsite", "Hybrid"];

function getFreshnessLabel(
  postedAt?: string
): { text: string; isFresh: boolean } | null {
  if (!postedAt) return null;
  const postedMs = new Date(postedAt).getTime();
  if (Number.isNaN(postedMs)) return null;
  const diffHours = Math.floor((Date.now() - postedMs) / (1000 * 60 * 60));
  if (diffHours < 24) {
    return { text: "Added Today", isFresh: true };
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 3) {
    return { text: `Added ${diffDays}d ago`, isFresh: true };
  }
  return {
    text: `Posted ${new Date(postedAt).toLocaleDateString()}`,
    isFresh: false,
  };
}

export default function JobsPage() {
  const router = useRouter();

  const currentType =
    typeof router.query.type === "string" && router.query.type
      ? router.query.type
      : "internship";

  // Filters state
  const [country, setCountry] = useState<string>("");
  const [state, setState] = useState<string>("");
  const [city, setCity] = useState<string>("");
  const [category, setCategory] = useState<string>("");
  const [location, setLocation] = useState<string>("");

  // State, country, city, category options
  const [states, setStates] = useState<{ name: string; abbreviation: string }[]>(
    []
  );
  const [countries, setCountries] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);

  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedJobId, setExpandedJobId] = useState<number | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [appliedJobIds, setAppliedJobIds] = useState<number[]>([]);
  const [easyApplyJob, setEasyApplyJob] = useState<Job | null>(null);
  const [authModalJob, setAuthModalJob] = useState<Job | null>(null);

  // Compute other job types for links (exclude current)
  const otherJobTypes = JOB_TYPES.filter((jt) => jt.value !== currentType);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsGuest(!localStorage.getItem("token"));
    }
  }, []);

  // Helper: record interest when signed-in user applies from the list
  const recordInterest = async (jobId: number) => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      await apiFetch(`/jobs/${jobId}/interest`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (err) {
      console.error("Failed to record job interest from list:", err);
    }
  };

  const handleAuthenticatedJobAction = async (targetJob: Job) => {
    setIsGuest(false);
    setAuthModalJob(null);
    await recordInterest(targetJob.id);

    if (targetJob.apply_url && targetJob.apply_url.trim()) {
      window.open(targetJob.apply_url.trim(), "_blank", "noopener,noreferrer");
    } else {
      setEasyApplyJob(targetJob);
    }
  };

  // Fetch job categories for filter drop down
  useEffect(() => {
    async function fetchCategories() {
      try {
        const res = await apiFetch("/job-categories");
        if (!res.ok) throw new Error("Failed to fetch categories");
        const data = await res.json();
        setCategories(data.map((cat: { name: string }) => cat.name));
      } catch (error) {
        console.error("Failed to load job categories:", error);
        setCategories([]);
      }
    }
    fetchCategories();
  }, []);

  // Fetch countries on mount
  useEffect(() => {
    async function fetchCountries() {
      try {
        const res = await apiFetch("/countries");
        if (!res.ok) throw new Error("Failed to fetch countries");
        const data = await res.json();
        setCountries(data);
      } catch (error) {
        console.error(error);
      }
    }
    fetchCountries();
  }, []);

  // Fetch states when country changes
  useEffect(() => {
    if (!country) {
      setStates([]);
      setState("");
      return;
    }

    async function fetchStates() {
      try {
        const res = await apiFetch(
          `/us-states?country=${encodeURIComponent(country)}`
        );
        if (!res.ok) throw new Error("Failed to fetch states");
        const data = await res.json();
        setStates(data);
      } catch (error) {
        console.error(error);
        setStates([]);
      }
    }
    fetchStates();
  }, [country]);

  // Fetch cities when state changes
  useEffect(() => {
    if (!state) {
      setCities([]);
      setCity("");
      return;
    }

    async function fetchCities() {
      try {
        const res = await apiFetch(
          `/us-cities?state=${encodeURIComponent(state)}`
        );
        if (!res.ok) throw new Error("Failed to fetch cities");
        const data = await res.json();
        setCities(data);
      } catch (error) {
        console.error(error);
        setCities([]);
      }
    }
    fetchCities();
  }, [state]);

  // Fetch jobs whenever filters or type change (wait until router.isReady)
  useEffect(() => {
    if (!router.isReady) return;

    const activeType =
      typeof router.query.type === "string" && router.query.type
        ? router.query.type
        : "internship";

    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.append("job_type", activeType);
    if (country) params.append("country", country);
    if (state) params.append("state", state);
    if (city) params.append("city", city);
    if (category) params.append("category", category);
    if (location) params.append("location", location);

    apiFetch(`/jobs?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch jobs");
        return res.json();
      })
      .then((data) => {
        setJobs(Array.isArray(data) ? data : []);
        setLoading(false);
        setExpandedJobId(null);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, [
    router.isReady,
    router.query.type,
    country,
    state,
    city,
    category,
    location,
  ]);

  const titleCase = (str: string) => {
    if (str === "internship") return "Internships";
    if (str === "entry_level") return "Entry-level Roles";
    if (str === "hourly") return "Hourly Roles";
    return str.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  if (!router.isReady || loading) return <p className="p-4">Loading jobs...</p>;
  if (error) return <p className="p-4 text-red-600">Error: {error}</p>;

  const pageTitle = titleCase(currentType);
  const authModalRole = authModalJob
    ? (Array.isArray(authModalJob.categories) && authModalJob.categories[0]) ||
      authModalJob.category ||
      pageTitle
    : pageTitle;

  return (
    <>
      <Head>
        <title>{`${pageTitle} — Apply First | YPropel`}</title>
        <meta
          name="description"
          content={`Browse fresh ${pageTitle.toLowerCase()} pulled daily from company career sites on YPropel.`}
        />
      </Head>

      <div className="max-w-5xl mx-auto p-6">
        {isGuest && (
          <div className="mb-6 rounded-xl border border-emerald-200 bg-gradient-to-r from-blue-50 to-emerald-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-blue-900">
                Apply First to Fresh {pageTitle} — Before They Flood LinkedIn
              </p>
              <p className="text-xs text-gray-700 mt-0.5">
                Pulled daily directly from company career portals. Create a free
                YPropel account to unlock direct apply links and early alerts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAuthModalJob(jobs[0] || null)}
              className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 text-center"
            >
              Join Free / Sign In
            </button>
          </div>
        )}

        <h1 className="text-3xl font-bold text-blue-900 mb-6">{pageTitle}</h1>

        {/* Other job type links */}
        <div className="mb-6 flex flex-wrap gap-3">
          {otherJobTypes.map((jt) => {
            let label = "";
            if (jt.value === "internship") label = "Internships";
            else if (jt.value === "entry_level") label = "Entry-level Roles";
            else if (jt.value === "hourly") label = "Hourly Roles";

            return (
              <Link
                key={jt.value}
                href={`/jobs?type=${jt.value}`}
                className="inline-block px-5 py-2 rounded bg-green-600 text-white hover:bg-green-700 transition text-sm font-medium"
              >
                {label}
              </Link>
            );
          })}
        </div>

        {/* Filters */}
        <div className="mb-6 grid grid-cols-1 md:grid-cols-6 gap-4">
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="border rounded px-3 py-2 bg-white"
          >
            <option value="">All Countries</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={state}
            onChange={(e) => setState(e.target.value)}
            disabled={!country}
            className="border rounded px-3 py-2 bg-white"
          >
            <option value="">All States</option>
            {states.map((s) => (
              <option key={s.abbreviation} value={s.abbreviation}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            disabled={!state}
            className="border rounded px-3 py-2 bg-white"
          >
            <option value="">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="border rounded px-3 py-2 bg-white"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="border rounded px-3 py-2 bg-white"
          >
            <option value="">All Location Types</option>
            {LOCATION_OPTIONS.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <button
            onClick={() => {
              setCountry("");
              setState("");
              setCity("");
              setCategory("");
              setLocation("");
            }}
            className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700 transition"
            title="Clear Filters"
          >
            Clear
          </button>
        </div>
{currentType === "hourly" && <CareerjetHourlyJobs state={state} city={city} />}
        {/* Jobs list */}
        {jobs.length === 0 ? (
          <p className="text-gray-500">No jobs found for the selected filters.</p>
        ) : (
          <ul>
            {jobs.map((job) => {
              const isExpanded = expandedJobId === job.id;
              const jobDetailHref = `/jobs/${job.id}?fromType=${encodeURIComponent(
                currentType
              )}`;
              const hasExternalUrl = Boolean(job.apply_url && job.apply_url.trim());
              const isApplied = appliedJobIds.includes(job.id);
              const freshness = getFreshnessLabel(job.posted_at);
              const jobCategories =
                Array.isArray(job.categories) && job.categories.length > 0
                  ? job.categories
                  : job.category
                  ? [job.category]
                  : [];

              return (
                <li
                  key={job.id}
                  className="border rounded-lg p-5 mb-4 shadow-sm bg-white"
                >
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        {freshness && (
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              freshness.isFresh
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                : "text-gray-500 pl-0 font-normal"
                            }`}
                          >
                            {freshness.text}
                          </span>
                        )}
                      </div>

                      <h2 className="text-xl font-semibold">
                        <Link
                          href={jobDetailHref}
                          className="text-blue-900 hover:underline"
                        >
                          {job.title}
                        </Link>
                      </h2>
                      <p className="text-gray-700 text-sm mt-1">
                        <strong>Company:</strong> {job.company}
                      </p>
                      <p className="text-gray-700 text-sm">
                        <strong>Location:</strong> {job.location}
                      </p>
                      <p className="text-gray-700 text-sm">
                        <strong>Salary:</strong> {job.salary || "—"}
                      </p>
                      <p className="text-gray-700 text-sm">
                        <strong>Region:</strong>{" "}
                        {[job.city, job.state, job.country]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </p>
                      {jobCategories.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {jobCategories.map((cat) => (
                            <span
                              key={cat}
                              className="inline-block rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-medium text-indigo-800"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        onClick={() =>
                          setExpandedJobId(isExpanded ? null : job.id)
                        }
                        className="text-sm font-medium text-blue-700 underline hover:text-blue-900"
                      >
                        {isExpanded ? "Hide Details" : "View Details"}
                      </button>
                      {isGuest ? (
                        <button
                          type="button"
                          onClick={() => setAuthModalJob(job)}
                          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Apply First
                        </button>
                      ) : (
                        <Link
                          href={jobDetailHref}
                          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Open Role
                        </Link>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 border-t pt-4 text-gray-700">
                      {job.description && (
                        <>
                          <h3 className="font-semibold mb-1">Description</h3>
                          <p className="whitespace-pre-line mb-3">
                            {job.description}
                          </p>
                        </>
                      )}

                      {job.requirements && (
                        <>
                          <h3 className="font-semibold mb-1">Requirements</h3>
                          <p className="whitespace-pre-line mb-3">
                            {job.requirements}
                          </p>
                        </>
                      )}

                      {isGuest ? (
                        <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <span className="text-xs font-medium text-blue-900">
                            Create a free account to apply directly &amp; get
                            early alerts for <strong>{job.company}</strong>.
                          </span>
                          <button
                            type="button"
                            onClick={() => setAuthModalJob(job)}
                            className="shrink-0 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 text-center"
                          >
                            Apply First (Free Account) →
                          </button>
                        </div>
                      ) : hasExternalUrl ? (
                        <a
                          href={job.apply_url!}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={async (e) => {
                            e.preventDefault();
                            await recordInterest(job.id);
                            window.open(
                              job.apply_url!,
                              "_blank",
                              "noopener,noreferrer"
                            );
                          }}
                          className="inline-block bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition"
                        >
                          Apply Now
                        </a>
                      ) : isApplied ? (
                        <span className="inline-block rounded bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-800">
                          Applied ✓
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEasyApplyJob(job)}
                          className="inline-block bg-emerald-600 text-white px-4 py-2 rounded hover:bg-emerald-700 transition font-medium"
                        >
                          Easy Apply on YPropel
                        </button>
                      )}

                      <div className="mt-3">
                        <AiResumeTailorButton
                          job={{ id: job.id, title: job.title, company: job.company }}
                          isGuest={isGuest}
                          onRequireAuth={() => setAuthModalJob(job)}
                          size="sm"
                        />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <AuthModal
          isOpen={Boolean(authModalJob)}
          initialMode="signup"
          contextTitle={
            authModalJob
              ? `Apply to ${authModalJob.title}`
              : "Create your free YPropel account"
          }
          contextSubtitle={
            authModalJob
              ? `Sign up or log in right here to apply to ${
                  authModalJob.company || "this role"
                } and get early alerts.`
              : "Create a free account to unlock direct apply links and early job alerts."
          }
          pipelineRole={authModalRole}
          jobId={authModalJob?.id ?? null}
          returnToPath={`/jobs?type=${currentType}`}
          onClose={() => setAuthModalJob(null)}
          onSuccess={() => {
            if (authModalJob) {
              handleAuthenticatedJobAction(authModalJob);
            } else {
              setIsGuest(false);
              setAuthModalJob(null);
            }
          }}
        />
 {currentType === "hourly" && <CareerjetHourlyJobs state={state} city={city} />}
        {easyApplyJob && (
          <EasyApplyModal
            job={easyApplyJob}
            onClose={() => setEasyApplyJob(null)}
            onApplied={(appliedId) => {
              setAppliedJobIds((prev) =>
                prev.includes(appliedId) ? prev : [...prev, appliedId]
              );
            }}
          />
        )}
      </div>
    </>
  );
}