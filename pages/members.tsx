import React, { useEffect, useState } from "react";
import Avatar from "../components/Avatar";
import ChatWindow from "../components/ChatWindow";
import { apiFetch } from "../apiClient";

type Member = {
  id: number;
  name: string;
  username?: string;
  email: string;
  tagline?: string;
  role?: string;
  staffReasons?: string;
  flagged?: string;
  createdAt?: string;
  updatedAt?: string;
  lastSeenAt?: string;
  status?: string;
  emailStatus?: string;
  locale?: string;
  fields_School_Name?: string;
  fields_Major?: string;
  fields_School?: string;
  fields_SKL?: string;
  fields_country?: string;
  fields_ResumecopyandPaste?: string;
  fields_birthday?: string;
  fields_CCC?: string;
  fields_company?: string;
  photo_url?: string;
  skills?: string;
  experience_level?: string;
  major?: string;
  major_id?: number | null;
  university?: string;
  graduation_year?: number | null;
  title?: string;
  company?: string;
  courses_completed?: string;
  volunteering_work?: string;
  projects_completed?: string;
  country?: string;
  state?: string;
  city?: string;
  birthdate?: string;
  target_roles?: string[];
  target_role_other?: string | null;
};

const BEFORE_2015_VALUE = 2014;

function formatGraduationYear(year?: number | null) {
  if (!year) return null;
  return Number(year) === BEFORE_2015_VALUE ? "Before 2015" : String(year);
}

