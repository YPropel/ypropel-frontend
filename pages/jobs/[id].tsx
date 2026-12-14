/* pages/jobs/[id].tsx */
/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Head from "next/head";
import { apiFetch } from "../../apiClient";
import { EasyApplyModal } from "../../components/EasyApplyModal";

type Job = {
  id: number;
  title: string;
  salary?: string | null;
  company: string;
  location: string;
  posted_at: string;
  description?: string;
  requirements?: string;
  apply_url?: string | null;
  country?: string;
  state?: string;
  city?: string;
  category?: string;
  categories?: string[];
};

function getPreviewDescription(text?: string, maxLength = 380) {
  const clean = (text || "").trim();
  if (!clean) return { preview: "", isTruncated: false };
  if (clean.length <= maxLength) {
    return { preview: clean, isTruncated: false };
  }
  const cut = clean.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  const safeCut = lastSpace > 200 ? cut.slice(0, lastSpace) : cut;
  return { preview: `${safeCut}...`, isTruncated: true };
}

export default function JobDetailsPage() {
  const router = useRouter();
  const { id } = router.query;
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [easyApplyJob, setEasyApplyJob] = useState<Job | null>(null);
  const [appliedJobIds, setAppliedJobIds] = useState<number[]>([]);
  const [appliedBanner, setAppliedBanner] = useState(false);

  const saveReturnTarget = (target: string) => {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.setItem("returnTo", target);
    } catch {}
  };

  // 1️⃣ Load the job
  useEffect(() => {
    if (!id) return;

    if (typeof window !== "undefined") {
      setIsGuest(!localStorage.getItem("token"));
    }

    (async () => {
      try {
        const res = await apiFetch(`/jobs/${id}`);
        if (!res.ok) throw new Error("Failed to fetch job");
        const data = await res.json();
        setJob(data);
      } catch (e) {
        console.error(e);
        setJob(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  // 2️⃣ Once job is loaded, record interest ONE time for signed-in users
  useEffect(() => {
    if (!job) return;
    if (typeof window === "undefined") return;

    const token = localStorage.getItem("token");
    if (!token) return;

    (async () => {
      try {
        await apiFetch(`/jobs/${job.id}/interest`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      } catch (err) {
        console.error("Failed to record job interest:", err);
      }
    })();
  }, [job]);

  const { preview: descriptionPreview, isTruncated } = useMemo(
    () => getPreviewDescription(job?.description),
    [job?.description]
  );

  if (loading)
    return (
      <div className="min-h-screen grid place-items-center text-gray-500">
        Loading job…
      </div>
    );
  if (!job)
    return (
      <div className="min-h-screen grid place-items-center text-gray-500">
        Job not found.
      </div>
    );

  const jobReturnPath = `/jobs/${job.id}`;
  const hasExternalApplyUrl =
    typeof job.apply_url === "string" && job.apply_url.trim().length > 0;
  const isApplied = appliedJobIds.includes(job.id);
  const jobCategories =
    Array.isArray(job.categories) && job.categories.length > 0
      ? job.categories
      : job.category
      ? [job.category]
      : [];

  return (
    <>
      <Head>
        <title>{`${job.title}${job.company ? " — " + job.company : ""} | YPropel`}</title>
        <meta
          name="description"
          content={`Apply for ${job.title}${job.company ? " at " + job.company : ""} on YPropel`}
        />
      </Head>

      <main className="min-h-screen bg-gray-50">
        <div className="mx-auto max-w-4xl px-4 py-8">
          <div className="mb-6">
            <Link href="/jobs" className="text-sm text-blue-700 hover:underline">
              ← Back to jobs
            </Link>
          </div>

          <header className="bg-white border rounded-xl p-6 shadow-sm">
            <h1 className="text-3xl font-bold text-blue-900">{job.title}</h1>
            <div className="mt-2 text-gray-700 flex flex-wrap items-center gap-x-3 gap-y-1">
              {job.company && <span className="font-medium">{job.company}</span>}
              {job.location && <span>{job.location}</span>}
              {job.salary && <span>• {job.salary}</span>}
              {(job.city || job.state || job.country) && (
                <span>
- {[job.city, job.state, job.country].filter(Boolean).join(", ")}
                </span>
              )}
              {jobCategories.length > 0 && (
                <span>• {jobCategories.join(", ")}</span>
              )}
              {job.posted_at && (
                <span className="text-gray-500 text-sm">
- Posted {new Date(job.posted_at).toLocaleDateString()}
                </span>
              )}
            </div>

            {appliedBanner && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
                Application submitted! Your resume and note have been sent to{" "}
                {job.company || "the hiring team"} on YPropel.
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {isGuest ? (
                <Link
                  href={`/main?next=${jobReturnPath}&redirect=${jobReturnPath}`}
                  onClick={() => saveReturnTarget(jobReturnPath)}
                  className="inline-flex items-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 py-3"
                >
                  Sign Up Free to Apply
                </Link>
              ) : isApplied ? (
                <span className="inline-flex items-center rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 font-semibold px-5 py-3">
                  Applied ✓
                </span>
              ) : hasExternalApplyUrl ? (
                <>
                  <a
                    href={job.apply_url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 py-3"
                  >
                    Apply Now
                  </a>
                  <button
                    type="button"
                    onClick={() => setEasyApplyJob(job)}
                    className="inline-flex items-center rounded-lg border border-emerald-600 text-emerald-700 hover:bg-emerald-50 font-semibold px-5 py-3"
                  >
                    Easy Apply on YPropel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setEasyApplyJob(job)}
                  className="inline-flex items-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 py-3"
                >
                  Easy Apply
                </button>
              )}
            </div>
          </header>

          <section className="mt-6 bg-white border rounded-xl p-6 shadow-sm space-y-6">
            {isGuest ? (
              <div className="space-y-4">
                {descriptionPreview && (
                  <div className="relative">
                    <h2 className="font-semibold text-blue-900 mb-2">
                      Role Overview
                    </h2>
                    <p className="whitespace-pre-line text-gray-800">
                      {descriptionPreview}
                    </p>
                    {(isTruncated || job.requirements) && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-white to-transparent" />
                    )}
                  </div>
                )}

                <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-emerald-50 p-6 text-center space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                    Free Member Preview
                  </p>
                  <h2 className="text-lg font-bold text-blue-900">
                    Create a free YPropel account to view full requirements &amp; apply
                  </h2>
                  <p className="text-sm text-gray-600 max-w-lg mx-auto">
                    Join students and early-career professionals to unlock
                    direct application links, full role details, and employer
                    pipeline matching.
                  </p>
                  <div className="pt-1">
                    <Link
                      href={`/main?next=${jobReturnPath}&redirect=${jobReturnPath}`}
                      onClick={() => saveReturnTarget(jobReturnPath)}
                      className="inline-block rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                    >
                      Sign Up Free to Apply →
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {job.description && (
                  <div>
                    <h2 className="font-semibold text-blue-900 mb-2">
                      Description
                    </h2>
                    <p className="whitespace-pre-line text-gray-800">
                      {job.description}
                    </p>
                  </div>
                )}
                {job.requirements && (
                  <div>
                    <h2 className="font-semibold text-blue-900 mb-2">
                      Requirements
                    </h2>
                    <p className="whitespace-pre-line text-gray-800">
                      {job.requirements}
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {easyApplyJob && (
        <EasyApplyModal
          job={{
            id: easyApplyJob.id,
            title: easyApplyJob.title,
            company: easyApplyJob.company,
            category: easyApplyJob.categories?.[0] || easyApplyJob.category,
          }}
          editProfilePath="/profile"
          onClose={() => setEasyApplyJob(null)}
          onApplied={(appliedId) => {
            setAppliedJobIds((prev) =>
              prev.includes(appliedId) ? prev : [...prev, appliedId]
            );
            setAppliedBanner(true);
          }}
        />
      )}
    </>
  );
}