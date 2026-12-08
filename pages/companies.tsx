import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { apiFetch } from "../apiClient";

type Company = {
  id: number;
  name: string;
  industry: string;
  location: string;
  description: string;
  logo_url: string;
  user_id?: number;
  owner_id?: number;
  created_by?: number;
  owner_user_id?: number;
};

function getUserIdFromToken(): number | null {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem("token");
  if (!token) return null;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(window.atob(base64));
    const rawId = payload?.userId ?? payload?.id ?? payload?.sub;
    const parsed = Number(rawId);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

const CompaniesPage = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [ownedCompanyId, setOwnedCompanyId] = useState<number | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const uid = getUserIdFromToken();
    setCurrentUserId(uid);

    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;

    const fetchCompanies = async () => {
      try {
        const response = await apiFetch("/companies");
        if (response.ok) {
          const data = await response.json();
          setCompanies(Array.isArray(data) ? data : []);
        } else {
          const errorData = await response.json();
          setError(errorData.error || "Failed to load companies.");
        }
      } catch {
        setError("Something went wrong.");
      }
    };

    const fetchOwnedCompany = async () => {
      if (!token) return;
      try {
        const res = await apiFetch("/company-pools", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.company?.id) {
            setOwnedCompanyId(Number(data.company.id));
          }
        }
      } catch {
        // Fallback to owner ID fields on company records
      }
    };

    fetchCompanies();
    fetchOwnedCompany();
  }, []);

  const isOwnCompany = (company: Company): boolean => {
    if (ownedCompanyId !== null && Number(company.id) === ownedCompanyId) {
      return true;
    }
    const ownerField =
      company.user_id ??
      company.owner_id ??
      company.created_by ??
      company.owner_user_id;
    if (
      currentUserId !== null &&
      ownerField !== undefined &&
      Number(ownerField) === currentUserId
    ) {
      return true;
    }
    return false;
  };

  const sortedCompanies = useMemo(() => {
    return [...companies].sort((a, b) => {
      const aOwn = isOwnCompany(a) ? 0 : 1;
      const bOwn = isOwnCompany(b) ? 0 : 1;
      return aOwn - bOwn;
    });
  }, [companies, ownedCompanyId, currentUserId]);

  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">All Companies</h1>
      {error && <p className="text-red-500">{error}</p>}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {sortedCompanies.map((company) => {
          const own = isOwnCompany(company);

          return (
            <div
              key={company.id}
              className={`border p-4 rounded shadow-sm ${
                own ? "border-indigo-500 ring-1 ring-indigo-200" : ""
              }`}
            >
              {company.logo_url && (
                <img
                  src={company.logo_url}
                  alt={company.name}
                  className="h-20 mb-2 object-contain"
                />
              )}
              <h2 className="text-xl font-semibold">{company.name}</h2>
              <p>
                <strong>Industry:</strong> {company.industry}
              </p>
              <p>
                <strong>Location:</strong> {company.location}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => router.push(`/company/${company.id}`)}
                  className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
                >
                  View Profile
                </button>

                {own && (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/company-pools?companyId=${company.id}`)
                    }
                    className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
                  >
                    Open Role Pipeline
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default CompaniesPage;