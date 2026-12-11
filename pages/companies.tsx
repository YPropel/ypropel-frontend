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
  const [ownedCompanyIds, setOwnedCompanyIds] = useState<number[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [isSignedIn, setIsSignedIn] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const uid = getUserIdFromToken();
    setCurrentUserId(uid);

    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    setIsSignedIn(Boolean(token));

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

    const fetchOwnedCompanies = async () => {
      if (!token) return;
      try {
        const res = await apiFetch("/company-pools/my-company", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          const ids = new Set<number>();
          if (Array.isArray(data?.companies)) {
            data.companies.forEach((c: { id?: number }) => {
              if (c?.id) ids.add(Number(c.id));
            });
          }
          if (data?.company?.id) {
            ids.add(Number(data.company.id));
          }
          setOwnedCompanyIds(Array.from(ids));
        }
      } catch {
        // Fallback to owner ID fields on company records
      }
    };

    fetchCompanies();
    fetchOwnedCompanies();
  }, []);

  const isOwnCompany = (company: Company): boolean => {
    if (ownedCompanyIds.includes(Number(company.id))) {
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
  }, [companies, ownedCompanyIds, currentUserId]);

  return (
    <div className="container mx-auto p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-3xl font-bold">All Companies</h1>
        {isSignedIn && (
          <button
            type="button"
            onClick={() => router.push("/CreateCompany?role=employer")}
            className="px-4 py-2 bg-emerald-600 text-white font-semibold rounded hover:bg-emerald-700"
          >
            + Create Company Profile
          </button>
        )}
      </div>

      {error && <p className="text-red-500 mb-4">{error}</p>}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {sortedCompanies.map((company) => {
          const own = isOwnCompany(company);

          return (
            <div
              key={company.id}
              className={`border p-4 rounded shadow-sm bg-white ${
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
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-semibold">{company.name}</h2>
                {own && (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                    Owned
                  </span>
                )}
              </div>
              <p className="mt-1">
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
                  Company Profile/Posted Jobs
                </button>

                {own && (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/company-pools?companyId=${company.id}`)
                    }
                    className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
                  >
                    Open/Build Role Pipeline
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