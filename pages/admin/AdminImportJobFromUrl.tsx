import React, { useEffect, useState } from "react";
import { apiFetch } from "../../apiClient";

type Category = {
  id: number;
  name: string;
  pillar_slug?: string | null;
};

const JOB_TYPES = [
  { label: "Internship", value: "internship" },
  { label: "Entry Level", value: "entry_level" },
  { label: "Hourly", value: "hourly" },
];

const LOCATION_OPTIONS = ["Remote", "Onsite", "Hybrid"];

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

  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const [formData, setFormData] = useState({
    title: "",
    company: "",
    category: "",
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

    if (formData.country === "USA" || formData.country === "United States") {
      apiFetch("/us-states")
        .then((res) => (res.ok ? res.json() : []))
        .then(setStates)
        .catch(() => setStates([]));
    } else {
      setStates([]);
      setFormData((prev) => ({ ...prev, state: "", city: "" }));
    }
  }, [formData.country, isAuthorized]);

  // 4. Fetch US cities when state changes
  useEffect(() => {
    if (!isAuthorized) return;

    if (
      !formData.state ||
      !(formData.country === "USA" || formData.country === "United States")
    ) {
      setCities([]);
      setFormData((prev) => ({ ...prev, city: "" }));
      return;
    }

    apiFetch(`/us-cities?state=${encodeURIComponent(formData.state)}`)
      .then((res) => (res.ok ? res.json() : []))
      .then(setCities)
      .catch(() => setCities([]));
  }, [formData.state, formData.country, isAuthorized]);

  async function handleExtract(e: React.FormEvent) {
    e.preventDefault();
    if (!importUrl.trim()) {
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
        body: JSON.stringify({ url: importUrl.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to extract job details");
      }

      setFormData({
        title: data.title || "",
        company: data.company || "",
        category: data.category || "",
        job_type: data.job_type || "entry_level",
        location: data.location || "",
        country: data.country || "",
        state: data.state || "",
        city: data.city || "",
        salary: data.salary || "",
        apply_url: data.apply_url || importUrl.trim(),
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

    setFormData((prev) => ({
      ...prev,
      [name]: val,
    }));
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;

    if (!formData.title.trim()) return alert("Title is required.");
    if (!formData.company.trim()) return alert("Company Name is required.");
    if (!formData.category) return alert("Please select a Category.");
    if (!formData.job_type) return alert("Job Type is required.");
    if (!formData.apply_url.trim()) return alert("Apply URL is required.");

    setSaving(true);
    try {
      const res = await apiFetch("/admin/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to publish job");
      }

      alert("✅ Job imported and published to YPropel!");
      setImportUrl("");
      setHasImported(false);
      setFormData({
        title: "",
        company: "",
        category: "",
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
          Supports Greenhouse, Lever, Ashby, Workday, and any career page with JobPosting metadata.
        </p>
      </form>

      {/* Step 2: Review & Publish */}
      <form onSubmit={handlePublish} className="space-y-4 border p-6 rounded bg-white shadow-sm">
        <div className="flex items-center justify-between border-b pb-3 mb-2">
          <h2 className="text-lg font-semibold">
            Step 2: Review &amp; Publish Job
          </h2>
          {hasImported && (
            <span className="text-xs bg-green-100 text-green-800 px-2.5 py-1 rounded font-medium">
              Fields auto-filled — confirm Category before saving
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

          {/* Category */}
          <div>
            <label htmlFor="category" className="block font-semibold mb-1">
              Category <span className="text-red-600">*</span>
            </label>
            <select
              id="category"
              name="category"
              required
              value={formData.category}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2"
            >
              <option value="">Select Category *</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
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