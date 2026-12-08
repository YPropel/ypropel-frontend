import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "../apiClient";

type JobFair = {
  id: number;
  title: string;
  description: string;
  location: string;
  start_datetime: string;
  website: string;
  cover_image_url?: string;
};

type StateType = { name: string; abbreviation: string };

function getPreviewDescription(text: string, maxLength = 140) {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) {
    return { preview: clean, isTruncated: false };
  }
  const cut = clean.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  const safeCut = lastSpace > 80 ? cut.slice(0, lastSpace) : cut;
  return { preview: `${safeCut}...`, isTruncated: true };
}

export default function JobFairsPage() {
  const [jobFairs, setJobFairs] = useState<JobFair[]>([]);
  const [stateFilter, setStateFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [availableStates, setAvailableStates] = useState<StateType[]>([]);
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [isGuest, setIsGuest] = useState(false);

  const getStateNameByAbbreviation = (abbr: string) => {
    const found = availableStates.find((s) => s.abbreviation === abbr);
    return found ? found.name : abbr;
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsGuest(!localStorage.getItem("token"));
    }

    const fetchJobFairs = async () => {
      try {
        const res = await apiFetch("/job-fairs");
        const data = await res.json();
        setJobFairs(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch job fairs:", error);
      }
    };
    fetchJobFairs();
  }, []);

  useEffect(() => {
    const fetchStates = async () => {
      try {
        const res = await apiFetch("/us-states");
        const data = await res.json();
        setAvailableStates(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch states:", error);
      }
    };
    fetchStates();
  }, []);

  useEffect(() => {
    if (!stateFilter) {
      setAvailableCities([]);
      return;
    }

    const fetchCities = async () => {
      try {
        const res = await apiFetch(
          `/us-cities?state=${encodeURIComponent(stateFilter)}`
        );
        const data = await res.json();
        setAvailableCities(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch cities:", error);
      }
    };
    fetchCities();
  }, [stateFilter]);

  const filteredJobFairs = jobFairs
    .filter((job) => {
      const [stateName, city] = (job.location || "").split(" - ");
      const filterStateName = stateFilter
        ? getStateNameByAbbreviation(stateFilter)
        : "";
      const matchState = stateFilter ? stateName === filterStateName : true;
      const matchCity = cityFilter ? city === cityFilter : true;
      return matchState && matchCity;
    })
    .sort(
      (a, b) =>
        new Date(b.start_datetime).getTime() -
        new Date(a.start_datetime).getTime()
    );

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {isGuest && (
        <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-blue-900">
              Exploring YPropel Job Fairs as a Guest
            </p>
            <p className="text-xs text-blue-800 mt-0.5">
              Create a free account to view full event details, access
              registration links, and get matched with hiring teams.
            </p>
          </div>
          <Link
            href="/main?next=/job-fairs"
            className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Join Free / Sign In
          </Link>
        </div>
      )}

      <h1 className="text-3xl font-bold text-blue-900 mb-6">
        Explore Job Fairs
      </h1>

      <div className="flex gap-4 mb-6 flex-wrap">
        <select
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setCityFilter("");
          }}
          className="border px-3 py-2 rounded bg-white"
        >
          <option value="">All States</option>
          {availableStates.map((s) => (
            <option key={s.abbreviation} value={s.abbreviation}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="border px-3 py-2 rounded bg-white"
          disabled={!stateFilter}
        >
          <option value="" disabled>
            {stateFilter ? "Select a City" : "Choose a State First"}
          </option>
          {availableCities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {filteredJobFairs.length === 0 ? (
        <p className="text-gray-500">No job fairs found.</p>
      ) : (
        <ul className="space-y-6">
          {filteredJobFairs.map((job) => {
            const { preview, isTruncated } = getPreviewDescription(
              job.description
            );

            return (
              <li
                key={job.id}
                className="border rounded-lg p-5 shadow-sm bg-white"
              >
                <h2 className="text-xl font-semibold text-blue-900">
                  {job.title}
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  📍 {job.location} | 🕒{" "}
                  {new Date(job.start_datetime).toLocaleString()}
                </p>

                {isGuest ? (
                  <div className="mt-2 space-y-3">
                    <p className="text-sm text-gray-700">{preview}</p>
                    <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <span className="text-xs text-blue-900 font-medium">
                        {isTruncated
                          ? "Sign up free to read the full event details & unlock the registration link."
                          : "Sign up free to unlock the event website & registration link."}
                      </span>
                      <Link
                        href="/main?next=/job-fairs"
                        className="shrink-0 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 text-center"
                      >
                        Sign Up Free to Register →
                      </Link>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-gray-700 mt-2">
                      {job.description}
                    </p>
                    {job.website && (
                      <a
                        href={job.website}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 underline mt-2 inline-block text-sm font-medium"
                      >
                        Visit Website →
                      </a>
                    )}
                  </>
                )}

                <img
                  src={
                    job.cover_image_url ||
                    "https://via.placeholder.com/300x200?text=Job+Fair"
                  }
                  alt={job.title}
                  className="w-full max-w-sm mt-3 rounded"
                  onError={(e) => {
                    e.currentTarget.src =
                      "https://via.placeholder.com/300x200?text=Job+Fair";
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}