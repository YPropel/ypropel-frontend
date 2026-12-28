import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "../../apiClient";
import CareerPageImport from "../../components/CareerPageImport";

type Category = {
  id: number;
  name: string;
  pillar_slug?: string | null;
};

type JobTypeValue = "internship" | "entry_level" | "hourly";

const JOB_TYPES: { label: string; value: JobTypeValue }[] = [
  { label: "Internship", value: "internship" },
  { label: "Entry Level", value: "entry_level" },
  { label: "Hourly", value: "hourly" },
];

const LOCATION_OPTIONS = ["Remote", "Onsite", "Hybrid"];

const US_STATE_TO_ABBR: Record<string, string> = {
  alabama: "AL",
  alaska: "AK",
  arizona: "AZ",
  arkansas: "AR",
  california: "CA",
  colorado: "CO",
  connecticut: "CT",
  delaware: "DE",
  "district of columbia": "DC",
  florida: "FL",
  georgia: "GA",
  hawaii: "HI",
  idaho: "ID",
  illinois: "IL",
  indiana: "IN",
  iowa: "IA",
  kansas: "KS",
  kentucky: "KY",
  louisiana: "LA",
  maine: "ME",
  maryland: "MD",
  massachusetts: "MA",
  michigan: "MI",
  minnesota: "MN",
  mississippi: "MS",
  missouri: "MO",
  montana: "MT",
  nebraska: "NE",
  nevada: "NV",
  "new hampshire": "NH",
  "new jersey": "NJ",
  "new mexico": "NM",
  "new york": "NY",
  "north carolina": "NC",
  "north dakota": "ND",
  ohio: "OH",
  oklahoma: "OK",
  oregon: "OR",
  pennsylvania: "PA",
  "rhode island": "RI",
  "south carolina": "SC",
  "south dakota": "SD",
  tennessee: "TN",
  texas: "TX",
  utah: "UT",
  vermont: "VT",
  virginia: "VA",
  washington: "WA",
  "west virginia": "WV",
  wisconsin: "WI",
  wyoming: "WY",
};

const CATEGORY_KEYWORD_GROUPS: { target: string; keywords: string[] }[] = [
  {
    target: "Engineering",
    keywords: [
      "software-engineer",
      "software engineering",
      "software engineer",
      "engineer",
      "developer",
      "frontend",
      "front-end",
      "backend",
      "back-end",
      "full-stack",
      "fullstack",
      "devops",
      "cloud",
      "qa",
      "quality assurance",
      "machine learning",
      "artificial intelligence",
      "ai",
      "network",
      "systems",
      "cybersecurity",
      "security engineer",
    ],
  },
  {
    target: "Data Science",
    keywords: [
      "data-science",
      "data science",
      "data scientist",
      "data-analyst",
      "data analyst",
      "analytics",
      "business intelligence",
      "bi",
    ],
  },
  {
    target: "Product Management",
    keywords: [
      "product-manager",
      "product-management",
      "product manager",
      "product management",
      "product owner",
      "associate product",
      "apm",
    ],
  },
  {
    target: "Design",
    keywords: [
      "product-design",
      "product design",
      "design",
      "designer",
      "ux",
      "ui",
      "graphic",
      "visual design",
    ],
  },
  {
    target: "Marketing",
    keywords: [
      "marketing",
      "growth",
      "brand",
      "social media",
      "content",
      "copywriter",
      "communications",
      "public relations",
    ],
  },
  {
    target: "Finance",
    keywords: [
      "finance",
      "financial",
      "accounting",
      "accountant",
      "investment",
      "economics",
      "economic",
      "audit",
      "tax",
      "controller",
    ],
  },
  {
    target: "Operations",
    keywords: [
      "operations",
      "strategy",
      "project manager",
      "program manager",
      "logistics",
      "supply chain",
      "procurement",
      "consulting",
      "analyst",
    ],
  },
  {
    target: "Sales",
    keywords: [
      "sales",
      "business development",
      "account executive",
      "account manager",
      "client solutions",
      "customer success",
    ],
  },
  {
    target: "Human Resources",
    keywords: [
      "human resources",
      "people",
      "talent",
      "recruiting",
      "recruiter",
      "hr",
    ],
  },
];

