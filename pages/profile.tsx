import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/router";
import AuthGuard from "../components/AuthGuard";
import { apiFetch } from "../apiClient";
import ProfileResumeUpload from "../components/ProfileResumeUpload";

type Member = {
  id: number;
  name: string;
  email: string;
  password_hash?: string;
  title?: string;
  university?: string;
  graduation_year?: number | null;
  major?: string; // legacy fallback, not used for new input
  major_id?: number | null; // new field
  major_other?: string | null; // new field
  experience_level?: string;
  skills?: string;
  company?: string;
  courses_completed?: string;
  country?: string;
  state?: string;
  city?: string;
  birthdate?: string;
  volunteering_work?: string;
  projects_completed?: string;
  photo_url?: string;
  open_to_opportunities?: boolean;
  pipeline_opt_in?: boolean;
  target_roles?: string[];
  target_role_other?: string | null;
};

type PipelinePillar = {
  slug: string;
  label: string;
  short_label?: string | null;
  description?: string | null;
  keywords?: string[];
  sort_order?: number;
};

type StandardMajor = {
  id: number;
  name: string;
};

type StateType = {
  abbreviation: string;
  name: string;
};

const BEFORE_2015_VALUE = 2014;
const GRADUATION_YEARS = Array.from({ length: 18 }, (_, idx) => 2015 + idx); // 2015–2032

