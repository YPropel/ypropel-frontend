/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { apiFetch } from "../apiClient";

const CreateCompany = () => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [industry, setIndustry] = useState("");
  const [email, setEmail] = useState("");

  const [logo, setLogo] = useState<File | null>(null);
  const [logoUrl, setLogoUrl] = useState("");

  const [banner, setBanner] = useState<File | null>(null);
  const [bannerUrl, setBannerUrl] = useState("");

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [companyExists, setCompanyExists] = useState(false);

  // Quick inline employer sign-in / sign-up state when not yet logged in
  const [authMode, setAuthMode] = useState<"signup" | "login">("signup");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    setIsAuthenticated(Boolean(token));
    setCheckingAuth(false);
  }, []);

  const handleEmployerAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    try {
      const endpoint = authMode === "signup" ? "/auth/signup" : "/auth/signin";
      const payload =
        authMode === "signup"
          ? {
              name: authName.trim(),
              email: authEmail.trim(),
              password: authPassword,
              accountType: "employer",
            }
          : {
              email: authEmail.trim(),
              password: authPassword,
            };

      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || "Authentication failed. Please try again.");
        return;
      }

      if (data.requiresEmailVerification && !data.token) {
        setAuthError(
          "Check your email to verify your employer account, then log in here to finish creating your company profile."
        );
        return;
      }

      if (data.token) {
        localStorage.setItem("token", data.token);
      }
      if (data.user?.id) {
        localStorage.setItem("userId", data.user.id.toString());
        localStorage.setItem("userName", data.user.name || authName.trim());
        localStorage.setItem("role", data.user.is_admin ? "admin" : "user");
        localStorage.setItem("accountType", data.user.account_type || "employer");
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      window.dispatchEvent(new Event("login"));
      setIsAuthenticated(true);
    } catch (err) {
      setAuthError((err as Error).message || "Authentication error.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setLogo(null);
      setLogoUrl("");
      return;
    }
    setLogo(file);
    const reader = new FileReader();
    reader.onloadend = () => setLogoUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleBannerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setBanner(null);
      setBannerUrl("");
      return;
    }
    setBanner(file);
    const reader = new FileReader();
    reader.onloadend = () => setBannerUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name || !description || !location || !industry) {
      setError("All required fields must be completed.");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      setIsAuthenticated(false);
      setError("Please create or sign in to an employer account below to save your profile.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("description", description.trim());
      formData.append("location", location.trim());
      formData.append("industry", industry.trim());

      if (email.trim()) {
        formData.append("email", email.trim());
      }
      if (logo) {
        formData.append("logo", logo);
      }
      if (banner) {
        formData.append("banner", banner);
      }

      const response = await apiFetch("/companies", {
        method: "POST",
        body: formData,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const companyData = await response.json();
        const companyId = companyData.id;
        localStorage.setItem("companyId", companyId.toString());

        const nextAccountType = companyData.account_type || "employer";
        localStorage.setItem("accountType", nextAccountType);

        if (companyData.token) {
          localStorage.setItem("token", companyData.token);
        }

        const rawUser = localStorage.getItem("user");
        if (rawUser) {
          try {
            const parsedUser = JSON.parse(rawUser);
            localStorage.setItem(
              "user",
              JSON.stringify({ ...parsedUser, account_type: nextAccountType })
            );
          } catch {
            // Ignore malformed localStorage user entry
          }
        }

        window.dispatchEvent(new Event("login"));
        router.push(`/company/${companyId}`);
        return;
      }

      const errorData = await response.json().catch(() => ({}));
      if (errorData.error === "You already have a company profile.") {
        setError(errorData.error);
        setCompanyExists(true);
      } else if (response.status === 403 && errorData.requiresEmailVerification) {
        setError(
          "Please verify your email address before creating a company profile. Check your inbox and spam/junk folder."
        );
      } else {
        setError(errorData.error || "Failed to create company profile.");
      }
    } catch (err) {
      console.error("Error creating company:", err);
      setError("Something went wrong. Please try again later.");
    } finally {
      setSubmitting(false);
    }
  };

  const navigateToProfile = () => {
    const companyId = localStorage.getItem("companyId");
    if (companyId) {
      router.push(`/company/${companyId}`);
    } else {
      router.push("/companies");
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-600">
        Checking account...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex items-center justify-between text-sm">
          <Link href="/employers" className="text-blue-900 hover:underline font-medium">
            ← Back to For Employers
          </Link>
          <Link href="/" className="text-gray-500 hover:text-gray-800">
            YPropel Home
          </Link>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-blue-900 to-blue-600 px-6 py-8 text-white sm:px-10">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
              Employer Portal • Branded Company Profile
            </span>
            <h1 className="mt-1 text-3xl font-bold">Create Your Company Profile</h1>
            <p className="mt-2 text-blue-100">
              Introduce your company to students, graduates, and early-career professionals on
              YPropel.
            </p>
          </div>

          <div className="p-6 sm:p-10">
            {!isAuthenticated && (
              <div className="mb-8 rounded-xl border border-blue-200 bg-blue-50/70 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-base font-bold text-blue-900">
                      {authMode === "signup"
                        ? "Step 1: Create Your Employer Account"
                        : "Step 1: Sign In to Your Employer Account"}
                    </h2>
                    <p className="text-xs text-gray-700 mt-0.5">
                      Fill out your company details below anytime, and create or sign in to your
                      employer account to publish.
                    </p>
                  </div>
                  <div className="flex gap-2 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setAuthMode("signup");
                      }}
                      className={`px-3 py-1 rounded-full ${
                        authMode === "signup"
                          ? "bg-blue-900 text-white"
                          : "bg-white text-blue-900 border border-blue-200"
                      }`}
                    >
                      New Employer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setAuthMode("login");
                      }}
                      className={`px-3 py-1 rounded-full ${
                        authMode === "login"
                          ? "bg-blue-900 text-white"
                          : "bg-white text-blue-900 border border-blue-200"
                      }`}
                    >
                      Existing Account
                    </button>
                  </div>
                </div>

                {authError && (
                  <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {authError}
                  </div>
                )}

                <form onSubmit={handleEmployerAuth} className="grid gap-3 sm:grid-cols-2">
                  {authMode === "signup" && (
                    <input
                      type="text"
                      placeholder="Your full name"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      required
                      className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm sm:col-span-2"
                    />
                  )}
                  <input
                    type="email"
                    placeholder="Work email address"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    required
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="password"
                    placeholder="Password (min 7 characters)"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    required
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="sm:col-span-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {authLoading
                      ? "Please wait..."
                      : authMode === "signup"
                      ? "Continue as Employer"
                      : "Sign In to Continue"}
                  </button>
                </form>
              </div>
            )}

            {error && (
              <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
                {error}
              </div>
            )}

            {companyExists && (
              <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-5">
                <p className="font-medium text-blue-900">You already have a company profile.</p>
                <button
                  type="button"
                  onClick={navigateToProfile}
                  className="mt-3 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700"
                >
                  View Your Company Profile
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label htmlFor="company-name" className="mb-1 block font-semibold text-gray-800">
                  Company Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="company-name"
                  type="text"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="company-description"
                  className="mb-1 block font-semibold text-gray-800"
                >
                  Description <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="company-description"
                  rows={6}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="company-location"
                    className="mb-1 block font-semibold text-gray-800"
                  >
                    Location <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="company-location"
                    type="text"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="company-industry"
                    className="mb-1 block font-semibold text-gray-800"
                  >
                    Industry <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="company-industry"
                    type="text"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="company-email" className="mb-1 block font-semibold text-gray-800">
                  Company Email
                  <span className="ml-2 text-sm font-normal text-gray-500">Optional</span>
                </label>
                <input
                  id="company-email"
                  type="email"
                  placeholder="contact@company.com"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <p className="mt-1 text-sm text-gray-500">
                  This email will only appear on the company profile when provided.
                </p>
              </div>

              <div>
                <label htmlFor="company-logo" className="mb-1 block font-semibold text-gray-800">
                  Company Logo
                  <span className="ml-2 text-sm font-normal text-gray-500">Optional</span>
                </label>
                <input
                  id="company-logo"
                  type="file"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  onChange={handleLogoChange}
                  accept="image/*"
                />
                {logoUrl && (
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-medium text-gray-600">Logo preview</p>
                    <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-50 p-2">
                      <img
                        src={logoUrl}
                        alt="Logo preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="company-banner" className="mb-1 block font-semibold text-gray-800">
                  Top Banner Photo
                  <span className="ml-2 text-sm font-normal text-gray-500">Optional</span>
                </label>
                <input
                  id="company-banner"
                  type="file"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  onChange={handleBannerChange}
                  accept="image/*"
                />
                <p className="mt-1 text-sm text-gray-500">
                  A wide landscape image works best. The banner will not appear on the profile when
                  no image is uploaded.
                </p>
                {bannerUrl && (
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-medium text-gray-600">Banner preview</p>
                    <div className="overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
                      <img
                        src={bannerUrl}
                        alt="Banner preview"
                        className="h-52 w-full object-cover"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
              >
                {submitting ? "Creating Profile..." : "Create Profile"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateCompany;