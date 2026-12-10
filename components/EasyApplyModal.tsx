import React, { useEffect, useState } from "react";
import { apiFetch } from "../apiClient";

type EasyApplyModalProps = {
  job: {
    id: number;
    title: string;
    company?: string;
  };
  onClose: () => void;
  onApplied: (jobId: number) => void;
};

export const EasyApplyModal: React.FC<EasyApplyModalProps> = ({
  job,
  onClose,
  onApplied,
}) => {
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savedResumeUrl, setSavedResumeUrl] = useState<string | null>(null);
  const [useNewResume, setUseNewResume] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;

    if (!token) {
      setLoadingProfile(false);
      setError("Please sign in to apply for this role.");
      return;
    }

    (async () => {
      try {
        const res = await apiFetch("/users/me", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (active) {
            const existingUrl = data?.resume_url || null;
            setSavedResumeUrl(existingUrl);
            setUseNewResume(!existingUrl);
          }
        }
      } catch (err) {
        console.error("Failed to load saved resume:", err);
      } finally {
        if (active) setLoadingProfile(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      setError("Please sign in to apply for this role.");
      return;
    }

    setSubmitting(true);
    try {
      let resumeUrlToUse = savedResumeUrl;

      if (useNewResume || !resumeUrlToUse) {
        if (!selectedFile) {
          setError("Please choose a resume file (PDF, DOC, or DOCX).");
          setSubmitting(false);
          return;
        }

        const formData = new FormData();
        formData.append("resume", selectedFile);

        const uploadRes = await apiFetch("/members/resumes", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        });

        const uploadData = await uploadRes.json();
        if (!uploadRes.ok) {
          throw new Error(uploadData.error || "Failed to upload resume.");
        }

        resumeUrlToUse =
          uploadData.resume_url ||
          uploadData.resumeUrl ||
          uploadData.resume?.url ||
          uploadData.url ||
          null;
      }

      const applyRes = await apiFetch(`/jobs/${job.id}/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          resumeUrl: resumeUrlToUse,
          note: note.trim(),
        }),
      });

      const applyData = await applyRes.json();
      if (!applyRes.ok) {
        throw new Error(applyData.error || "Failed to submit application.");
      }

      onApplied(job.id);
      onClose();
    } catch (err: any) {
      setError(err.message || "Something went wrong submitting your application.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-blue-900">
              Easy Apply on YPropel
            </h2>
            <p className="text-sm text-gray-600 mt-0.5">
              {job.title}
              {job.company ? ` — ${job.company}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-gray-400 hover:text-gray-700 text-lg leading-none"
          >
            ✕
          </button>
        </div>

        {loadingProfile ? (
          <p className="py-6 text-sm text-gray-500">Checking your profile...</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {savedResumeUrl && !useNewResume ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm">
                <p className="font-semibold text-emerald-900">
                  Saved resume ready
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Your application will include your saved YPropel resume.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs">
                  <a
                    href={savedResumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-emerald-700 underline hover:text-emerald-900"
                  >
                    View Saved Resume
                  </a>
                  <button
                    type="button"
                    onClick={() => setUseNewResume(true)}
                    className="text-gray-600 underline hover:text-gray-900"
                  >
                    Upload a different resume
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium text-gray-800 mb-1">
                  Upload Resume (PDF, DOC, DOCX)
                </label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="w-full rounded-lg border border-gray-300 p-2 text-sm text-gray-700"
                />
                {savedResumeUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setUseNewResume(false);
                      setSelectedFile(null);
                    }}
                    className="mt-1.5 text-xs text-gray-600 underline hover:text-gray-900"
                  >
                    Use my saved resume instead
                  </button>
                )}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-800 mb-1">
                Note to Hiring Team (Optional)
              </label>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share your major, graduation timeline, or why you're a great fit..."
                className="w-full rounded-lg border border-gray-300 p-2.5 text-sm text-gray-800"
              />
            </div>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Submit Application"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};