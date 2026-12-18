import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "../apiClient";

type MyResume = {
  resume_url: string | null;
  resume_visible_to_employers: boolean;
  latest: { id: number; file_name: string; created_at: string } | null;
};

// Resume upload box for the profile page.
// Members upload a resume and choose whether premium employers can see it.
export default function ProfileResumeUpload() {
  const [data, setData] = useState<MyResume | null>(null);
  const [visible, setVisible] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const token = () => (typeof window !== "undefined" ? localStorage.getItem("token") : null);

  const load = async () => {
    const t = token();
    if (!t) return;
    const res = await apiFetch("/members/my-resume", {
      headers: { Authorization: `Bearer ${t}` },
    });
    if (res.ok) {
      const d: MyResume = await res.json();
      setData(d);
      // New uploaders default to "on"; existing resumes keep their saved setting
      setVisible(d.resume_url ? d.resume_visible_to_employers : true);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const t = token();
    if (!t) return;

    setUploading(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("visible_to_employers", visible ? "true" : "false");
      formData.append("resume", file);
      const res = await apiFetch("/members/resumes", {
        method: "POST",
        headers: { Authorization: `Bearer ${t}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Upload failed");
      }
      setMessage("Resume uploaded!");
      await load();
    } catch (err: any) {
      setMessage("Upload failed: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const toggleVisible = async () => {
    const next = !visible;
    setVisible(next);
    if (!data?.resume_url) return; // saved together with the first upload
    const t = token();
    if (!t) return;
    const res = await apiFetch("/members/resume-visibility", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
      body: JSON.stringify({ visible: next }),
    });
    if (!res.ok) {
      setVisible(!next);
      setMessage("Could not save your choice. Please try again.");
    } else {
      setMessage(next ? "Employers can now see your resume." : "Your resume is now hidden from employers.");
    }
  };

  return (
    <div className="max-w-md mx-auto mt-10 p-4 border rounded bg-white">
      <h2 className="text-lg font-semibold text-gray-900">Your Resume</h2>
      <p className="text-sm text-gray-600 mt-1">
        Upload your resume (PDF or Word) so employers hiring on YPropel can find you.
      </p>

      {data?.resume_url ? (
        <div className="mt-3 flex items-center justify-between gap-3 p-3 rounded bg-gray-50 border">
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">
              {data.latest?.file_name || "Your resume"}
            </p>
            {data.latest?.created_at && (
              <p className="text-xs text-gray-500">
                Uploaded {new Date(data.latest.created_at).toLocaleDateString()}
              </p>
            )}
          </div>
          <a
            href={data.resume_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-blue-600 hover:underline shrink-0"
          >
            View
          </a>
        </div>
      ) : (
        <p className="mt-3 text-sm text-gray-500">No resume uploaded yet.</p>
      )}

      <div className="mt-4 flex items-start justify-between gap-4">
        <div>
          <span className="block text-sm font-medium text-gray-900">
            Let employers see my resume
          </span>
          <span className="block text-xs text-gray-600 mt-0.5">
            Companies with a premium YPropel plan can find and view your resume. You can turn
            this off any time.
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={visible}
          onClick={toggleVisible}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
            visible ? "bg-blue-600" : "bg-gray-300"
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
              visible ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept=".pdf,.doc,.docx"
        className="hidden"
        onChange={handleFile}
      />
      <button
        type="button"
        onClick={() => fileInput.current?.click()}
        disabled={uploading}
        className="mt-4 bg-blue-900 text-white px-4 py-2 rounded hover:bg-blue-800 disabled:opacity-50"
      >
        {uploading ? "Uploading..." : data?.resume_url ? "Replace Resume" : "Upload Resume"}
      </button>

      {message && <p className="mt-3 text-sm text-gray-700">{message}</p>}
    </div>
  );
}