function getMemberTargetRoles(member: Member): string[] {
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

// Helper component for expandable text
function ExpandableText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const maxLength = 100;
  const isLong = text.length > maxLength;

  return (
    <p className="text-sm mt-1">
      <strong>Skills:</strong>{" "}
      {expanded || !isLong ? text : text.slice(0, maxLength) + "..."}{" "}
      {isLong && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-blue-600 hover:underline focus:outline-none"
          aria-label={expanded ? "Show less skills" : "Show more skills"}
          type="button"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </p>
  );
}

export default function MembersDirectory() {
  const [members, setMembers] = useState<Member[]>([]);
  const [filteredMembers, setFilteredMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [experienceFilter, setExperienceFilter] = useState("");
  const [majorFilter, setMajorFilter] = useState("");
  const [universityFilter, setUniversityFilter] = useState("");
  const [targetRoleFilter, setTargetRoleFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [chatWithMember, setChatWithMember] = useState<Member | null>(null);
  const [viewingMember, setViewingMember] = useState<Member | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setError("You must be signed in to view members.");
      setLoading(false);
      return;
    }

    apiFetch("/users", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch members: ${res.status} ${res.statusText}`);
        }
        return res.json();
      })
      .then((data) => {
        setMembers(data);
        setFilteredMembers(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching members:", err);
        setError(err.message);
        setLoading(false);
      });
  }, []);

  const majorMap = new Map<string | number, string>();
  members.forEach((m) => {
    if (m.major_id != null && m.major) {
      majorMap.set(m.major_id, m.major);
    } else if (m.major) {
      majorMap.set(m.major, m.major);
    }
  });
  const majorOptionsCombined = Array.from(majorMap.entries()).map(([key, name]) => ({
    id: key,
    name,
  }));

  const experienceOptions = Array.from(
    new Set(members.map((m) => m.experience_level).filter(Boolean))
  );
  const universityOptions = Array.from(
    new Set(members.map((m) => m.university).filter(Boolean))
  );
  const targetRoleOptions = Array.from(
    new Set(members.flatMap((m) => getMemberTargetRoles(m)))
  ).sort((a, b) => a.localeCompare(b));

  useEffect(() => {
    let filtered = members;

    if (experienceFilter)
      filtered = filtered.filter(
        (m) => m.experience_level === experienceFilter
      );

    if (majorFilter) {
      filtered = filtered.filter(
        (m) =>
          String(m.major_id) === String(majorFilter) ||
          m.major === majorFilter
      );
    }

    if (universityFilter)
      filtered = filtered.filter((m) => m.university === universityFilter);

    if (targetRoleFilter)
      filtered = filtered.filter((m) =>
        getMemberTargetRoles(m).includes(targetRoleFilter)
      );

    if (searchTerm) {
      const lowerTerm = searchTerm.toLowerCase();
      filtered = filtered.filter((m) => {
        const roles = getMemberTargetRoles(m);
        return (
          m.name.toLowerCase().includes(lowerTerm) ||
          (m.skills && m.skills.toLowerCase().includes(lowerTerm)) ||
          roles.some((r) => r.toLowerCase().includes(lowerTerm))
        );
      });
    }

    setFilteredMembers(filtered);
  }, [
    experienceFilter,
    majorFilter,
    universityFilter,
    targetRoleFilter,
    searchTerm,
    members,
  ]);

  if (loading) return <p className="p-6 text-center">Loading members...</p>;
  if (error) return <p className="p-6 text-center text-red-600">{error}</p>;

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">Members Directory</h1>

      {/* Filters */}
      <div className="flex flex-wrap gap-4 mb-6">
        <input
          type="text"
          placeholder="Search by name, skills, or target role..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="border p-2 rounded flex-grow min-w-[200px]"
        />
        <select
          value={targetRoleFilter}
          onChange={(e) => setTargetRoleFilter(e.target.value)}
          className="border p-2 rounded"
        >
          <option value="">All Target Roles</option>
          {targetRoleOptions.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </select>
        <select
          value={experienceFilter}
          onChange={(e) => setExperienceFilter(e.target.value)}
          className="border p-2 rounded"
        >
          <option value="">All Experience Levels</option>
          {experienceOptions.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </select>
        <select
          value={majorFilter}
          onChange={(e) => setMajorFilter(e.target.value)}
          className="border p-2 rounded"
        >
          <option value="">All Majors</option>
          {majorOptionsCombined.map(({ id, name }) => (
            <option key={String(id)} value={String(id)}>
              {name}
            </option>
          ))}
        </select>
        <select
          value={universityFilter}
          onChange={(e) => setUniversityFilter(e.target.value)}
          className="border p-2 rounded"
        >
          <option value="">All Universities</option>
          {universityOptions.map((uni) => (
            <option key={uni} value={uni}>
              {uni}
            </option>
          ))}
        </select>
      </div>

      {/* Members list */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredMembers.length > 0 ? (
          filteredMembers.map((member) => {
            const gradYearLabel = formatGraduationYear(member.graduation_year);
            const targetRoles = getMemberTargetRoles(member);

            return (
              <div
                key={member.id}
                className="border rounded p-4 flex items-center gap-4 shadow"
              >
                <Avatar
                  name={member.name}
                  photoUrl={member.photo_url}
                  size={60}
                />

                <div className="flex-grow">
                  <h2 className="text-2xl font-bold text-[#001f3f]">{member.name}</h2>
                  {typeof member.title === "string" && member.title.trim() !== "" && (
                    <p className="text-sm font-bold text-[#001f3f]">{member.title}</p>
                  )}

                  {(member.experience_level ||
                    member.major ||
                    member.university ||
                    gradYearLabel) && (
                    <p className="text-sm text-gray-600">
                      {[
                        member.experience_level,
                        member.major,
                        member.university,
                        gradYearLabel ? `Class of ${gradYearLabel}` : null,
                      ]
                        .filter((val) => val && val.trim() !== "")
                        .join(" | ")}
                    </p>
                  )}

                  {/* Target Roles */}
                  {targetRoles.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-gray-700">
                        Target Roles:
                      </span>
                      {targetRoles.map((role) => (
                        <span
                          key={role}
                          className="px-2 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-800 border border-blue-200"
                        >
                          {role}
                        </span>
                      ))}
                    </div>
                  )}

                  {member.skills && member.skills.trim() !== "" && (
                    <ExpandableText text={member.skills} />
                  )}
                </div>

                {/* Action buttons */}
                <div className="ml-auto flex flex-col gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewingMember(member)}
                    className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 text-sm"
                  >
                    View Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatWithMember(member)}
                    className="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700 text-sm"
                  >
                    Message
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <p className="text-center col-span-full text-gray-600">
            No members found.
          </p>
        )}
      </div>

      {/* Read-only Member Profile Modal */}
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

            <div className="flex items-center gap-4 border-b pb-4 mb-4">
              <Avatar
                name={viewingMember.name}
                photoUrl={viewingMember.photo_url}
                size={80}
              />
              <div>
                <h2 className="text-2xl font-bold text-[#001f3f]">
                  {viewingMember.name}
                </h2>
                {viewingMember.title && (
                  <p className="text-base font-medium text-gray-700">
                    {viewingMember.title}
                  </p>
                )}
                {viewingMember.experience_level && (
                  <span className="inline-block mt-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                    {viewingMember.experience_level}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3 text-sm text-gray-800">
              {getMemberTargetRoles(viewingMember).length > 0 && (
                <div>
                  <strong>Target Roles:</strong>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {getMemberTargetRoles(viewingMember).map((role) => (
                      <span
                        key={role}
                        className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-800 border border-blue-200"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {viewingMember.university && (
                <p>
                  <strong>University:</strong> {viewingMember.university}
                </p>
              )}
              {formatGraduationYear(viewingMember.graduation_year) && (
                <p>
                  <strong>Graduation Year:</strong>{" "}
                  {formatGraduationYear(viewingMember.graduation_year)}
                </p>
              )}
              {viewingMember.major && (
                <p>
                  <strong>Major:</strong> {viewingMember.major}
                </p>
              )}
              {viewingMember.company && (
                <p>
                  <strong>Company:</strong> {viewingMember.company}
                </p>
              )}
              {(viewingMember.city || viewingMember.state || viewingMember.country) && (
                <p>
                  <strong>Location:</strong>{" "}
                  {[viewingMember.city, viewingMember.state, viewingMember.country]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              )}
              {viewingMember.skills && (
                <div>
                  <strong>Skills:</strong>
                  <p className="mt-1 whitespace-pre-line text-gray-700">
                    {viewingMember.skills}
                  </p>
                </div>
              )}
              {viewingMember.courses_completed && (
                <div>
                  <strong>Courses Completed:</strong>
                  <p className="mt-1 whitespace-pre-line text-gray-700">
                    {viewingMember.courses_completed}
                  </p>
                </div>
              )}
              {viewingMember.projects_completed && (
                <div>
                  <strong>Projects Completed:</strong>
                  <p className="mt-1 whitespace-pre-line text-gray-700">
                    {viewingMember.projects_completed}
                  </p>
                </div>
              )}
              {viewingMember.volunteering_work && (
                <div>
                  <strong>Volunteering Work:</strong>
                  <p className="mt-1 whitespace-pre-line text-gray-700">
                    {viewingMember.volunteering_work}
                  </p>
                </div>
              )}
            </div>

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

      {/* Chat modal */}
      {chatWithMember && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
          <div className="bg-white p-6 rounded shadow-lg w-11/12 max-w-3xl max-h-[80vh] overflow-auto relative">
            <button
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
    </div>
  );
}