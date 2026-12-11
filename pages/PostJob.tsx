import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { apiFetch } from "../apiClient";
import { useRouter } from "next/router";

const JOB_TYPES = [
  { label: "Internship", value: "internship" },
  { label: "Entry Level", value: "entry_level" },
  { label: "Hourly", value: "hourly" },
];

const LOCATION_OPTIONS = ["Remote", "Onsite", "Hybrid"];

type Country = { name: string };
type State = { name: string; abbreviation: string };
type City = { name: string };
type CompanyOption = { id: number; name: string };

const PostJob = () => {
  const router = useRouter();
  const hasProcessedReturnRef = useRef(false);

  const [companyId, setCompanyId] = useState<string | null>(null);
  const [userCompanies, setUserCompanies] = useState<CompanyOption[]>([]);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("Remote");
  const [requirements, setRequirements] = useState("");
  const [applyUrl, setApplyUrl] = useState("");
  const [salary, setSalary] = useState("");
  const [jobType, setJobType] = useState("entry_level");
  const [country, setCountry] = useState("");
  const [state, setState] = useState("");
  const [city, setCity] = useState("");
  const [planType, setPlanType] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isFinalizingPayment, setIsFinalizingPayment] = useState(false);
  const [jobs, setJobs] = useState<any[]>([]);

  const [categories, setCategories] = useState<string[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [states, setStates] = useState<State[]>([]);
  const [cities, setCities] = useState<City[]>([]);

  // Load user's companies so employers with multiple companies can switch between them
  useEffect(() => {
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) return;

    apiFetch("/company-pools/my-company", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const list: CompanyOption[] = Array.isArray(data?.companies)
          ? data.companies
          : data?.company
          ? [data.company]
          : [];
        setUserCompanies(list);
      })
      .catch(() => {});
  }, []);

  // Pick companyId from URL first, then localStorage, then first owned company
  useEffect(() => {
    const qId = router.query.companyId;
    if (typeof qId === "string" && qId.trim()) {
      setCompanyId(qId.trim());
      localStorage.setItem("companyId", qId.trim());
      setError(null);
      return;
    }

    const storedCompanyId = localStorage.getItem("companyId");
    if (storedCompanyId) {
      setCompanyId(storedCompanyId);
      setError(null);
      return;
    }

    if (userCompanies.length > 0) {
      const firstId = String(userCompanies[0].id);
      setCompanyId(firstId);
      localStorage.setItem("companyId", firstId);
      setError(null);
      return;
    }

    if (router.isReady && router.query.payment !== "success") {
      setError("Company ID is required. Please select or create a company profile first.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.companyId, router.query.payment, userCompanies]);

  const handleCompanySelect = (nextId: string) => {
    setCompanyId(nextId);
    setError(null);
    if (nextId) {
      try {
        localStorage.setItem("companyId", nextId);
      } catch {}
    }
  };

  // Auto-publish pendingJobPost after returning from Stripe $75 checkout
  useEffect(() => {
    if (!router.isReady || hasProcessedReturnRef.current) return;

    const payment =
      typeof router.query.payment === "string" ? router.query.payment : null;
    const sessionId =
      typeof router.query.session_id === "string"
        ? router.query.session_id
        : typeof router.query.sessionId === "string"
        ? router.query.sessionId
        : null;

    if (payment === "cancelled" || payment === "canceled") {
      hasProcessedReturnRef.current = true;
      localStorage.removeItem("pendingJobPost");
      sessionStorage.removeItem("pendingJobPost");
      setError("Payment was canceled. Your job draft was not published.");
      router.replace("/PostJob", undefined, { shallow: true });
      return;
    }

    if (payment !== "success" || !sessionId) return;

    const rawPending =
      localStorage.getItem("pendingJobPost") ||
      sessionStorage.getItem("pendingJobPost");

    if (!rawPending) {
      hasProcessedReturnRef.current = true;
      router.replace("/PostJob", undefined, { shallow: true });
      return;
    }

    hasProcessedReturnRef.current = true;

    const finalizePaidJobPost = async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        setError("Session expired. Please log in again and continue.");
        return;
      }

      let pendingJob: Record<string, any>;
      try {
        pendingJob = JSON.parse(rawPending);
      } catch {
        localStorage.removeItem("pendingJobPost");
        sessionStorage.removeItem("pendingJobPost");
        setError("Saved job details could not be restored.");
        return;
      }

      setIsFinalizingPayment(true);
      setError(null);

      try {
        const selectedCid =
          pendingJob.companyId ||
          pendingJob.company_id ||
          companyId ||
          localStorage.getItem("companyId") ||
          undefined;

        const response = await apiFetch("/companies/post-job", {
          method: "POST",
          body: JSON.stringify({
            ...pendingJob,
            companyId: selectedCid,
            planType: "pay_per_post",
            sessionId,
          }),
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const responseData = await response.json();

        if (!response.ok) {
          setError(
            responseData.error ||
              "Payment succeeded, but publishing the job failed. Please contact support."
          );
          return;
        }

        localStorage.removeItem("pendingJobPost");
        sessionStorage.removeItem("pendingJobPost");

        const cid = String(responseData.companyId || selectedCid || "");
        if (cid) {
          setCompanyId(cid);
          localStorage.setItem("companyId", cid);

          const refreshed = await apiFetch(`/companies/${cid}/jobs`, {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          });
          if (refreshed.ok) {
            const updated = await refreshed.json();
            setJobs(Array.isArray(updated) ? updated : []);
          }
        }

        setSuccessMessage(
          "Payment confirmed! Your Single Post ($75) is now live for 30 days."
        );
      } catch {
        setError("Something went wrong finalizing your paid job post.");
      } finally {
        setIsFinalizingPayment(false);
        router.replace("/PostJob", undefined, { shallow: true });
      }
    };

    finalizePaidJobPost();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.payment, router.query.session_id, router.query.sessionId]);

  useEffect(() => {
    if (planType === "subscription") {
      router.push("/subscription");
    }
  }, [planType, router]);

  useEffect(() => {
    async function fetchCategories() {
      try {
        const res = await apiFetch("/job-categories");
        if (!res.ok) throw new Error("Failed to fetch categories");
        const data = await res.json();
        setCategories(
          Array.isArray(data)
            ? data.map((cat: { name: string }) => cat.name).filter(Boolean)
            : []
        );
      } catch (err) {
        console.error("Failed to load job categories:", err);
        setCategories([]);
      }
    }
    fetchCategories();
  }, []);

  useEffect(() => {
    const fetchJobs = async () => {
      if (!companyId) return;
      const token = localStorage.getItem("token");
      if (!token) {
        setError("User is not logged in.");
        return;
      }
      try {
        const response = await apiFetch(`/companies/${companyId}/jobs`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.ok) {
          const jobData = await response.json();
          setJobs(Array.isArray(jobData) ? jobData : []);
        } else {
          const errorData = await response.json();
          setError(errorData.error || "Failed to fetch jobs.");
        }
      } catch {
        setError("Failed to fetch jobs. Please try again later.");
      }
    };

    fetchJobs();
  }, [companyId]);

  useEffect(() => {
    apiFetch("/countries")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setCountries(
            data.map((c: any) => ({ name: typeof c === "string" ? c : c?.name }))
          );
        }
      })
      .catch(() => setError("Failed to load countries."));
  }, []);

  useEffect(() => {
    if (!country) return;
    if (country === "USA" || country === "United States") {
      apiFetch("/us-states")
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) setStates(data);
        })
        .catch(() => setStates([]));
    } else {
      setStates([]);
      setState("");
      setCity("");
    }
  }, [country]);

  useEffect(() => {
    if (!state || !(country === "USA" || country === "United States")) {
      setCities([]);
      setCity("");
      return;
    }
    apiFetch(`/us-cities?state=${encodeURIComponent(state)}`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setCities(data.map((n: string) => ({ name: n })));
      })
      .catch(() => setCities([]));
  }, [state, country]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const token = localStorage.getItem("token");
    if (!token) {
      setError("User is not logged in.");
      return;
    }

    if (
      !title ||
      !description ||
      !category ||
      !location ||
      !country ||
      !state ||
      !city ||
      !jobType ||
      !planType
    ) {
      setError("All required fields must be filled.");
      return;
    }

    if (planType === "subscription") {
      router.push("/subscription");
      return;
    }

    const activeCompanyId =
      companyId ||
      (userCompanies.length > 0 ? String(userCompanies[0].id) : undefined);

    const jobData = {
      companyId: activeCompanyId,
      title,
      description,
      category,
      location,
      requirements,
      applyUrl: applyUrl.trim(),
      salary,
      jobType,
      country,
      state,
      city,
      planType,
    };

    if (planType === "pay_per_post") {
      try {
        localStorage.setItem("pendingJobPost", JSON.stringify(jobData));

        const response = await apiFetch("/payment/create-checkout-session", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ planType: "pay_per_post", jobData }),
        });

        if (response.ok) {
          const { url } = await response.json();
          if (url) {
            window.location.href = url;
            return;
          } else {
            localStorage.removeItem("pendingJobPost");
            setError("Failed to start payment session.");
          }
        } else {
          localStorage.removeItem("pendingJobPost");
          const errorData = await response.json();
          setError(errorData.error || "Failed to start pay-per-post checkout.");
        }
      } catch {
        localStorage.removeItem("pendingJobPost");
        setError("Something went wrong. Please try again later.");
      }

      return;
    }

    try {
      const response = await apiFetch("/companies/post-job", {
        method: "POST",
        body: JSON.stringify(jobData),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const responseData = await response.json();

        const cid = String(responseData.companyId || activeCompanyId || "");
        if (cid) {
          setCompanyId(cid);
          localStorage.setItem("companyId", cid);

          const refreshed = await apiFetch(`/companies/${cid}/jobs`, {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          });
          if (refreshed.ok) {
            const updated = await refreshed.json();
            setJobs(Array.isArray(updated) ? updated : []);
          }
        }

        setTitle("");
        setDescription("");
        setCategory("");
        setLocation("Remote");
        setRequirements("");
        setApplyUrl("");
        setSalary("");
        setJobType("entry_level");
        setCountry("");
        setState("");
        setCity("");
        setPlanType("");
        setSuccessMessage("Job posted successfully!");
      } else {
        const errorData = await response.json();
        setError(errorData.error || "Failed to post job");
      }
    } catch {
      setError("Something went wrong. Please try again later.");
    }
  };

  const handleDelete = async (jobId: string | number) => {
    const token = localStorage.getItem("token");
    if (!token) {
      setError("User is not logged in.");
      return;
    }
    try {
      const response = await apiFetch(`/companies/jobs/${jobId}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        setJobs((cur) => cur.filter((j) => String(j.id) !== String(jobId)));
      } else {
        const errorData = await response.json();
        setError(errorData.error || "Failed to delete job");
      }
    } catch {
      setError("Something went wrong. Please try again later.");
    }
  };

  return (
    <div className="container mx-auto p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Post a Job</h2>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/companies" className="text-blue-700 hover:underline">
            All Companies
          </Link>
          <Link
            href="/CreateCompany?role=employer"
            className="text-emerald-700 font-semibold hover:underline"
          >
            + Create Another Company
          </Link>
        </div>
      </div>

      {isFinalizingPayment && (
        <p className="text-blue-600 mt-2 font-medium">
          Confirming your $75 payment and publishing your job post...
        </p>
      )}
      {successMessage && (
        <p className="text-green-600 mt-2 font-medium">{successMessage}</p>
      )}
      {error && <p className="text-red-500 mt-2">{error}</p>}

      <form onSubmit={handleSubmit} className="space-y-4 mt-4">
        {userCompanies.length > 0 && (
          <div>
            <label className="block font-medium">Posting For Company</label>
            <select
              className="w-full p-2 border border-gray-300 bg-white"
              value={companyId || ""}
              onChange={(e) => handleCompanySelect(e.target.value)}
            >
              {userCompanies.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block">Job Title</label>
          <input
            type="text"
            className="w-full p-2 border border-gray-300"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div>
          <label className="block">Description</label>
          <textarea
            className="w-full p-2 border border-gray-300"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>

        <div>
          <label className="block">Category</label>
          <select
            className="w-full p-2 border border-gray-300 bg-white"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            required
          >
            <option value="">Select a category</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block">Location</label>
          <select
            className="w-full p-2 border border-gray-300"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            required
          >
            {LOCATION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block">Country</label>
          <select
            className="w-full p-2 border border-gray-300"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            required
          >
            <option value="">Select a country</option>
            {countries.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block">State</label>
          <select
            className="w-full p-2 border border-gray-300"
            value={state}
            onChange={(e) => setState(e.target.value)}
            required
          >
            <option value="">Select a state</option>
            {states.map((s) => (
              <option key={s.abbreviation} value={s.abbreviation}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block">City</label>
          <select
            className="w-full p-2 border border-gray-300"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            required
          >
            <option value="">Select a city</option>
            {cities.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block">Requirements</label>
          <textarea
            className="w-full p-2 border border-gray-300"
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
          />
        </div>

        <div>
          <label className="block">
            Apply URL{" "}
            <span className="text-xs text-gray-500">
              (Optional — leave blank to enable Easy Apply on YPropel)
            </span>
          </label>
          <input
            type="url"
            placeholder="https://... (optional)"
            className="w-full p-2 border border-gray-300"
            value={applyUrl}
            onChange={(e) => setApplyUrl(e.target.value)}
          />
        </div>

        <div>
          <label className="block">Salary</label>
          <input
            type="text"
            className="w-full p-2 border border-gray-300"
            value={salary}
            onChange={(e) => setSalary(e.target.value)}
          />
        </div>

        <div>
          <label className="block">Job Type</label>
          <select
            className="w-full p-2 border border-gray-300"
            value={jobType}
            onChange={(e) => setJobType(e.target.value)}
            required
          >
            {JOB_TYPES.map((jt) => (
              <option key={jt.value} value={jt.value}>
                {jt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block">Job Plan</label>
          <select
            className="w-full p-2 border border-gray-300"
            value={planType}
            onChange={(e) => setPlanType(e.target.value)}
            required
          >
            <option value="">Select a Plan</option>
            <option value="free">
              Free ($0 — 1 active post, up to 4 candidates per pool)
            </option>
            <option value="pay_per_post">
              Single Post ($75 — 1 featured post for 30 days, up to 4 candidates per pool)
            </option>
            <option value="subscription">
              Pipeline &amp; Recruiting Plan ($249/mo — Unlimited active posts &amp; candidates)
            </option>
          </select>
        </div>

        <button
          type="submit"
          disabled={isFinalizingPayment}
          className="px-4 py-2 bg-blue-500 text-white disabled:opacity-50"
        >
          {planType === "pay_per_post" ? "Continue to $75 Checkout" : "Post Job"}
        </button>
      </form>

      <div className="mt-8">
        <h2 className="text-2xl font-bold">Posted Jobs</h2>
        {jobs.length > 0 ? (
          <ul>
            {jobs.map((job) => (
              <li key={job.id} className="py-2 border-b">
                <h3 className="text-lg font-semibold">{job.title}</h3>
                <p><strong>Description:</strong> {job.description}</p>
                <p><strong>Category:</strong> {job.category}</p>
                <p><strong>Location:</strong> {job.location}</p>
                <p><strong>Job Type:</strong> {job.job_type}</p>
                <p><strong>Salary:</strong> {job.salary}</p>
                <p><strong>Requirements:</strong> {job.requirements}</p>
                <p>
                  <strong>Apply URL:</strong>{" "}
                  {job.apply_url ? (
                    <a href={job.apply_url} target="_blank" rel="noopener noreferrer">
                      {job.apply_url}
                    </a>
                  ) : (
                    <span>None (YPropel Easy Apply)</span>
                  )}
                </p>
                <p>
                  <strong>Expiration Date:</strong>{" "}
                  {job.expires_at ? new Date(job.expires_at).toLocaleString() : "No expiration"}
                </p>
                <p><strong>Active:</strong> {job.is_active ? "Yes" : "No"}</p>

                <button
                  onClick={() => handleDelete(job.id)}
                  className="bg-red-500 text-white py-1 px-3 rounded mt-2"
                >
                  Delete Job
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>No jobs available for this company.</p>
        )}
      </div>
    </div>
  );
};

export default PostJob;