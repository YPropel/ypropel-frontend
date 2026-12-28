/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiFetch } from "../../apiClient";
import Avatar from "../../components/Avatar";
import ChatWindow from "../../components/ChatWindow";

interface JobItem {
  id: number;
  title: string;
  description: string;
  category: string;
  categories?: string[] | string | null;
  company_id: number;
  location: string;
  requirements: string | null;
  apply_url: string | null;
  salary: string | null;
  job_type: string;
  country: string | null;
  state: string | null;
  city: string | null;
  plan_type: string;
  is_active: boolean;
  posted_at: string;
}

function getJobCategoriesList(job: Partial<JobItem>): string[] {
  if (Array.isArray(job.categories)) {
    const cleaned = job.categories
      .map((c) => String(c || "").trim())
      .filter(Boolean);
    if (cleaned.length > 0) return Array.from(new Set(cleaned));
  }
  if (typeof job.categories === "string" && job.categories.trim()) {
    const parsed = job.categories
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    if (parsed.length > 0) return Array.from(new Set(parsed));
  }
  if (job.category && String(job.category).trim()) {
    return String(job.category)
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
  }
  return [];
}

interface ApplicationItem {
  id: number;
  job_id: number;
  job_title?: string;
  user_id: number;
  company_id?: number;
  candidate_name?: string | null;
  candidate_email?: string | null;
  name?: string | null;
  email?: string | null;
  university?: string | null;
  major?: string | null;
  graduation_year?: string | number | null;
  photo_url?: string | null;
  resume_url: string;
  note?: string | null;
  status?: string | null;
  created_at: string;
}

type MemberProfile = {
  id: number;
  name: string;
  email?: string;
  tagline?: string;
  photo_url?: string;
  skills?: string;
  experience_level?: string;
  major?: string;
  major_other?: string | null;
  university?: string;
  graduation_year?: number | string | null;
  title?: string;
  company?: string;
  courses_completed?: string;
  volunteering_work?: string;
  projects_completed?: string;
  country?: string;
  state?: string;
  city?: string;
  open_to_opportunities?: boolean;
  pipeline_opt_in?: boolean;
  target_roles?: string[];
  target_role_other?: string | null;
  resume_url?: string | null;
};

const BEFORE_2015_VALUE = 2014;

function formatGraduationYear(year?: number | string | null) {
  if (!year) return null;
  return Number(year) === BEFORE_2015_VALUE ? "Before 2015" : String(year);
}

function getMemberTargetRoles(member: MemberProfile): string[] {
  const roles = Array.isArray(member.target_roles)
    ? member.target_roles.filter((r) => typeof r === "string" && r.trim() !== "")
    : [];
  const other =
    typeof member.target_role_other === "string" &&
    member.target_role_other.trim() !== ""
      ? [member.target_role_other.trim()]
      : [];
  return Array.from(new Set([...roles, ...other]));
}

function getUserIdFromToken(): string | null {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem("token");
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(window.atob(base64));
    const rawId = payload?.userId ?? payload?.id ?? payload?.sub;
    return rawId ? String(rawId) : null;
  } catch {
    return null;
  }
}

const CompanyDetailsPage = () => {
  const [company, setCompany] = useState<any | null>(null);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobMessage, setJobMessage] = useState<string | null>(null);
  const [isPremium, setIsPremium] = useState(false);
  const router = useRouter();

  const resolvedCompanyId =
    (router.query.companyId as string) ||
    (router.query.Id as string) ||
    (router.query.id as string);

  const [loggedInUserId, setLoggedInUserId] = useState<string | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);

  // Applicants modal state
  const [viewingApplicantsForJob, setViewingApplicantsForJob] =
    useState<JobItem | null>(null);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [loadingApplications, setLoadingApplications] = useState(false);
  const [applicationsError, setApplicationsError] = useState<string | null>(
    null
  );
  const [showAllCompanyApplicants, setShowAllCompanyApplicants] =
    useState(false);

  // Member Profile & Chat modal state (matching MembersDirectory)
  const [viewingMember, setViewingMember] = useState<MemberProfile | null>(
    null
  );
  const [loadingMemberId, setLoadingMemberId] = useState<number | null>(null);
  const [chatWithMember, setChatWithMember] = useState<MemberProfile | null>(
    null
  );

  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [editingJob, setEditingJob] = useState<JobItem | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editCategories, setEditCategories] = useState<string[]>([]);
  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    category: "",
    location: "Remote",
    requirements: "",
    applyUrl: "",
    salary: "",
    jobType: "entry_level",
    country: "",
    state: "",
    city: "",
    is_active: true,
  });

  useEffect(() => {
    apiFetch("/job-categories")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setAvailableCategories(
            data
              .map((cat: any) =>
                typeof cat === "string" ? cat : String(cat?.name || "")
              )
              .filter(Boolean)
          );
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      const userId = localStorage.getItem("userId") || getUserIdFromToken();
      setLoggedInUserId(userId);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!resolvedCompanyId) return;

    const fetchCompanyDetails = async () => {
      try {
        const response = await apiFetch(`/companies/${resolvedCompanyId}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const companyData = await response.json();
          setCompany(companyData);

          if (companyData?.id) {
            try {
              localStorage.setItem("companyId", String(companyData.id));
            } catch {
              // ignore localStorage errors
            }
          }
        } else {
          const errorData = await response.json();
          setError(errorData.error || "Failed to fetch company details");
        }
      } catch {
        setError(
          "Something went wrong in fetching company details. Please try again later."
        );
      }
    };

    fetchCompanyDetails();
  }, [resolvedCompanyId]);

  const loadJobs = async (compId: number, isOwner: boolean) => {
    setLoadingJobs(true);
    try {
      const token = localStorage.getItem("token");
      if (isOwner && token) {
        const res = await apiFetch(`/companies/${compId}/jobs`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setJobs(Array.isArray(data) ? data : []);
          return;
        }
      }

      const pubRes = await apiFetch("/jobs");
      if (pubRes.ok) {
        const allJobs = await pubRes.json();
        setJobs(
          Array.isArray(allJobs)
            ? allJobs.filter(
                (j: JobItem) => Number(j.company_id) === Number(compId)
              )
            : []
        );
      }
    } catch (err) {
      console.error("Error loading company jobs:", err);
    } finally {
      setLoadingJobs(false);
    }
  };

  useEffect(() => {
    if (!company?.id) return;
    const isOwner =
      loggedInUserId !== null &&
      String(company.user_id) === String(loggedInUserId);
    loadJobs(company.id, isOwner);
  }, [company, loggedInUserId]);

  useEffect(() => {
    const fetchUserPremiumStatus = async () => {
      const token = localStorage.getItem("token");
      if (!token) return;

      try {
        const response = await apiFetch("/users/me", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const userData = await response.json();
          setIsPremium(!!userData.is_company_premium);
        }
      } catch {
        // silently fail
      }
    };

    fetchUserPremiumStatus();
  }, []);

  const handleOpenApplicants = async (job: JobItem) => {
    const targetCompanyId = company?.id || resolvedCompanyId;
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;

    setViewingApplicantsForJob(job);
    setShowAllCompanyApplicants(false);
    setApplications([]);
    setApplicationsError(null);

    if (!targetCompanyId) {
      setApplicationsError("Missing company ID.");
      return;
    }
    if (!token) {
      setApplicationsError("Please sign in to view applicants.");
      return;
    }

    setLoadingApplications(true);
    try {
      const res = await apiFetch(
        `/companies/${targetCompanyId}/applications`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setApplicationsError(data.error || "Failed to load applicants.");
        return;
      }
      const list: ApplicationItem[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.applications)
        ? data.applications
        : [];
      setApplications(list);
    } catch {
      setApplicationsError("Network error loading applicants.");
    } finally {
      setLoadingApplications(false);
    }
  };

  const handleViewMemberProfile = async (app: ApplicationItem) => {
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;

    const fallbackMember: MemberProfile = {
      id: app.user_id,
      name: app.candidate_name || app.name || `Member #${app.user_id}`,
      email: app.candidate_email || app.email || undefined,
      university: app.university || undefined,
      major: app.major || undefined,
      graduation_year: app.graduation_year || undefined,
      photo_url: app.photo_url || undefined,
      resume_url: app.resume_url,
    };

    if (!token) {
      setViewingMember(fallbackMember);
      return;
    }

    setLoadingMemberId(app.user_id);
    try {
      const res = await apiFetch("/users", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const allUsers: MemberProfile[] = await res.json();
        const matched = Array.isArray(allUsers)
          ? allUsers.find((u) => Number(u.id) === Number(app.user_id))
          : null;
        if (matched) {
          setViewingMember({
            ...matched,
            email: fallbackMember.email,
            resume_url: matched.resume_url || app.resume_url,
          });
          return;
        }
      }
      setViewingMember(fallbackMember);
    } catch {
      setViewingMember(fallbackMember);
    } finally {
      setLoadingMemberId(null);
    }
  };

  const handleAddJob = () => {
    const targetId = company?.id || resolvedCompanyId;
    if (targetId) {
      try {
        localStorage.setItem("companyId", String(targetId));
      } catch {}
      router.push(`/PostJob?companyId=${encodeURIComponent(String(targetId))}`);
      return;
    }
    router.push("/PostJob");
  };

  const openEditJob = (job: JobItem) => {
    const initialCats = getJobCategoriesList(job);
    setEditingJob(job);
    setEditCategories(initialCats);
    setEditForm({
      title: job.title || "",
      description: job.description || "",
      category: initialCats[0] || job.category || "",
      location: job.location || "Remote",
      requirements: job.requirements || "",
      applyUrl: job.apply_url || "",
      salary: job.salary || "",
      jobType: job.job_type || "entry_level",
      country: job.country || "",
      state: job.state || "",
      city: job.city || "",
      is_active: job.is_active ?? true,
    });
  };

  const toggleEditCategory = (cat: string) => {
    setEditCategories((prev) => {
      const next = prev.includes(cat)
        ? prev.filter((item) => item !== cat)
        : [...prev, cat];
      setEditForm((form) => ({ ...form, category: next[0] || "" }));
      return next;
    });
  };

  const handleSaveJobEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob || !company) return;

    if (editCategories.length === 0 && !editForm.category.trim()) {
      alert("Please select at least one category.");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      alert("You must be logged in.");
      return;
    }

    const finalCategories =
      editCategories.length > 0
        ? editCategories
        : [editForm.category.trim()].filter(Boolean);

    setSavingEdit(true);
    setJobMessage(null);
    try {
      const res = await apiFetch(`/companies/jobs/${editingJob.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...editForm,
          category: finalCategories[0] || "",
          categories: finalCategories,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "Failed to update job.");
        return;
      }

      setEditingJob(null);
      setJobMessage("Role updated successfully.");
      await loadJobs(company.id, true);
    } catch {
      alert("Network error updating job.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteJob = async (job: JobItem) => {
    if (!window.confirm(`Delete "${job.title}"? This cannot be undone.`)) {
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      alert("You must be logged in.");
      return;
    }

    setJobMessage(null);
    try {
      const res = await apiFetch(`/companies/jobs/${job.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "Failed to delete job.");
        return;
      }

      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      setJobMessage(`Deleted "${job.title}".`);
    } catch {
      alert("Network error deleting job.");
    }
  };

  const handleDeleteCompany = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      setError("User is not logged in.");
      return;
    }

    const targetId = company?.id || resolvedCompanyId;
    if (!targetId) {
      setError("Company ID is missing.");
      return;
    }

    try {
      const response = await apiFetch("/companies/delete", {
        method: "DELETE",
        body: JSON.stringify({ companyId: targetId }),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        try {
          if (localStorage.getItem("companyId") === String(targetId)) {
            localStorage.removeItem("companyId");
          }
        } catch {}
        alert("Company deleted successfully");
        router.push("/companies");
      } else {
        const errorData = await response.json();
        setError(errorData.error || "Failed to delete company");
      }
    } catch {
      setError("Something went wrong. Please try again later.");
    }
  };

  const handleCancelSubscription = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      alert("You must be logged in to cancel subscription.");
      return;
    }

    setCancelLoading(true);
    try {
      const response = await apiFetch("/payment/cancel-subscription", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      if (response.ok) {
        alert(
          "Subscription canceled successfully. You will lose premium access."
        );
        setIsPremium(false);
      } else {
        const errorData = await response.json();
        alert(errorData.error || "Failed to cancel subscription.");
      }
    } catch {
      alert("Error canceling subscription. Please try again later.");
    } finally {
      setCancelLoading(false);
    }
  };

  if (error) return <p className="p-6 text-red-500">{error}</p>;
  if (!company) return <p className="p-6">Loading...</p>;

  const userOwnsCompany =
    loggedInUserId !== null &&
    String(company.user_id) === String(loggedInUserId);

  const visibleApplications =
    viewingApplicantsForJob && !showAllCompanyApplicants
      ? applications.filter(
          (app) => Number(app.job_id) === Number(viewingApplicantsForJob.id)
        )
      : applications;

  const categoryChoices = Array.from(
    new Set([...availableCategories, ...editCategories])
  );

  return (
    <div className="container mx-auto max-w-5xl p-6 space-y-8">
      <div className="flex items-center justify-between">
        <Link
          href="/companies"
          className="text-sm font-semibold text-blue-900 hover:underline"
        >
          ← All Companies
        </Link>
        {userOwnsCompany && (
          <Link
            href="/CreateCompany?role=employer"
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            + Create Another Company
          </Link>
        )}
      </div>

      {/* Company Profile Card */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
        <div>
          <strong>Company Name:</strong> {company.name}
        </div>
        <div>
          <strong>About:</strong> {company.description}
        </div>
        <div>
          <strong>Location:</strong> {company.location}
        </div>
        <div>
          <strong>Industry:</strong> {company.industry}
        </div>
        {company.logo_url && (
          <div>
            <img
              src={company.logo_url}
              alt="Company Logo"
              className="mt-2"
              style={{ maxWidth: "200px", height: "auto" }}
            />
          </div>
        )}

        {userOwnsCompany && (
          <div className="pt-4 border-t flex flex-wrap gap-3">
            <button
              onClick={handleAddJob}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              + Add Job
            </button>

            <Link
              href={`/pipeline?companyId=${company.id}`}
              className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950"
            >
              Build Your Company Open Pipeline Candidates Pool
            </Link>

            <Link
              href={`/company-pools?companyId=${company.id}`}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Saved Candidates
            </Link>

            <button
              onClick={handleDeleteCompany}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              Delete Company
            </button>

            {isPremium && (
              <button
                onClick={handleCancelSubscription}
                disabled={cancelLoading}
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${
                  cancelLoading
                    ? "bg-gray-400 cursor-not-allowed"
                    : "bg-yellow-600 hover:bg-yellow-700"
                }`}
                title="Cancel your premium subscription"
              >
                {cancelLoading
                  ? "Cancelling..."
                  : "Cancel Premium Subscription"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Posted Open Roles Section */}
      <div
        id="posted-jobs"
        className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-blue-900">
              Posted Open Roles ({jobs.length})
            </h2>
            <p className="text-sm text-gray-500">
              {userOwnsCompany
                ? "View, add, edit, or delete your company's open roles on YPropel."
                : `Current opportunities at ${company.name}.`}
            </p>
          </div>

          {userOwnsCompany && (
            <button
              onClick={handleAddJob}
              className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950"
            >
              + Post New Role
            </button>
          )}
        </div>

        {jobMessage && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
            {jobMessage}
          </div>
        )}

        {loadingJobs ? (
          <p className="text-sm text-gray-500">Loading open roles...</p>
        ) : jobs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
            <p className="text-sm text-gray-600">No open roles posted yet.</p>
            {userOwnsCompany && (
              <button
                onClick={handleAddJob}
                className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                + Post Your First Role
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {jobs.map((job) => {
              const jobCategories = getJobCategoriesList(job);
              return (
                <div
                  key={job.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-blue-900">{job.title}</h3>
                      {userOwnsCompany && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            job.is_active
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-gray-200 text-gray-700"
                          }`}
                        >
                          {job.is_active ? "Active" : "Inactive"}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-600 flex flex-wrap gap-3">
                      {jobCategories.length > 0 && (
                        <span>{jobCategories.join(", ")}</span>
                      )}
                      <span>• {job.location}</span>
                      {job.job_type && (
                        <span>• {job.job_type.replace("_", " ")}</span>
                      )}
                      {job.salary && <span>• {job.salary}</span>}
                      {[job.city, job.state, job.country].filter(Boolean).length >
                        0 && (
                        <span>
                          •{" "}
                          {[job.city, job.state, job.country]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={`/jobs/${job.id}`}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      View
                    </Link>

                    {userOwnsCompany && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenApplicants(job)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          View Applicants
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditJob(job)}
                          className="rounded-lg border border-blue-900 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteJob(job)}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* View Applicants Modal */}
      {viewingApplicantsForJob && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setViewingApplicantsForJob(null)}
        >
          <div
            className="mx-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto overflow-x-hidden rounded-xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b pb-3">
              <div>
                <h3 className="text-lg font-bold text-blue-900">
                  Applicants — {viewingApplicantsForJob.title}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {company.name} Easy Apply submissions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingApplicantsForJob(null)}
                className="text-2xl font-bold text-gray-400 hover:text-gray-700 leading-none"
              >
                &times;
              </button>
            </div>

            {applications.length > 0 && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-600">
                  Showing <strong>{visibleApplications.length}</strong>{" "}
                  {showAllCompanyApplicants
                    ? "total company applicants"
                    : "applicant(s) for this role"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllCompanyApplicants((prev) => !prev)}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  {showAllCompanyApplicants
                    ? "Filter to This Role Only"
                    : `Show All Company Applicants (${applications.length})`}
                </button>
              </div>
            )}

            {loadingApplications ? (
              <p className="py-6 text-sm text-gray-500">
                Loading applicants...
              </p>
            ) : applicationsError ? (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {applicationsError}
              </p>
            ) : visibleApplications.length === 0 ? (
              <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-600">
                No Easy Apply applications received for this role yet.
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {visibleApplications.map((app) => {
                  const displayName =
                    app.candidate_name || app.name || `Member #${app.user_id}`;
                  const displayEmail = app.candidate_email || app.email;
                  const eduParts = [
                    app.university,
                    app.major,
                    app.graduation_year
                      ? `Class of ${formatGraduationYear(app.graduation_year)}`
                      : null,
                  ].filter(Boolean);

                  return (
                    <div
                      key={app.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 text-sm">
                        <Avatar
                          name={displayName}
                          photoUrl={app.photo_url || undefined}
                          size={44}
                        />

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-gray-900">
                              {displayName}
                            </span>
                            {displayEmail && (
                              <span className="text-xs text-gray-500">
                                • {displayEmail}
                              </span>
                            )}
                            {app.status && (
                              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">
                                {app.status}
                              </span>
                            )}
                          </div>

                          {showAllCompanyApplicants && app.job_title && (
                            <p className="text-xs font-medium text-blue-900">
                              Role: {app.job_title}
                            </p>
                          )}

                          {eduParts.length > 0 && (
                            <p className="text-xs text-gray-600">
                              {eduParts.join(" • ")}
                            </p>
                          )}

                          {app.note && (
                            <p className="mt-1 rounded-lg bg-gray-50 p-2.5 text-xs text-gray-700">
                              <strong>Note:</strong> {app.note}
                            </p>
                          )}

                          {app.created_at && (
                            <p className="text-xs text-gray-400">
                              Applied{" "}
                              {new Date(app.created_at).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleViewMemberProfile(app)}
                          disabled={loadingMemberId === app.user_id}
                          className="rounded-lg border border-blue-900 px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50 disabled:opacity-50"
                        >
                          {loadingMemberId === app.user_id
                            ? "Loading..."
                            : "View Profile"}
                        </button>

                        {app.resume_url ? (
                          <a
                            href={app.resume_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            View Resume
                          </a>
                        ) : (
                          <span className="text-xs text-gray-400">
                            No resume link
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Read-only Member Profile Modal (matching MembersDirectory) */}
      {viewingMember && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4"
          onClick={() => setViewingMember(null)}
        >
          <div
            className="bg-white p-6 rounded-lg shadow-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setViewingMember(null)}
              className="absolute top-3 right-4 text-gray-500 hover:text-gray-800 text-2xl font-bold"
              aria-label="Close profile"
            >
              &times;
            </button>

            {/* Header: Avatar, Name, Title, Experience & Opportunity Status */}
            <div className="flex items-start gap-4 border-b pb-4 mb-4">
              <Avatar
                name={viewingMember.name}
                photoUrl={viewingMember.photo_url}
                size={80}
              />
              <div className="flex-grow">
                <h2 className="text-2xl font-bold text-[#001f3f]">
                  {viewingMember.name}
                </h2>
                {viewingMember.title && (
                  <p className="text-base font-medium text-gray-700">
                    {viewingMember.title}
                  </p>
                )}
                {viewingMember.tagline && (
                  <p className="text-sm text-gray-600 mt-0.5">
                    {viewingMember.tagline}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 mt-2">
                  {viewingMember.experience_level && (
                    <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                      {viewingMember.experience_level}
                    </span>
                  )}
                  {viewingMember.open_to_opportunities !== false && (
                    <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-green-100 text-green-800">
                      Open to Opportunities
                    </span>
                  )}
                  {viewingMember.pipeline_opt_in !== false && (
                    <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800">
                      Active in Company Pipelines
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Target Roles / Job Categories */}
            <div className="mb-4 pb-4 border-b">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                Target Roles &amp; Pipeline Interests
              </h3>
              {getMemberTargetRoles(viewingMember).length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {getMemberTargetRoles(viewingMember).map((role) => (
                    <span
                      key={role}
                      className="px-2.5 py-1 text-xs font-medium rounded-full bg-blue-50 text-blue-800 border border-blue-200"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">
                  No target roles specified yet.
                </p>
              )}
            </div>

            {/* Overview Grid: Education, Work & Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-gray-800 mb-4 pb-4 border-b">
              <div>
                <span className="block text-xs font-semibold text-gray-500">
                  University
                </span>
                <span>{viewingMember.university || "Not provided"}</span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-gray-500">
                  Graduation Year
                </span>
                <span>
                  {formatGraduationYear(viewingMember.graduation_year) ||
                    "Not provided"}
                </span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-gray-500">
                  Major
                </span>
                <span>
                  {viewingMember.major_other ||
                    viewingMember.major ||
                    "Not provided"}
                </span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-gray-500">
                  Experience Level
                </span>
                <span>{viewingMember.experience_level || "Not provided"}</span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-gray-500">
                  Current / Past Company
                </span>
                <span>{viewingMember.company || "Not provided"}</span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-gray-500">
                  Location
                </span>
                <span>
                  {[viewingMember.city, viewingMember.state, viewingMember.country]
                    .filter(Boolean)
                    .join(", ") || "Not provided"}
                </span>
              </div>
            </div>

            {/* Detailed Sections: Skills, Courses, Projects, Volunteering */}
            <div className="space-y-4 text-sm text-gray-800">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Skills
                </h3>
                <p className="mt-1 whitespace-pre-line text-gray-700">
                  {viewingMember.skills && viewingMember.skills.trim() !== ""
                    ? viewingMember.skills
                    : "Not provided"}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Courses Completed
                </h3>
                <p className="mt-1 whitespace-pre-line text-gray-700">
                  {viewingMember.courses_completed &&
                  viewingMember.courses_completed.trim() !== ""
                    ? viewingMember.courses_completed
                    : "Not provided"}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Projects Completed
                </h3>
                <p className="mt-1 whitespace-pre-line text-gray-700">
                  {viewingMember.projects_completed &&
                  viewingMember.projects_completed.trim() !== ""
                    ? viewingMember.projects_completed
                    : "Not provided"}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Volunteering Work
                </h3>
                <p className="mt-1 whitespace-pre-line text-gray-700">
                  {viewingMember.volunteering_work &&
                  viewingMember.volunteering_work.trim() !== ""
                    ? viewingMember.volunteering_work
                    : "Not provided"}
                </p>
              </div>

              {viewingMember.resume_url && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Resume
                  </h3>
                  <a
                    href={viewingMember.resume_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block mt-1 text-blue-600 hover:underline font-medium"
                  >
                    View / Download Resume
                  </a>
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="mt-6 pt-4 border-t flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  const target = viewingMember;
                  setViewingMember(null);
                  setChatWithMember(target);
                }}
                className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 text-sm font-medium"
              >
                Send Message
              </button>
              <button
                type="button"
                onClick={() => setViewingMember(null)}
                className="border border-gray-300 text-gray-700 px-4 py-2 rounded hover:bg-gray-100 text-sm font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chat Modal */}
      {chatWithMember && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4"
          onClick={() => setChatWithMember(null)}
        >
          <div
            className="bg-white p-6 rounded shadow-lg w-11/12 max-w-3xl max-h-[80vh] overflow-auto relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setChatWithMember(null)}
              className="absolute top-2 right-2 text-gray-500 hover:text-gray-700 text-2xl font-bold"
              aria-label="Close chat"
            >
              &times;
            </button>
            <ChatWindow otherUserId={chatWithMember.id} />
          </div>
        </div>
      )}

      {/* Edit Job Modal */}
      {editingJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setEditingJob(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-bold text-blue-900">
                Edit Role: {editingJob.title}
              </h3>
              <button
                type="button"
                onClick={() => setEditingJob(null)}
                className="text-2xl font-bold text-gray-400 hover:text-gray-700"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveJobEdit} className="mt-4 space-y-4 text-sm">
              <div>
                <label className="block font-medium text-gray-700">
                  Role Title *
                </label>
                <input
                  type="text"
                  required
                  value={editForm.title}
                  onChange={(e) =>
                    setEditForm({ ...editForm, title: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block font-medium text-gray-700">
                      Categories *
                    </label>
                    {editCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditCategories([]);
                          setEditForm((prev) => ({ ...prev, category: "" }));
                        }}
                        className="text-xs text-blue-700 hover:underline"
                      >
                        Clear ({editCategories.length})
                      </button>
                    )}
                  </div>

                  <div className="mt-1 max-h-36 overflow-y-auto rounded-lg border border-gray-300 bg-white p-2 space-y-1.5">
                    {categoryChoices.length > 0 ? (
                      categoryChoices.map((cat) => (
                        <label
                          key={cat}
                          className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={editCategories.includes(cat)}
                            onChange={() => toggleEditCategory(cat)}
                            className="h-3.5 w-3.5"
                          />
                          <span>{cat}</span>
                        </label>
                      ))
                    ) : (
                      <input
                        type="text"
                        required
                        value={editForm.category}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditForm({ ...editForm, category: val });
                          setEditCategories(val.trim() ? [val.trim()] : []);
                        }}
                        placeholder="Category"
                        className="w-full rounded border border-gray-300 px-2.5 py-1.5"
                      />
                    )}
                  </div>

                  {editCategories.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {editCategories.map((cat) => (
                        <span
                          key={cat}
                          className="inline-flex items-center gap-1 rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-medium text-blue-900"
                        >
                          {cat}
                          <button
                            type="button"
                            onClick={() => toggleEditCategory(cat)}
                            aria-label={`Remove ${cat}`}
                            className="text-blue-700 hover:text-blue-950 font-bold"
                          >
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-gray-700">
                    Job Type *
                  </label>
                  <select
                    value={editForm.jobType}
                    onChange={(e) =>
                      setEditForm({ ...editForm, jobType: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  >
                    <option value="entry_level">Entry Level</option>
                    <option value="internship">Internship</option>
                    <option value="hourly">Hourly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-gray-700">
                    Work Mode *
                  </label>
                  <select
                    value={editForm.location}
                    onChange={(e) =>
                      setEditForm({ ...editForm, location: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  >
                    <option value="Remote">Remote</option>
                    <option value="Onsite">Onsite</option>
                    <option value="Hybrid">Hybrid</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-gray-700">Salary</label>
                  <input
                    type="text"
                    value={editForm.salary}
                    onChange={(e) =>
                      setEditForm({ ...editForm, salary: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block font-medium text-gray-700">
                    Country
                  </label>
                  <input
                    type="text"
                    value={editForm.country}
                    onChange={(e) =>
                      setEditForm({ ...editForm, country: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700">State</label>
                  <input
                    type="text"
                    value={editForm.state}
                    onChange={(e) =>
                      setEditForm({ ...editForm, state: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700">City</label>
                  <input
                    type="text"
                    value={editForm.city}
                    onChange={(e) =>
                      setEditForm({ ...editForm, city: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-gray-700">
                  Apply URL (Optional)
                </label>
                <input
                  type="url"
                  value={editForm.applyUrl}
                  onChange={(e) =>
                    setEditForm({ ...editForm, applyUrl: e.target.value })
                  }
                  placeholder="Leave blank to use YPropel Easy Apply"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="edit_is_active"
                  type="checkbox"
                  checked={editForm.is_active}
                  onChange={(e) =>
                    setEditForm({ ...editForm, is_active: e.target.checked })
                  }
                />
                <label htmlFor="edit_is_active" className="text-gray-700">
                  Active listing (visible to candidates)
                </label>
              </div>

              <div>
                <label className="block font-medium text-gray-700">
                  Description *
                </label>
                <textarea
                  required
                  rows={4}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({ ...editForm, description: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-medium text-gray-700">
                  Requirements
                </label>
                <textarea
                  rows={3}
                  value={editForm.requirements}
                  onChange={(e) =>
                    setEditForm({ ...editForm, requirements: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setEditingJob(null)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CompanyDetailsPage;