import React, { useEffect, useState } from "react";
import { apiFetch } from "../apiClient";

type SavedResume = {
  id: number;
  resume_url: string;
  file_name: string;
  created_at: string;
};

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
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [savedResumes, setSavedResumes] = useState<SavedResume[]>([]);
  const [selectedResumeUrl, setSelectedResumeUrl] = useState<string>("");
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
      setLoadingResumes(false);
      setError("Please sign in to apply for this role.");
      return;
    }

    (async () => {
      try {
        const res = await apiFetch("/members/resumes", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data: SavedResume[] = await res.json();
          if (active) {
            const list = Array.isArray(data) ? data : [];
            setSavedResumes(list);
            if (list.length > 0) {
              setSelectedResumeUrl(list[0].resume_url);
              setUseNewResume(false);
            } else {
              setUseNewResume(true);
            }
          }
        } else {
          if (active) setUseNewResume(true);
        }
      } catch {
        if (active) setUseNewResume(true);
      } finally {
        if (active) setLoadingResumes(false);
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
      let resumeUrlToUse = selectedResumeUrl;

      // 1. Upload new resume using exact ResumeManager endpoint if needed
      if (useNewResume || !resumeUrlToUse) {
        if (!selectedFile) {
          setError("Please select a resume file (PDF, DOC, or DOCX).");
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

        const uploadText = await uploadRes.text();
        let uploadData: any = {};
        try {
          uploadData = uploadText ? JSON.parse(uploadText) : {};
        } catch {
          throw new Error(
            `Resume upload returned non-JSON (${uploadRes.status}).`
          );
        }

        if (!uploadRes.ok) {
          throw new Error(uploadData.error || "Failed to upload resume.");
        }

        resumeUrlToUse = uploadData.resume_url;
      }

      // 2. Submit application linked to job.id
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

      const applyText = await applyRes.text();
      let applyData: any = {};
      try {
        applyData = applyText ? JSON.parse(applyText) : {};
      } catch {
        throw new Error(
          `Apply endpoint returned non-JSON (${applyRes.status}). Make sure your backend server was restarted.`
        );
      }

      if (!applyRes.ok) {
        throw new Error(applyData.error || "Failed to submit application.");
      }

      onApplied(job.id);
      onClose();
    } catch (err: any) {
      setError(err.message || "Something went wrong.");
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

        {loadingResumes ? (
          <p className="py-6 text-sm text-gray-500">Loading your resumes...</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {savedResumes.length > 0 && !useNewResume ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm space-y-2">
                <label className="block font-semibold text-emerald-900">
                  Select Saved Resume
                </label>
                <select
                  value={selectedResumeUrl}
                  onChange={(e) => setSelectedResumeUrl(e.target.value)}
                  className="w-full rounded border border-emerald-300 bg-white p-2 text-sm text-gray-800"
                >
                  {savedResumes.map((r) => (
                    <option key={r.id} value={r.resume_url}>
                      {r.file_name} (
                      {new Date(r.created_at).toLocaleDateString()})
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                  {selectedResumeUrl && (
                    <a
                      href={selectedResumeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-emerald-700 underline hover:text-emerald-900"
                    >
                      Preview Selected Resume
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setUseNewResume(true)}
                    className="text-gray-600 underline hover:text-gray-900"
                  >
                    + Upload a new resume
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
                {savedResumes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setUseNewResume(false);
                      setSelectedFile(null);
                    }}
                    className="mt-1.5 text-xs text-gray-600 underline hover:text-gray-900"
                  >
                    Choose from my saved resumes instead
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