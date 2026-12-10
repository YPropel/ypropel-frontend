import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiFetch } from "../apiClient";

const CompanyDetailsPage = () => {
  const [company, setCompany] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const rawCompanyId = router.query.companyId ?? router.query.id;
  const companyId = typeof rawCompanyId === "string" ? rawCompanyId : undefined;

  const [loggedInUserId, setLoggedInUserId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const userId = localStorage.getItem("userId");
      setLoggedInUserId(userId);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!companyId) return;

    const fetchCompanyDetails = async () => {
      try {
        const response = await apiFetch(`/companies/${companyId}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const companyData = await response.json();
          setCompany(companyData);
        } else {
          const errorData = await response.json();
          setError(errorData.error || "Failed to fetch company details");
        }
      } catch {
        setError("Something went wrong. Please try again later.");
      }
    };

    fetchCompanyDetails();
  }, [companyId]);

  const handleDeleteCompany = async () => {
    const token = localStorage.getItem("token");
    const targetId = company?.id || companyId;

    if (!token) {
      setError("User is not logged in.");
      return;
    }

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

  const handleAddJob = () => {
    const targetId = company?.id || companyId;
    if (!targetId) return;
    router.push(`/PostJob?companyId=${encodeURIComponent(String(targetId))}`);
  };

  if (error) {
    return <p className="p-6 text-red-500">{error}</p>;
  }

  if (!company) {
    return <p className="p-6">Loading...</p>;
  }

  const isOwner =
    loggedInUserId !== null && String(company.user_id) === String(loggedInUserId);

  return (
    <div className="container mx-auto p-6 space-y-4">
      <div className="flex items-center justify-between">
        <Link href="/companies" className="text-sm font-semibold text-blue-700 hover:underline">
          ← All Companies
        </Link>
        <Link
          href="/CreateCompany?role=employer"
          className="text-sm font-semibold text-emerald-700 hover:underline"
        >
          + Create Another Company
        </Link>
      </div>

      <h2 className="text-2xl font-bold">Company Profile</h2>
      <div className="space-y-4">
        <div>
          <strong>Company Name:</strong> {company.name}
        </div>
        <div>
          <strong>Description:</strong> {company.description}
        </div>
        <div>
          <strong>Location:</strong> {company.location}
        </div>
        <div>
          <strong>Industry:</strong> {company.industry}
        </div>
        {company.logo_url && (
          <div>
            <img src={company.logo_url} alt="Company Logo" className="max-w-[200px] h-auto" />
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleAddJob}
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
        >
          Add Job
        </button>

        {isOwner && (
          <button
            type="button"
            onClick={handleDeleteCompany}
            className="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600"
          >
            Delete Company
          </button>
        )}
      </div>
    </div>
  );
};

export default CompanyDetailsPage;