function normalizeStateAbbr(rawState: string): string {
  const cleaned = (rawState || "").trim();
  if (!cleaned) return "";
  if (cleaned.length === 2) return cleaned.toUpperCase();
  return US_STATE_TO_ABBR[cleaned.toLowerCase()] || "";
}

function classifyJobType(
  rawJobType: string,
  title: string,
  description: string,
  salary: string = ""
): JobTypeValue {
  const titleAndType = `${rawJobType || ""} ${title || ""}`.toLowerCase();
  const fullText = `${titleAndType} ${salary || ""} ${(description || "").slice(0, 1200)}`.toLowerCase();

  // 1. Internship detection
  if (/\bintern(ship|s)?\b/.test(titleAndType) || /\bco-?op\b/.test(titleAndType)) {
    return "internship";
  }

  // 2. Hourly / gig / part-time / per-hour detection
  const hourlyPattern =
    /\b(hourly|gig|part[- ]?time|per[- ]?hour|hr\b|hrs\/wk|hours\/week|non[- ]?exempt|1099|seasonal|shift)\b|\/\s*hr\b|\$\s*\d+(?:\.\d{1,2})?\s*(?:\/\s*hr|per\s*hour|an\s*hour)/i;

  if (
    /\b(hourly|gig|part[- ]?time)\b/.test(titleAndType) ||
    hourlyPattern.test(fullText)
  ) {
    return "hourly";
  }

  // 3. Early-career / entry-level detection
  if (
    /\b(early[- ]career|entry[- ]level|new[- ]grad(uate)?|graduate program|launch graduate|associate)\b/.test(
      fullText
    )
  ) {
    return "entry_level";
  }

  if (/\binternship\b/.test(fullText)) {
    return "internship";
  }

  return "entry_level";
}

function extractCityStateFallback(
  rawCity: string,
  rawState: string,
  title: string,
  description: string
): { city: string; state: string } {
  let city = (rawCity || "").trim();
  let state = normalizeStateAbbr(rawState);

  if (city.includes(",")) {
    const parts = city.split(",").map((p) => p.trim());
    city = parts[0] || "";
    if (!state && parts[1]) {
      state = normalizeStateAbbr(parts[1]);
    }
  }

  if (!city || !state) {
    const haystack = `${title}\n${(description || "").slice(0, 800)}`;
    const match = haystack.match(/\b([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)*),\s*([A-Z]{2})\b/);
    if (match && Object.values(US_STATE_TO_ABBR).includes(match[2])) {
      if (!city) city = match[1].trim();
      if (!state) state = match[2];
    }
  }

  return { city, state };
}

