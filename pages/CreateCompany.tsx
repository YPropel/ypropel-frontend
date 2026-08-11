import React, { useState } from "react";
import { useRouter } from "next/router";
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

  const [error, setError] = useState<string | null>(null);
  const [companyExists, setCompanyExists] = useState(false);

  const router = useRouter();

  const handleLogoChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0] || null;

    if (!file) {
      setLogo(null);
      setLogoUrl("");
      return;
    }

    setLogo(file);

    const reader = new FileReader();

    reader.onloadend = () => {
      setLogoUrl(reader.result as string);
    };

    reader.readAsDataURL(file);
  };

  const handleBannerChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0] || null;

    if (!file) {
      setBanner(null);
      setBannerUrl("");
      return;
    }

    setBanner(file);

    const reader = new FileReader();

    reader.onloadend = () => {
      setBannerUrl(reader.result as string);
    };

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
      setError("User is not logged in.");
      return;
    }

    try {
      const formData = new FormData();

      formData.append("name", name.trim());
      formData.append("description", description.trim());
      formData.append("location", location.trim());
      formData.append("industry", industry.trim());

      // Email is optional.
      if (email.trim()) {
        formData.append("email", email.trim());
      }

      // Logo is optional.
      if (logo) {
        formData.append("logo", logo);
      }

      // Banner is optional.
      if (banner) {
        formData.append("banner", banner);
      }

      const response = await apiFetch("/companies", {
        method: "POST",
        body: formData,
        headers: {
          Authorization: `Bearer ${token}`,
          // Do not manually set Content-Type when sending FormData.
        },
      });

      if (response.ok) {
        const companyData = await response.json();
        const companyId = companyData.id;

        localStorage.setItem("companyId", companyId.toString());

        router.push(`/company/${companyId}`);
        return;
      }

      const errorData = await response.json();

      if (
        errorData.error ===
        "You already have a company profile."
      ) {
        setError(errorData.error);
        setCompanyExists(true);
      } else {
        setError(
          errorData.error ||
            "Failed to create company profile."
        );
      }
    } catch (error) {
      console.error("Error creating company:", error);

      setError(
        "Something went wrong. Please try again later."
      );
    }
  };

  const navigateToProfile = () => {
    const companyId = localStorage.getItem("companyId");

    if (companyId) {
      router.push(`/company/${companyId}`);
    } else {
      setError("Company ID not found.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-blue-900 to-blue-600 px-6 py-8 text-white sm:px-10">
            <h1 className="text-3xl font-bold">
              Create Your Company Profile
            </h1>

            <p className="mt-2 text-blue-100">
              Introduce your company to students, graduates,
              and early-career professionals on YPropel.
            </p>
          </div>

          <div className="p-6 sm:p-10">
            {error && (
              <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
                {error}
              </div>
            )}

            {companyExists && (
              <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-5">
                <p className="font-medium text-blue-900">
                  You already have a company profile.
                </p>

                <button
                  type="button"
                  onClick={navigateToProfile}
                  className="mt-3 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700"
                >
                  View Your Company Profile
                </button>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-6"
            >
              <div>
                <label
                  htmlFor="company-name"
                  className="mb-1 block font-semibold text-gray-800"
                >
                  Company Name{" "}
                  <span className="text-red-600">*</span>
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
                  Description{" "}
                  <span className="text-red-600">*</span>
                </label>

                <textarea
                  id="company-description"
                  rows={6}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  value={description}
                  onChange={(e) =>
                    setDescription(e.target.value)
                  }
                  required
                />
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="company-location"
                    className="mb-1 block font-semibold text-gray-800"
                  >
                    Location{" "}
                    <span className="text-red-600">*</span>
                  </label>

                  <input
                    id="company-location"
                    type="text"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    value={location}
                    onChange={(e) =>
                      setLocation(e.target.value)
                    }
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="company-industry"
                    className="mb-1 block font-semibold text-gray-800"
                  >
                    Industry{" "}
                    <span className="text-red-600">*</span>
                  </label>

                  <input
                    id="company-industry"
                    type="text"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    value={industry}
                    onChange={(e) =>
                      setIndustry(e.target.value)
                    }
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="company-email"
                  className="mb-1 block font-semibold text-gray-800"
                >
                  Company Email
                  <span className="ml-2 text-sm font-normal text-gray-500">
                    Optional
                  </span>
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
                  This email will only appear on the company
                  profile when provided.
                </p>
              </div>

              <div>
                <label
                  htmlFor="company-logo"
                  className="mb-1 block font-semibold text-gray-800"
                >
                  Company Logo
                  <span className="ml-2 text-sm font-normal text-gray-500">
                    Optional
                  </span>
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
                    <p className="mb-2 text-sm font-medium text-gray-600">
                      Logo preview
                    </p>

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
                <label
                  htmlFor="company-banner"
                  className="mb-1 block font-semibold text-gray-800"
                >
                  Top Banner Photo
                  <span className="ml-2 text-sm font-normal text-gray-500">
                    Optional
                  </span>
                </label>

                <input
                  id="company-banner"
                  type="file"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  onChange={handleBannerChange}
                  accept="image/*"
                />

                <p className="mt-1 text-sm text-gray-500">
                  A wide landscape image works best. The banner
                  will not appear on the profile when no image is
                  uploaded.
                </p>

                {bannerUrl && (
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-medium text-gray-600">
                      Banner preview
                    </p>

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
                className="w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 sm:w-auto"
              >
                Create Profile
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateCompany;