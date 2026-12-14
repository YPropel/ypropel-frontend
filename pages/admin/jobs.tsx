import React, { useEffect, useState } from "react";
import { apiFetch } from "../../apiClient";

type Job = {
  id: number;
  title: string;
  description?: string;
  category?: string;
  categories?: string[];
  company?: string;
  location?: string;
  requirements?: string;
  apply_url?: string;
  salary?: string;
  is_active?: boolean;
  expires_at?: string;
  job_type?: string;
  country?: string;
  state?: string;
  city?: string;
};

type Category = {
  id: number;
  name: string;
  pillar_slug?: string | null;
};

type Pillar = {
  slug: string;
  label: string;
  short_label?: string;
};

const JOB_TYPES = [
  { label: "Internship", value: "internship" },
  { label: "Entry Level", value: "entry_level" },
  { label: "Hourly", value: "hourly" },
];

function extractJobCategories(job?: Partial<Job> | null): string[] {
  if (!job) return [];
  if (Array.isArray(job.categories) && job.categories.length > 0) {
    return job.categories.map((c) => String(c).trim()).filter(Boolean);
  }
  if (typeof job.category === "string" && job.category.trim()) {
    return job.category
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
  }
  return [];
}

export default function AdminJobsPage() {
  // Admin auth state
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);

  // Page states
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | undefined>(undefined);

  const [categories, setCategories] = useState<Category[]>([]);
  const [pillars, setPillars] = useState<Pillar[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryPillar, setNewCategoryPillar] = useState("");
  const [refreshFlag, setRefreshFlag] = useState(false);
  const [showDeleteList, setShowDeleteList] = useState(false);

  const [countries, setCountries] = useState<string[]>([]);
  const [states, setStates] = useState<{ name: string; abbreviation: string }[]>([]);
  const [cities, setCities] = useState<string[]>([]);

  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const [formData, setFormData] = useState<Partial<Job>>({
    title: "",
    description: "",
    category: "",
    categories: [],
    company: "",
    location: "",
    requirements: "",
    apply_url: "",
    salary: "",
    is_active: true,
    expires_at: "",
    job_type: "entry_level",
    country: "",
    state: "",
    city: "",
  });

  const LOCATION_OPTIONS = ["Remote", "Onsite", "Hybrid"];

  // Admin auth check on mount
  useEffect(() => {
    if (!token) {
      alert("❌ You must be logged in.");
      setTimeout(() => {
        localStorage.removeItem("token");
        window.location.href = "/admin/login";
      }, 1500);
      setIsAuthorized(false);
    } else {
      setIsAuthorized(true);
    }
  }, [token]);

  // Only fetch jobs if authorized
  useEffect(() => {
    if (!isAuthorized) return;

    if (!token) {
      setError("Not authenticated");
      return;
    }

    async function fetchJobs() {
      setLoading(true);
      setError(null);

      try {
        const res = await apiFetch("/admin/jobs", {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "Failed to fetch jobs");
        }

        const data = await res.json();
        setJobs(data);
      } catch (err: any) {
        setError(err.message || "Unexpected error");
      } finally {
        setLoading(false);
      }
    }

    fetchJobs();
  }, [token, refreshFlag, isAuthorized]);

  // Fetch job categories from /job-categories
  useEffect(() => {
    if (!isAuthorized || !token) return;

    apiFetch("/job-categories", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
        }
        return res.json();
      })
      .then((data) => {
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.categories)
          ? data.categories
          : [];
        setCategories(list);
      })
      .catch((err) => {
        console.error("Category fetch error:", err);
        setError(err.message || "Failed to load categories");
      });
  }, [token, refreshFlag, isAuthorized]);

  // Fetch pipeline pillars for mandatory pillar selection
  useEffect(() => {
    if (!isAuthorized || !token) return;

    apiFetch("/pipeline-pillars", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
        }
        return res.json();
      })
      .then((data) => {
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.pillars)
          ? data.pillars
          : [];
        setPillars(list);
      })
      .catch((err) => {
        console.error("Pillar fetch error:", err);
        setError((prev) => prev || err.message || "Failed to load pillars");
      });
  }, [token, isAuthorized]);

  // Fetch countries once
  useEffect(() => {
    apiFetch("/countries")
      .then((res) => res.json())
      .then(setCountries)
      .catch(console.error);
  }, []);

  // Fetch states when country changes (only if USA)
  useEffect(() => {
    if (!isAuthorized) return;

    if (formData.country === "USA" || formData.country === "United States") {
      apiFetch("/us-states")
        .then((res) => res.json())
        .then((data) => {
          setStates(data);
        })
        .catch(() => setStates([]));
    } else {
      setStates([]);
      setFormData((prev) => ({ ...prev, state: "", city: "" }));
    }
  }, [formData.country, isAuthorized]);

  // Fetch cities when state changes
  useEffect(() => {
    if (!isAuthorized) return;

    if (!formData.state || !(formData.country === "USA" || formData.country === "United States")) {
      setCities([]);
      setFormData((prev) => ({ ...prev, city: "" }));
      return;
    }

    apiFetch(`/us-cities?state=${encodeURIComponent(formData.state)}`)
      .then((res) => res.json())
      .then(setCities)
      .catch(() => setCities([]));
  }, [formData.state, formData.country, isAuthorized]);

  // Load selected job data into form
  useEffect(() => {
    if (selectedJob) {
      const initialCategories = extractJobCategories(selectedJob);
      setFormData({
        ...selectedJob,
        categories: initialCategories,
        category: initialCategories[0] || selectedJob.category || "",
      });
    } else {
      setFormData({
        title: "",
        description: "",
        category: "",
        categories: [],
        company: "",
        location: "",
        requirements: "",
        apply_url: "",
        salary: "",
        is_active: true,
        expires_at: "",
        job_type: "entry_level",
        country: "",
        state: "",
        city: "",
      });
      setStates([]);
      setCities([]);
    }
  }, [selectedJob]);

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

  function handleToggleCategory(catName: string) {
    setFormData((prev) => {
      const current = extractJobCategories(prev);
      const exists = current.some((c) => c.toLowerCase() === catName.toLowerCase());
      const next = exists
        ? current.filter((c) => c.toLowerCase() !== catName.toLowerCase())
        : [...current, catName];

      return {
        ...prev,
        categories: next,
        category: next[0] || "",
      };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!token) {
      alert("Not authenticated");
      return;
    }

    if (!formData.title?.trim()) {
      alert("Title is required");
      return;
    }

    if (!formData.job_type) {
      alert("Job Type is required");
      return;
    }

    const selectedCategories = extractJobCategories(formData);
    if (selectedCategories.length === 0) {
      alert("Please select at least one Category");
      return;
    }

    if (!formData.apply_url || formData.apply_url.trim() === "") {
      alert("Apply URL is required");
      return;
    }

    try {
      const method = selectedJob ? "PUT" : "POST";
      const url = selectedJob ? `/admin/jobs/${selectedJob.id}` : "/admin/jobs";

      const payload = {
        ...formData,
        categories: selectedCategories,
        category: selectedCategories[0],
      };

      const res = await apiFetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save job");
      }

      alert("Job saved successfully!");
      setSelectedJob(undefined);
      setRefreshFlag((f) => !f);
    } catch (err: any) {
      alert(err.message || "Error saving job");
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Are you sure you want to delete this job?")) return;
    if (!token) {
      alert("Not authenticated");
      return;
    }

    try {
      const res = await apiFetch(`/admin/jobs/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete job");
      }

      setRefreshFlag((f) => !f);
      if (selectedJob?.id === id) setSelectedJob(undefined);
    } catch (err: any) {
      alert(err.message || "Error deleting job");
    }
  }

  if (isAuthorized === null) {
    return <p>Loading authorization...</p>;
  }
  if (isAuthorized === false) {
    return null;
  }

  const activeFormCategories = extractJobCategories(formData);

  return (
    <div className="max-w-5xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">Admin Job Management</h1>

      {error && <p className="text-red-600 mb-4">{error}</p>}

      {/* Job Form */}
      <h2 className="text-2xl font-semibold mb-4">
        {selectedJob ? "Edit Job Posting" : "Create New Job Posting"}
      </h2>

      <form onSubmit={handleSubmit} className="space-y-4 max-w-xl mb-8">
        {/* Job Type */}
        <div>
          <label htmlFor="job_type" className="block font-semibold mb-1">
            Job Type <span className="text-red-600">*</span>
          </label>
          <select
            id="job_type"
            name="job_type"
            value={formData.job_type || ""}
            onChange={handleChange}
            required
            className="w-full border rounded px-3 py-2"
          >
            <option value="">Select Job Type</option>
            {JOB_TYPES.map(({ label, value }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {/* Company Name */}
        <div>
          <label htmlFor="company" className="block font-semibold mb-1">
            Company Name <span className="text-red-600">*</span>
          </label>
          <input
            id="company"
            name="company"
            type="text"
            value={formData.company || ""}
            onChange={handleChange}
            required
            className="w-full border rounded px-3 py-2"
          />
        </div>

        {/* Categories (Multi-select) */}
        <div>
          <span className="block font-semibold mb-1">
            Categories <span className="text-red-600">*</span>
          </span>
          <div className="max-h-48 overflow-y-auto border rounded p-3 bg-white grid grid-cols-1 sm:grid-cols-2 gap-2">
            {categories.map((cat) => {
              const checked = activeFormCategories.some(
                (c) => c.toLowerCase() === cat.name.toLowerCase()
              );
              return (
                <label
                  key={cat.id}
                  className="flex items-center space-x-2 text-sm cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleCategory(cat.name)}
                  />
                  <span>{cat.name}</span>
                </label>
              );
            })}
          </div>
          {activeFormCategories.length > 0 && (
            <p className="text-xs text-gray-600 mt-1">
              Selected: {activeFormCategories.join(", ")}
            </p>
          )}

          {/* Add new category + mandatory pillar selection */}
          <div className="mt-4 flex flex-wrap gap-2 items-center">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name"
              className="border rounded px-3 py-1 flex-grow min-w-[180px]"
            />

            <select
              value={newCategoryPillar}
              onChange={(e) => setNewCategoryPillar(e.target.value)}
              className="border rounded px-3 py-1 bg-white"
              aria-label="Select Pillar for New Category"
            >
              <option value="">Select Pillar *</option>
              {pillars.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={async () => {
                if (!newCategoryName.trim()) return alert("Category name is required");
                if (!newCategoryPillar) return alert("Please select a pillar for this category");
                try {
                  const res = await apiFetch("/admin/job-categories", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      name: newCategoryName.trim(),
                      pillar_slug: newCategoryPillar,
                    }),
                  });
                  if (!res.ok) {
                    const data = await res.json();
                    throw new Error(data.error || "Failed to add category");
                  }
                  setNewCategoryName("");
                  setNewCategoryPillar("");
                  setRefreshFlag((f) => !f);
                } catch (err: any) {
                  alert(err.message);
                }
              }}
              className="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700"
            >
              Add
            </button>
          </div>
        </div>

        {/* Toggle Delete List Button */}
        <button
          type="button"
          className="mt-2 text-sm text-red-600 underline hover:text-red-800"
          onClick={() => setShowDeleteList((show) => !show)}
        >
          {showDeleteList ? "Hide Delete Category List" : "Delete Category"}
        </button>

        {/* Conditionally rendered Delete List */}
        {showDeleteList && (
          <ul className="mt-2 max-h-40 overflow-auto border rounded p-2">
            {categories.map((cat) => (
              <li key={cat.id} className="flex items-center justify-between py-1">
                <span>
                  {cat.name}
                  {cat.pillar_slug && (
                    <span className="ml-2 text-xs text-gray-500">({cat.pillar_slug})</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm(`Delete category "${cat.name}"?`)) return;
                    try {
                      const res = await apiFetch(`/admin/job-categories/${cat.id}`, {
                        method: "DELETE",
                        headers: {
                          Authorization: `Bearer ${token}`,
                        },
                      });
                      if (!res.ok) {
                        const data = await res.json();
                        throw new Error(data.error || "Failed to delete category");
                      }
                      setRefreshFlag((f) => !f);
                      setFormData((prev) => {
                        const filtered = extractJobCategories(prev).filter(
                          (c) => c.toLowerCase() !== cat.name.toLowerCase()
                        );
                        return {
                          ...prev,
                          categories: filtered,
                          category: filtered[0] || "",
                        };
                      });
                      setShowDeleteList(false);
                    } catch (err: any) {
                      alert(err.message);
                    }
                  }}
                  className="ml-2 text-red-600 hover:text-red-800"
                  title="Delete Category"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Country */}
        <div>
          <label htmlFor="country" className="block font-semibold mb-1">
            Country
          </label>
          <select
            id="country"
            name="country"
            value={formData.country || ""}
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
            value={formData.state || ""}
            onChange={handleChange}
            disabled={!(formData.country === "USA" || formData.country === "United States")}
            className="w-full border rounded px-3 py-2"
          >
            <option value="">Select State</option>
            {states.map((s: { name: string; abbreviation: string }) => (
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
            value={formData.city || ""}
            onChange={handleChange}
            disabled={
              !formData.state ||
              !(formData.country === "USA" || formData.country === "United States")
            }
            className="w-full border rounded px-3 py-2"
          >
            <option value="">Select City</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Job Location */}
        <div>
          <label htmlFor="location" className="block font-semibold mb-1">
            Job Location
          </label>
          <select
            id="location"
            name="location"
            value={formData.location || ""}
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
            value={formData.salary || ""}
            onChange={handleChange}
            className="w-full border rounded px-3 py-2"
          />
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
            value={formData.apply_url || ""}
            onChange={handleChange}
            required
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
            value={formData.requirements || ""}
            onChange={handleChange}
            className="w-full border rounded px-3 py-2"
          />
        </div>

        {/* Title */}
        <div>
          <label htmlFor="title" className="block font-semibold mb-1">
            Title <span className="text-red-600">*</span>
          </label>
          <input
            id="title"
            name="title"
            type="text"
            value={formData.title || ""}
            onChange={handleChange}
            required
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
            rows={4}
            value={formData.description || ""}
            onChange={handleChange}
            className="w-full border rounded px-3 py-2"
          />
        </div>

        {/* Is Active and Expires At */}
        <div className="flex items-center space-x-4">
          <label htmlFor="is_active" className="font-semibold flex items-center space-x-2">
            <input
              id="is_active"
              name="is_active"
              type="checkbox"
              checked={formData.is_active || false}
              onChange={handleChange}
            />
            <span>Active</span>
          </label>

          <label htmlFor="expires_at" className="font-semibold">
            Expires At
          </label>
          <input
            id="expires_at"
            name="expires_at"
            type="date"
            value={formData.expires_at ? formData.expires_at.split("T")[0] : ""}
            onChange={handleChange}
            className="border rounded px-3 py-2"
          />
        </div>

        <button
          type="submit"
          className="bg-blue-600 text-white px-5 py-2 rounded hover:bg-blue-700"
        >
          {selectedJob ? "Update Job" : "Create Job"}
        </button>
      </form>

      {/* Job Listing Table */}
      {loading ? (
        <p>Loading jobs...</p>
      ) : jobs.length === 0 ? (
        <p>No jobs found.</p>
      ) : (
        <table className="w-full border-collapse mb-8">
          <thead>
            <tr className="bg-gray-200">
              <th className="border px-4 py-2 text-left">Title</th>
              <th className="border px-4 py-2 text-left">Company</th>
              <th className="border px-4 py-2 text-left">Category</th>
              <th className="border px-4 py-2 text-left">Location</th>
              <th className="border px-4 py-2 text-left">Salary</th>
              <th className="border px-4 py-2 text-left">Job Type</th>
              <th className="border px-4 py-2 text-left">Country</th>
              <th className="border px-4 py-2 text-left">State</th>
              <th className="border px-4 py-2 text-left">City</th>
              <th className="border px-4 py-2 text-left">Active</th>
              <th className="border px-4 py-2 text-left">Expires At</th>
              <th className="border px-4 py-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => {
              const rowCategories = extractJobCategories(job);
              return (
                <tr key={job.id} className="hover:bg-gray-100">
                  <td className="border px-4 py-2">{job.title}</td>
                  <td className="border px-4 py-2">{job.company}</td>
                  <td className="border px-4 py-2">
                    {rowCategories.length > 0 ? rowCategories.join(", ") : job.category || "—"}
                  </td>
                  <td className="border px-4 py-2">{job.location}</td>
                  <td className="border px-4 py-2">{job.salary}</td>
                  <td className="border px-4 py-2">{job.job_type?.replace(/_/g, " ")}</td>
                  <td className="border px-4 py-2">{job.country}</td>
                  <td className="border px-4 py-2">{job.state}</td>
                  <td className="border px-4 py-2">{job.city}</td>
                  <td className="border px-4 py-2">{job.is_active ? "Yes" : "No"}</td>
                  <td className="border px-4 py-2">
                    {job.expires_at ? new Date(job.expires_at).toLocaleDateString() : "—"}
                  </td>
                  <td className="border px-4 py-2 space-x-2">
                    <button
                      onClick={() => setSelectedJob(job)}
                      className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(job.id)}
                      className="bg-red-600 text-white px-3 py-1 rounded hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}