function EditMemberForm({
  memberId,
  onUpdateSuccess,
  onDeleteSuccess,
}: {
  memberId: number;
  onUpdateSuccess: (updatedMember: Member) => void;
  onDeleteSuccess: () => void;
}) {
  const router = useRouter();
  const targetRolesSectionRef = useRef<HTMLDivElement | null>(null);
  const isPipelineOnboarding = router.query?.onboarding === "pipeline";

  const [member, setMember] = useState<Member | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Active company pipeline & opportunity opt-in toggles
  const [openToOpportunities, setOpenToOpportunities] = useState<boolean>(true);
  const [pipelineOptIn, setPipelineOptIn] = useState<boolean>(true);

  // Pipeline pillars from /pipeline-pillars + member selections
  const [pipelinePillars, setPipelinePillars] = useState<PipelinePillar[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [showOtherRole, setShowOtherRole] = useState<boolean>(false);
  const [otherRoleText, setOtherRoleText] = useState<string>("");

  const [countries, setCountries] = useState<string[]>([]);
  const [states, setStates] = useState<StateType[]>([]);
  const [cities, setCities] = useState<string[]>([]);

  const [selectedCountry, setSelectedCountry] = useState<string>("");
  const [selectedState, setSelectedState] = useState<string>("");
  const [selectedCity, setSelectedCity] = useState<string>("");

  // Store raw state string from user data (could be full name or abbreviation)
  const [rawMemberState, setRawMemberState] = useState<string>("");

  // Standard majors state
  const [standardMajors, setStandardMajors] = useState<StandardMajor[]>([]);
  const [selectedMajorId, setSelectedMajorId] = useState<string | number>("");
  const [otherMajorText, setOtherMajorText] = useState("");
  const [displayMajorText, setDisplayMajorText] = useState("");

  const [standardExperienceLevels, setStandardExperienceLevels] = useState<
    { id: number; level_name: string }[]
  >([]);
  const [editableExperienceLevel, setEditableExperienceLevel] = useState<string>("");

  // Auto-scroll to Target Roles when arriving from Easy Apply pipeline onboarding
  useEffect(() => {
    if (!isPipelineOnboarding || !member) return;
    const timer = setTimeout(() => {
      targetRolesSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [isPipelineOnboarding, member]);

  // Fetch standard experience levels for dropdown
  useEffect(() => {
    const token = localStorage.getItem("token");
    apiFetch("/standard_experience_levels", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setStandardExperienceLevels(Array.isArray(data) ? data : []))
      .catch(console.error);
  }, []);

  // Fetch active pipeline pillars for target role selection
  useEffect(() => {
    const token = localStorage.getItem("token");
    apiFetch("/pipeline-pillars", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch pipeline pillars");
        return res.json();
      })
      .then((data) => setPipelinePillars(Array.isArray(data) ? data : []))
      .catch((err) => console.error("Pipeline pillars fetch error:", err));
  }, []);

  // Fetch standard majors list (handles both raw array and wrapped object responses)
  useEffect(() => {
    const token = localStorage.getItem("token");
    apiFetch("/standard_majors", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch majors: ${res.status}`);
        return res.json();
      })
      .then((data) => {
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.majors)
          ? data.majors
          : Array.isArray(data?.rows)
          ? data.rows
          : [];
        setStandardMajors(list);
      })
      .catch((err) => console.error("Standard majors fetch error:", err));
  }, []);

  // Fetch editable experience level value on member change
  useEffect(() => {
    if (member?.experience_level) {
      setEditableExperienceLevel(member.experience_level);
    }
  }, [member?.experience_level]);

  // Sync major fields on member or standardMajors load
  useEffect(() => {
    if (!member) return;

    if (standardMajors.length > 0) {
      if (member.major_id) {
        const majorObj = standardMajors.find((m) => m.id === Number(member.major_id));
        setSelectedMajorId(String(member.major_id));
        setOtherMajorText("");
        setDisplayMajorText(majorObj?.name || member.major || "");
      } else if (member.major_other) {
        setSelectedMajorId("other");
        setOtherMajorText(member.major_other);
        setDisplayMajorText(member.major_other);
      } else if (member.major) {
        const matched = standardMajors.find(
          (m) => m.name.toLowerCase() === member.major?.toLowerCase().trim()
        );
        if (matched) {
          setSelectedMajorId(String(matched.id));
          setOtherMajorText("");
          setDisplayMajorText(matched.name);
        } else {
          setSelectedMajorId("other");
          setOtherMajorText(member.major);
          setDisplayMajorText(member.major);
        }
      } else {
        setSelectedMajorId("");
        setOtherMajorText("");
        setDisplayMajorText("");
      }
    } else if (member.major_other || member.major) {
      setDisplayMajorText(member.major_other || member.major || "");
    }
  }, [member, standardMajors]);

  // Fetch user member data on mount / memberId change
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setError("Not authenticated");
      return;
    }
    apiFetch(`/users/${memberId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch member details");
        return res.json();
      })
      .then((data: Member) => {
        setMember({
          ...data,
          graduation_year: data.graduation_year ? Number(data.graduation_year) : null,
        });
        setDisplayMajorText(data.major_other || data.major || "");
        setSelectedCountry(data.country || "");
        setRawMemberState(data.state || "");
        setSelectedCity(data.city || "");
        setOpenToOpportunities(data.open_to_opportunities ?? true);
        setPipelineOptIn(data.pipeline_opt_in ?? true);
        setSelectedRoles(Array.isArray(data.target_roles) ? data.target_roles : []);
        setOtherRoleText(data.target_role_other || "");
        setShowOtherRole(Boolean(data.target_role_other));
      })
      .catch((err) => setError(err.message));
  }, [memberId]);

  // Fetch countries list
  useEffect(() => {
    apiFetch("/countries")
      .then((res) => res.json())
      .then((data) => setCountries(Array.isArray(data) ? data : []))
      .catch(console.error);
  }, []);

  // Fetch states list and convert rawMemberState to abbreviation
  useEffect(() => {
    if (!selectedCountry) {
      setStates([]);
      setSelectedState("");
      return;
    }
    apiFetch(`/us-states?country=${encodeURIComponent(selectedCountry)}`)
      .then((res) => res.json())
      .then((data: StateType[]) => {
        const list = Array.isArray(data) ? data : [];
        setStates(list);

        if (rawMemberState) {
          const matched = list.find(
            (s) =>
              s.abbreviation === rawMemberState ||
              s.name.toLowerCase() === rawMemberState.toLowerCase()
          );
          if (matched) {
            setSelectedState(matched.abbreviation);
            setMember((prev) =>
              prev ? { ...prev, state: matched.abbreviation } : prev
            );
          } else {
            setSelectedState("");
          }
        }
      })
      .catch(console.error);
  }, [selectedCountry, rawMemberState]);

  // Fetch cities list on selectedState change
  useEffect(() => {
    if (!selectedState) {
      setCities([]);
      setSelectedCity("");
      return;
    }
    apiFetch(`/us-cities?state=${encodeURIComponent(selectedState)}`)
      .then((res) => res.json())
      .then((data) => setCities(Array.isArray(data) ? data : []))
      .catch(console.error);
  }, [selectedState]);

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;

    if (name === "experience_level") {
      setEditableExperienceLevel(value);
    }

    if (name === "graduation_year") {
      const parsedYear = value ? Number(value) : null;
      setMember((prev) => (prev ? { ...prev, graduation_year: parsedYear } : prev));
      return;
    }

    setMember((prev) => (prev ? { ...prev, [name]: value } : prev));
  }

  function handleCountryChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    setSelectedCountry(val);
    setSelectedState("");
    setSelectedCity("");
    setRawMemberState("");
    setMember((prev) => (prev ? { ...prev, country: val, state: "", city: "" } : prev));
  }

  function handleStateChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    setSelectedState(val);
    setSelectedCity("");
    setMember((prev) => (prev ? { ...prev, state: val, city: "" } : prev));
  }

  function handleCityChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    setSelectedCity(val);
    setMember((prev) => (prev ? { ...prev, city: val } : prev));
  }

  function handleMajorChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;

    if (val === "other") {
      setSelectedMajorId("other");
      setOtherMajorText("");
      setDisplayMajorText("");
      setMember((prev) =>
        prev ? { ...prev, major_id: null, major_other: "", major: undefined } : prev
      );
    } else if (!val) {
      setSelectedMajorId("");
      setOtherMajorText("");
      setDisplayMajorText("");
      setMember((prev) =>
        prev ? { ...prev, major_id: null, major_other: null, major: undefined } : prev
      );
    } else {
      const id = Number(val);
      const majorObj = standardMajors.find((m) => m.id === id);
      setSelectedMajorId(id);
      setOtherMajorText("");
      setDisplayMajorText(majorObj?.name || "");
      setMember((prev) =>
        prev ? { ...prev, major_id: id, major_other: null, major: majorObj?.name } : prev
      );
    }
  }

  function handleOtherMajorChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setOtherMajorText(val);
    setDisplayMajorText(val);
    setMember((prev) =>
      prev ? { ...prev, major_id: null, major_other: val, major: val } : prev
    );
  }

  function handleRoleSelect(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    if (!val) return;

    if (val === "other") {
      setShowOtherRole(true);
      return;
    }

    if (selectedRoles.includes(val)) return;

    if (selectedRoles.length >= 3) {
      setError("You can select up to 3 target roles. Remove one first to add another.");
      return;
    }

    setError("");
    const updated = [...selectedRoles, val];
    setSelectedRoles(updated);
    setMember((prev) => (prev ? { ...prev, target_roles: updated } : prev));
  }

  function handleRemoveRole(roleName: string) {
    setError("");
    const updated = selectedRoles.filter((r) => r !== roleName);
    setSelectedRoles(updated);
    setMember((prev) => (prev ? { ...prev, target_roles: updated } : prev));
  }

  async function uploadImageToCloudinary(file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", "ypropel_preset");

    const res = await fetch("https://api.cloudinary.com/v1_1/denggbgma/image/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    return data.secure_url;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("token");
      if (!token) throw new Error("Not authenticated");

      let photo_url = member?.photo_url || "";
      if (photoFile) {
        photo_url = await uploadImageToCloudinary(photoFile);
      }

      const updatedMember = {
        ...member,
        experience_level: editableExperienceLevel,
        major: displayMajorText,
        photo_url,
        open_to_opportunities: openToOpportunities,
        pipeline_opt_in: pipelineOptIn,
        target_roles: selectedRoles,
        target_role_other: showOtherRole ? otherRoleText.trim() || null : null,
      };

      const res = await apiFetch(`/users/${memberId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updatedMember),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Update failed: ${res.status}\n${text}`);
      }

      const updatedData = await res.json();
      setMember({
        ...updatedData,
        graduation_year: updatedData.graduation_year
          ? Number(updatedData.graduation_year)
          : null,
      });
      setDisplayMajorText(
        updatedData.major_other || updatedData.major || displayMajorText
      );
      onUpdateSuccess(updatedData);

      window.dispatchEvent(new Event("profileUpdated"));
      localStorage.setItem("profileUpdatedAt", Date.now().toString());
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteConfirmed() {
    try {
      const token = localStorage.getItem("token");
      if (!token) throw new Error("Not authenticated");

      const res = await apiFetch(`/users/${memberId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Delete failed: ${res.status}\n${text}`);
      }

      alert("Your account has been deleted.");
      onDeleteSuccess();
    } catch (err: any) {
      alert(`Error deleting account: ${err.message}`);
    } finally {
      setShowDeleteConfirm(false);
    }
  }

  if (error && !member) return <p className="text-red-600">{error}</p>;
  if (!member) return <p>Loading member info...</p>;

  return (
    <>
      <form onSubmit={handleSubmit} className="max-w-md mx-auto p-4 border rounded mt-10">
        {isPipelineOnboarding && (
          <div className="mb-5 p-4 rounded-md bg-emerald-50 border-2 border-emerald-400">
            <p className="text-sm font-bold text-emerald-950">
              Complete Your Pipeline Profile (Select Up to 3 Target Roles)
            </p>
            <p className="text-xs text-emerald-900 mt-1">
              Your application is submitted! Confirm your target roles below so hiring teams can
              match you automatically to open Accounting &amp; Finance and partner pipelines, then
              click <strong>Save Changes</strong>.
            </p>
          </div>
        )}

        {/* Title: Why keeping your profile filled & updated matters for active company pipelines */}
        <div className="mb-6 p-4 rounded-md bg-blue-50 border border-blue-200">
          <h2 className="text-lg font-semibold text-gray-900">
            Keep Your Profile Complete to Stay Matched in Active Company Pipelines
          </h2>
          <p className="text-sm text-gray-700 mt-1">
            YPropel is shifting from one-off job boards to continuous company talent pipelines for
            students and early-career professionals (0–5 years of experience). Keeping your skills,
            education, experience level, and completed projects current helps the YPropel team and
            partner employers match you to upcoming opportunities—even before a specific opening is
            publicly posted.
          </p>
        </div>

        {/* Toggle: Open to opportunities & company pipeline sharing */}
        <div className="mb-6 p-4 rounded-md border border-gray-200 bg-gray-50 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="block text-sm font-medium text-gray-900">
                Open to Receiving Opportunities
              </span>
              <span className="block text-xs text-gray-600 mt-0.5">
                Let employers and the YPropel team know you want to stay in the loop for relevant
                internships, entry-level roles, and early-career opportunities (0–5 years of
                experience).
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={openToOpportunities}
              onClick={() => {
                const next = !openToOpportunities;
                setOpenToOpportunities(next);
                setMember((prev) => (prev ? { ...prev, open_to_opportunities: next } : prev));
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                openToOpportunities ? "bg-blue-600" : "bg-gray-300"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  openToOpportunities ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="border-t border-gray-200 pt-4 flex items-start justify-between gap-4">
            <div>
              <span className="block text-sm font-medium text-gray-900">
                Include Me in Company Pipelines &amp; Share My Resume
              </span>
              <span className="block text-xs text-gray-600 mt-0.5">
                Allow the YPropel team to include your profile in active company pipelines and
                share your resume/profile details with partner employers recruiting students and
                early-career talent (0–5 years of experience).
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={pipelineOptIn}
              onClick={() => {
                const next = !pipelineOptIn;
                setPipelineOptIn(next);
                setMember((prev) => (prev ? { ...prev, pipeline_opt_in: next } : prev));
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                pipelineOptIn ? "bg-blue-600" : "bg-gray-300"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  pipelineOptIn ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Target Pipeline Roles Multi-Select (sourced from /pipeline-pillars) */}
        <div
          ref={targetRolesSectionRef}
          className={`mb-4 rounded-md transition ${
            isPipelineOnboarding
              ? "p-3.5 bg-amber-50/70 border-2 border-amber-400 ring-2 ring-amber-200"
              : ""
          }`}
        >
          <label className="block mb-1 font-semibold">
            Target Roles for Employer Matching ({selectedRoles.length}/3 selected)
          </label>
          <p className="text-xs text-gray-600 mb-2">
            Choose up to 3 roles or career areas you&apos;re interested in so partner employers can
            match you to open pipelines.
          </p>

          <select
            value=""
            onChange={handleRoleSelect}
            className="w-full p-2 border rounded bg-white"
          >
            <option value="">-- Select a Target Role --</option>
            {pipelinePillars
              .filter((pillar) => !selectedRoles.includes(pillar.label))
              .map((pillar) => (
                <option key={pillar.slug} value={pillar.label}>
                  {pillar.label}
                </option>
              ))}
            <option value="other">Other (Specify)</option>
          </select>

          {selectedRoles.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {selectedRoles.map((roleName) => (
                <span
                  key={roleName}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800"
                >
                  {roleName}
                  <button
                    type="button"
                    onClick={() => handleRemoveRole(roleName)}
                    className="text-blue-600 hover:text-blue-900 font-bold"
                    aria-label={`Remove ${roleName}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          {showOtherRole && (
            <div className="mt-2">
              <input
                type="text"
                placeholder="Enter another role or track..."
                value={otherRoleText}
                onChange={(e) => {
                  setOtherRoleText(e.target.value);
                  setMember((prev) =>
                    prev ? { ...prev, target_role_other: e.target.value } : prev
                  );
                }}
                className="w-full p-2 border rounded text-sm bg-white"
              />
            </div>
          )}
        </div>

        {/* Name */}
        <label className="block mb-2">
          Name:
          <input
            type="text"
            name="name"
            value={member.name || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
            required
          />
        </label>

        {/* Email */}
        <label className="block mb-2">
          Email:
          <input
            type="email"
            name="email"
            value={member.email || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
            required
          />
        </label>

        {/* Title */}
        <label className="block mb-2">
          Title:
          <input
            type="text"
            name="title"
            value={member.title || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
          />
        </label>

        {/* University */}
        <label className="block mb-2">
          University:
          <input
            type="text"
            name="university"
            value={member.university || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
          />
        </label>

        {/* Graduation Year */}
        <label className="block mb-2">
          Graduation Year (Students &amp; Recent Grads):
          <select
            name="graduation_year"
            value={member.graduation_year ? String(member.graduation_year) : ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
          >
            <option value="">-- Select Graduation Year --</option>
            <option value={BEFORE_2015_VALUE}>Before 2015</option>
            {GRADUATION_YEARS.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
          <p className="text-sm text-green-600 mt-1">
            Saved:{" "}
            {member.graduation_year === BEFORE_2015_VALUE
              ? "Before 2015"
              : (member.graduation_year ?? "None")}
          </p>
        </label>

        {/* Major */}
        <label className="block mb-2">
          Major:
          <select
            value={selectedMajorId}
            onChange={handleMajorChange}
            className="w-full p-2 border rounded"
            required
          >
            <option value="">-- Select Major --</option>
            {standardMajors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
            <option value="other">Other</option>
          </select>
        </label>

        {/* Other major text input (shows only if 'other' selected) */}
        {selectedMajorId === "other" && (
          <label className="block mb-2">
            Please specify your major:
            <input
              type="text"
              value={otherMajorText}
              onChange={handleOtherMajorChange}
              className="w-full p-2 border rounded"
              required
            />
          </label>
        )}

        {/* Display selected major as styled text */}
        <p className="text-sm text-green-600 mt-1 mb-2">
          Saved: {displayMajorText || "None"}
        </p>

        {/* Experience Level */}
        <label className="block mb-2">
          Experience Level:
          <select
            name="experience_level"
            value={member.experience_level || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
            required
          >
            <option value="">-- Select Experience Level --</option>
            {standardExperienceLevels.map((level) => (
              <option key={level.id} value={level.level_name}>
                {level.level_name}
              </option>
            ))}
          </select>
        </label>

        {/* Display selected experience level as styled text */}
        <p className="text-sm text-green-600 mt-1 mb-2">
          Saved: {editableExperienceLevel || "None"}
        </p>

        {/* Skills */}
        <label className="block mb-2">
          Skills:
          <textarea
            name="skills"
            value={member.skills || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
          />
        </label>

        {/* Company */}
        <label className="block mb-2">
          Company:
          <input
            type="text"
            name="company"
            value={member.company || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
          />
        </label>

        {/* Courses Completed */}
        <label className="block mb-2">
          Courses Completed:
          <input
            type="text"
            name="courses_completed"
            value={member.courses_completed || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
          />
        </label>

        {/* Country Dropdown */}
        <label className="block mb-2">
          Country:
          <select
            name="country"
            value={selectedCountry}
            onChange={handleCountryChange}
            className="w-full p-2 border rounded"
          >
            <option value="">Select country</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <p className="text-sm text-gray-600 mt-1">Saved: {member?.country || "None"}</p>
        </label>

        {/* State Dropdown */}
        <label className="block mb-2">
          State:
          <select
            name="state"
            value={selectedState}
            onChange={handleStateChange}
            disabled={!selectedCountry}
            className="w-full p-2 border rounded"
          >
            <option value="">Select state</option>
            {states.map((s) => (
              <option key={s.abbreviation} value={s.abbreviation}>
                {s.name}
              </option>
            ))}
          </select>
          <p className="text-sm text-green-600 mt-1">
            Saved: {states.find((s) => s.abbreviation === member?.state)?.name || member?.state || "None"}
          </p>
        </label>

        {/* City Dropdown */}
        <label className="block mb-2">
          City:
          <select
            name="city"
            value={selectedCity}
            onChange={handleCityChange}
            disabled={!selectedState}
            className="w-full p-2 border rounded"
          >
            <option value="">Select city</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          <p className="text-sm text-green-600 mt-1">Saved: {member?.city || "None"}</p>
        </label>

        {/* Birthdate */}
        <label className="block mb-2">
          Birthdate:
          <input
            type="date"
            name="birthdate"
            value={member.birthdate?.split("T")[0] || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
          />
        </label>

        {/* Volunteering Work */}
        <label className="block mb-2">
          Volunteering Work:
          <textarea
            name="volunteering_work"
            value={member.volunteering_work || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
          />
        </label>

        {/* Projects Completed */}
        <label className="block mb-4">
          Projects Completed:
          <textarea
            name="projects_completed"
            value={member.projects_completed || ""}
            onChange={handleChange}
            className="w-full p-2 border rounded"
          />
        </label>

        {/* Upload Profile Photo */}
        <label className="block mb-4">
          Upload Profile Photo:
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                setPhotoFile(e.target.files[0]);
              }
            }}
            className="w-full p-2 border rounded"
          />
        </label>

        {/* Buttons */}
        <button
          type="submit"
          disabled={loading}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? "Saving..." : "Save Changes"}
        </button>

        <button
          type="button"
          onClick={() => setShowDeleteConfirm(true)}
          className="ml-4 bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700"
        >
          Delete Account
        </button>

        {error && <p className="mt-2 text-red-600">{error}</p>}
      </form>

      {/* Delete confirmation modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50">
          <div className="bg-white rounded p-6 max-w-sm w-full">
            <h3 className="text-xl font-semibold mb-4">Confirm Account Deletion</h3>
            <p className="mb-6">
              Are you sure you want to delete your account? This action cannot be
              undone.
            </p>
            <div className="flex justify-end gap-4">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 rounded border border-gray-300"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirmed}
                className="px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function ProfilePage() {
  const [loggedInMemberId, setLoggedInMemberId] = React.useState<number | null>(null);
  const [loadingUser, setLoadingUser] = React.useState(true);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    async function fetchCurrentUser() {
      const token = localStorage.getItem("token");
      if (!token) {
        setError("Not logged in");
        setLoadingUser(false);
        return;
      }
      try {
        const res = await apiFetch("/users/me", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Failed to fetch user profile");
        }
        const user = await res.json();
        setLoggedInMemberId(user.id);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoadingUser(false);
      }
    }

    fetchCurrentUser();
  }, []);

  if (loadingUser) return <p>Loading profile...</p>;
  if (error) return <p className="text-red-600">{error}</p>;
  if (!loggedInMemberId) return <p>User ID not found.</p>;

  return (
    <AuthGuard>
      <div className="container mx-auto p-6">
        <ProfileResumeUpload />
        <EditMemberForm
          memberId={loggedInMemberId}
          onUpdateSuccess={() => alert("Profile updated!")}
          onDeleteSuccess={() => {
            window.location.href = "/";
          }}
        />
      </div>
    </AuthGuard>
  );
}