function resolveBestCategories(
  availableCategories: Category[],
  extractedCategory: string,
  extractedCategories: unknown,
  sourceUrl: string,
  title: string,
  description: string
): string[] {
  const matched: string[] = [];
  const addMatch = (name: string | null | undefined) => {
    const trimmed = String(name || "").trim();
    if (trimmed && !matched.includes(trimmed)) {
      matched.push(trimmed);
    }
  };

  const findMatchingDbCategory = (candidate: string): string | null => {
    const clean = candidate.trim().toLowerCase();
    if (!clean) return null;

    const exact = availableCategories.find(
      (c) =>
        c.name.trim().toLowerCase() === clean ||
        (c.pillar_slug && c.pillar_slug.trim().toLowerCase() === clean)
    );
    if (exact) return exact.name;

    const partial = availableCategories.find(
      (c) =>
        c.name.toLowerCase().includes(clean) ||
        clean.includes(c.name.toLowerCase()) ||
        (c.pillar_slug && clean.includes(c.pillar_slug.toLowerCase()))
    );
    if (partial) return partial.name;

    return null;
  };

  const rawExtractedList: string[] = [];
  if (Array.isArray(extractedCategories)) {
    for (const item of extractedCategories) {
      if (typeof item === "string" && item.trim()) rawExtractedList.push(item.trim());
    }
  } else if (typeof extractedCategories === "string" && extractedCategories.trim()) {
    for (const part of extractedCategories.split(",")) {
      if (part.trim()) rawExtractedList.push(part.trim());
    }
  }
  if (extractedCategory && extractedCategory.trim()) {
    for (const part of extractedCategory.split(",")) {
      if (part.trim()) rawExtractedList.push(part.trim());
    }
  }

  for (const rawCat of rawExtractedList) {
    addMatch(findMatchingDbCategory(rawCat) || (availableCategories.length ? null : rawCat));
  }

  let urlText = "";
  try {
    const u = new URL(sourceUrl);
    urlText = `${decodeURIComponent(u.pathname)} ${decodeURIComponent(u.search)}`
      .replace(/[-_/]+/g, " ")
      .toLowerCase();
  } catch {
    urlText = (sourceUrl || "").replace(/[-_/]+/g, " ").toLowerCase();
  }

  for (const group of CATEGORY_KEYWORD_GROUPS) {
    if (group.keywords.some((kw) => urlText.includes(kw.replace(/-/g, " ")))) {
      addMatch(findMatchingDbCategory(group.target));
    }
  }

  const textSignal = `${title || ""} ${(description || "").slice(0, 800)}`.toLowerCase();
  for (const group of CATEGORY_KEYWORD_GROUPS) {
    if (group.keywords.some((kw) => textSignal.includes(kw.replace(/-/g, " ")))) {
      addMatch(findMatchingDbCategory(group.target));
    }
  }

  return matched;
}

export default function AdminImportJobFromUrl() {
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasImported, setHasImported] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [states, setStates] = useState<{ name: string; abbreviation: string }[]>([]);
  const [cities, setCities] = useState<string[]>([]);

  const pendingCityRef = useRef<string>("");

  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const [formData, setFormData] = useState<{
    title: string;
    company: string;
    category: string;
    categories: string[];
    job_type: JobTypeValue;
    location: string;
    country: string;
    state: string;
    city: string;
    salary: string;
    apply_url: string;
    requirements: string;
    description: string;
    expires_at: string;
    is_active: boolean;
  }>({
    title: "",
    company: "",
    category: "",
    categories: [],
    job_type: "entry_level",
    location: "",
    country: "",
    state: "",
    city: "",
    salary: "",
    apply_url: "",
    requirements: "",
    description: "",
    expires_at: "",
    is_active: true,
  });

  // 1. Auth check
  useEffect(() => {
    if (!token) {
      alert("❌ You must be logged in.");
      window.location.href = "/admin/login";
      setIsAuthorized(false);
    } else {
      setIsAuthorized(true);
    }
  }, [token]);

  // 2. Fetch categories & countries on load
  useEffect(() => {
    if (!isAuthorized || !token) return;

    apiFetch("/job-categories", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.categories)
          ? data.categories
          : [];
        setCategories(list);
      })
      .catch((err) => console.error("Category fetch error:", err));

    apiFetch("/countries")
      .then((res) => (res.ok ? res.json() : []))
      .then(setCountries)
      .catch(console.error);
  }, [isAuthorized, token]);

  // 3. Fetch US states when country is USA
  useEffect(() => {
    if (!isAuthorized) return;

    const isUS = formData.country === "USA" || formData.country === "United States";
    if (isUS) {
      apiFetch("/us-states")
        .then((res) => (res.ok ? res.json() : []))
        .then(setStates)
        .catch(() => setStates([]));
    } else {
      setStates([]);
      if (formData.state || formData.city) {
        setFormData((prev) => ({ ...prev, state: "", city: "" }));
      }
    }
  }, [formData.country, isAuthorized]);

  // 4. Fetch US cities when state changes, and apply any pending extracted city
  useEffect(() => {
    if (!isAuthorized) return;

    const isUS = formData.country === "USA" || formData.country === "United States";
    if (!formData.state || !isUS) {
      setCities([]);
      return;
    }

    let cancelled = false;
    apiFetch(`/us-cities?state=${encodeURIComponent(formData.state)}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((fetchedCities: string[]) => {
        if (cancelled) return;
        const list = Array.isArray(fetchedCities) ? fetchedCities : [];
        const targetCity = pendingCityRef.current || formData.city;

        if (targetCity) {
          const exactMatch = list.find(
            (c) => c.toLowerCase() === targetCity.toLowerCase()
          );
          if (exactMatch) {
            setCities(list);
            setFormData((prev) => ({ ...prev, city: exactMatch }));
          } else {
            setCities([targetCity, ...list]);
            setFormData((prev) => ({ ...prev, city: targetCity }));
          }
          pendingCityRef.current = "";
        } else {
          setCities(list);
        }
      })
      .catch(() => {
        if (!cancelled) setCities([]);
      });

    return () => {
      cancelled = true;
    };
  }, [formData.state, formData.country, isAuthorized]);

  async function handleExtract(e: React.FormEvent) {
    e.preventDefault();
    const trimmedUrl = importUrl.trim();
    if (!trimmedUrl) {
      alert("Please paste a job URL first.");
      return;
    }
    if (!token) return;

    setImporting(true);
    try {
      const res = await apiFetch("/admin/extract-job-from-url", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ url: trimmedUrl }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to extract job details");
      }

      const { city, state } = extractCityStateFallback(
        data.city || "",
        data.state || "",
        data.title || "",
        data.description || ""
      );

      let resolvedCountry = (data.country || "").trim();
      if (
        state ||
        ["us", "usa", "united states", "united states of america"].includes(
          resolvedCountry.toLowerCase()
        )
      ) {
        resolvedCountry = countries.includes("USA")
          ? "USA"
          : countries.includes("United States")
          ? "United States"
          : "USA";
      }

      const detectedJobType = classifyJobType(
        data.job_type || "",
        data.title || "",
        data.description || "",
        data.salary || ""
      );

      const matchedCategories = resolveBestCategories(
        categories,
        data.category || "",
        data.categories,
        data.apply_url || trimmedUrl,
        data.title || "",
        data.description || ""
      );

      pendingCityRef.current = city;

      setFormData({
        title: data.title || "",
        company: data.company || "",
        category: matchedCategories[0] || "",
        categories: matchedCategories,
        job_type: detectedJobType,
        location: data.location || "",
        country: resolvedCountry,
        state,
        city,
        salary: data.salary || "",
        apply_url: data.apply_url || trimmedUrl,
        requirements: data.requirements || "",
        description: data.description || "",
        expires_at: data.expires_at || "",
        is_active: true,
      });

      setHasImported(true);
    } catch (err: any) {
      alert(err.message || "Could not extract job details from that URL.");
    } finally {
      setImporting(false);
    }
  }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    const { name, value, type } = e.target;
    const val =
      type === "checkbox" && "checked" in e.target
        ? (e.target as HTMLInputElement).checked
        : value;

    if (name === "state") {
      pendingCityRef.current = "";
      setFormData((prev) => ({ ...prev, state: String(val), city: "" }));
      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: val,
    }));
  }

  function toggleCategory(catName: string) {
    setFormData((prev) => {
      const exists = prev.categories.includes(catName);
      const nextCategories = exists
        ? prev.categories.filter((c) => c !== catName)
        : [...prev.categories, catName];
      return {
        ...prev,
        categories: nextCategories,
        category: nextCategories[0] || "",
      };
    });
  }

  function clearCategories() {
    setFormData((prev) => ({
      ...prev,
      categories: [],
      category: "",
    }));
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;

    const selectedCategories =
      formData.categories.length > 0
        ? formData.categories
        : formData.category
        ? [formData.category]
        : [];

    if (!formData.title.trim()) return alert("Title is required.");
    if (!formData.company.trim()) return alert("Company Name is required.");
    if (selectedCategories.length === 0) {
      return alert("Please select at least one Category.");
    }
    if (!formData.job_type) return alert("Job Type is required.");
    if (!formData.apply_url.trim()) return alert("Apply URL is required.");

    setSaving(true);
    try {
      const payload = {
        ...formData,
        category: selectedCategories[0],
        categories: selectedCategories,
      };

      const res = await apiFetch("/admin/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to publish job");
      }

      alert("✅ Job imported and published to YPropel!");
      setImportUrl("");
      setHasImported(false);
      pendingCityRef.current = "";
      setFormData({
        title: "",
        company: "",
        category: "",
        categories: [],
        job_type: "entry_level",
        location: "",
        country: "",
        state: "",
        city: "",
        salary: "",
        apply_url: "",
        requirements: "",
        description: "",
        expires_at: "",
        is_active: true,
      });
    } catch (err: any) {
      alert(err.message || "Error saving job.");
    } finally {
      setSaving(false);
    }
  }

  if (isAuthorized === null) return <p className="p-6">Loading authorization...</p>;
  if (isAuthorized === false) return null;

  return (
    <div className="max-w-3xl mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Admin: Import Job from URL</h1>
        <a
          href="/admin/jobs"
          className="text-sm text-blue-600 underline hover:text-blue-800"
        >
          ← Back to Admin Jobs
        </a>
      </div>

      {/* All jobs from a company career page */}
      <CareerPageImport token={token || ""} />

      <h2 className="text-xl font-bold mb-3">Or import one job</h2>

      {/* Step 1: Paste URL & Extract */}
      <form
        onSubmit={handleExtract}
        className="p-4 border rounded bg-blue-50 mb-8 space-y-3"
      >
        <label htmlFor="import_url" className="block font-semibold text-blue-900">
          Step 1: Paste Company or ATS Job URL
        </label>
        <div className="flex gap-2">
          <input
            id="import_url"
            type="url"
            required
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            placeholder="https://boards.greenhouse.io/company/jobs/12345"
            className="border rounded px-3 py-2 flex-grow bg-white"
          />
          <button
            type="submit"
            disabled={importing}
            className="bg-indigo-600 text-white px-5 py-2 rounded hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
          >
            {importing ? "Extracting..." : "Fetch Job"}
          </button>
        </div>
        <p className="text-xs text-gray-600">
          Automatically matches Categories from URL/role, detects Internship, Entry Level, or Hourly/Gig roles, and fills State &amp; City.
        </p>
      </form>

      {/* Step 2: Review & Publish */}
      <form onSubmit={handlePublish} className="space-y-4 border p-6 rounded bg-white shadow-sm">
        <div className="flex items-center justify-between border-b pb-3 mb-2">
          <h2 className="text-lg font-semibold">Step 2: Review &amp; Publish Job</h2>
          {hasImported && (
            <span className="text-xs bg-green-100 text-green-800 px-2.5 py-1 rounded font-medium">
              Fields auto-filled — confirm Categories before saving
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Title */}
          <div>
            <label htmlFor="title" className="block font-semibold mb-1">
              Job Title <span className="text-red-600">*</span>
            </label>
            <input
              id="title"
              name="title"
              type="text"
              required
              value={formData.title}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2"
            />
          </div>

          {/* Company */}
          <div>
            <label htmlFor="company" className="block font-semibold mb-1">
              Company Name <span className="text-red-600">*</span>
            </label>
            <input
              id="company"
              name="company"
              type="text"
              required
              value={formData.company}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2"
            />
          </div>

          {/* Categories (Multi-select) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="block font-semibold">
                Categories <span className="text-red-600">*</span>
              </span>
              {formData.categories.length > 0 && (
                <button
                  type="button"
                  onClick={clearCategories}
                  className="text-xs text-blue-600 hover:underline"
                >
                  Clear ({formData.categories.length})
                </button>
              )}
            </div>

            <div className="max-h-40 overflow-y-auto border rounded p-2.5 bg-white space-y-1.5">
              {categories.length === 0 ? (
                <p className="text-xs text-gray-500">Loading categories...</p>
              ) : (
                categories.map((cat) => {
                  const checked = formData.categories.includes(cat.name);
                  return (
                    <label
                      key={cat.id}
                      className="flex items-center gap-2 text-sm text-gray-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCategory(cat.name)}
                        className="h-4 w-4"
                      />
                      <span>{cat.name}</span>
                    </label>
                  );
                })
              )}
            </div>

            {formData.categories.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {formData.categories.map((catName) => (
                  <span
                    key={catName}
                    className="inline-flex items-center gap-1 rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-xs font-medium text-blue-900"
                  >
                    {catName}
                    <button
                      type="button"
                      onClick={() => toggleCategory(catName)}
                      aria-label={`Remove ${catName}`}
                      className="text-blue-700 hover:text-blue-950 font-bold"
                    >
                      &times;
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Job Type */}
          <div>
            <label htmlFor="job_type" className="block font-semibold mb-1">
              Job Type <span className="text-red-600">*</span>
            </label>
            <select
              id="job_type"
              name="job_type"
              required
              value={formData.job_type}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2"
            >
              {JOB_TYPES.map(({ label, value }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Work Mode */}
          <div>
            <label htmlFor="location" className="block font-semibold mb-1">
              Work Location
            </label>
            <select
              id="location"
              name="location"
              value={formData.location}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2"
            >
              <option value="">Select Location</option>
              {LOCATION_OPTIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          {/* Salary */}
          <div>
            <label htmlFor="salary" className="block font-semibold mb-1">
              Salary
            </label>
            <input
              id="salary"
              name="salary"
              type="text"
              value={formData.salary}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2"
            />
          </div>

          {/* Country */}
          <div>
            <label htmlFor="country" className="block font-semibold mb-1">
              Country
            </label>
            <select
              id="country"
              name="country"
              value={formData.country}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2"
            >
              <option value="">Select Country</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* State */}
          <div>
            <label htmlFor="state" className="block font-semibold mb-1">
              State
            </label>
            <select
              id="state"
              name="state"
              value={formData.state}
              disabled={!(formData.country === "USA" || formData.country === "United States")}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2 disabled:bg-gray-100"
            >
              <option value="">Select State</option>
              {states.map((s) => (
                <option key={s.abbreviation} value={s.abbreviation}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* City */}
          <div>
            <label htmlFor="city" className="block font-semibold mb-1">
              City
            </label>
            <select
              id="city"
              name="city"
              value={formData.city}
              disabled={
                !formData.state ||
                !(formData.country === "USA" || formData.country === "United States")
              }
              onChange={handleChange}
              className="w-full border rounded px-3 py-2 disabled:bg-gray-100"
            >
              <option value="">Select City</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Expires At */}
          <div>
            <label htmlFor="expires_at" className="block font-semibold mb-1">
              Expires At
            </label>
            <input
              id="expires_at"
              name="expires_at"
              type="date"
              value={formData.expires_at ? formData.expires_at.split("T")[0] : ""}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2"
            />
          </div>
        </div>

        {/* Apply URL */}
        <div>
          <label htmlFor="apply_url" className="block font-semibold mb-1">
            Apply URL <span className="text-red-600">*</span>
          </label>
          <input
            id="apply_url"
            name="apply_url"
            type="url"
            required
            value={formData.apply_url}
            onChange={handleChange}
            className="w-full border rounded px-3 py-2"
          />
        </div>

        {/* Requirements */}
        <div>
          <label htmlFor="requirements" className="block font-semibold mb-1">
            Requirements
          </label>
          <textarea
            id="requirements"
            name="requirements"
            rows={4}
            value={formData.requirements}
            onChange={handleChange}
            className="w-full border rounded px-3 py-2"
          />
        </div>

        {/* Description */}
        <div>
          <label htmlFor="description" className="block font-semibold mb-1">
            Description
          </label>
          <textarea
            id="description"
            name="description"
            rows={6}
            value={formData.description}
            onChange={handleChange}
            className="w-full border rounded px-3 py-2"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <label htmlFor="is_active" className="font-semibold flex items-center gap-2">
            <input
              id="is_active"
              name="is_active"
              type="checkbox"
              checked={formData.is_active}
              onChange={handleChange}
            />
            <span>Active immediately</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="bg-green-600 text-white px-6 py-2 rounded font-medium hover:bg-green-700 disabled:opacity-50"
          >
            {saving ? "Publishing..." : "Publish Job"}
          </button>
        </div>
      </form>
    </div>
  );
}