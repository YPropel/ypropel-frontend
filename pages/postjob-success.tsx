import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { apiFetch } from "../apiClient";

const PostJobSuccess = () => {
  const router = useRouter();
  const hasProcessedRef = useRef(false);

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Confirming your $75 payment and publishing your job...");
  const [companyId, setCompanyId] = useState<string | null>(null);

  useEffect(() => {
    if (!router.isReady || hasProcessedRef.current) return;

    const sessionId =
      typeof router.query.session_id === "string"
        ? router.query.session_id
        : typeof router.query.sessionId === "string"
        ? router.query.sessionId
        : null;

    if (!sessionId) {
      setStatus("error");
      setMessage("Missing payment session ID.");
      return;
    }

    const rawPending =
      localStorage.getItem("pendingJobPost") ||
      sessionStorage.getItem("pendingJobPost");

    if (!rawPending) {
      setStatus("error");
      setMessage("No pending job post found. If your job was already published, check your company dashboard.");
      return;
    }

    hasProcessedRef.current = true;

    const finalizeJob = async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        setStatus("error");
        setMessage("Session expired. Please log in again.");
        return;
      }

      try {
        const pendingJob = JSON.parse(rawPending);

        const normalizedCategories: string[] = Array.isArray(pendingJob.categories)
          ? pendingJob.categories
              .map((c: unknown) => String(c || "").trim())
              .filter(Boolean)
          : pendingJob.category
          ? [String(pendingJob.category).trim()]
          : [];

        const response = await apiFetch("/companies/post-job", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ...pendingJob,
            category: normalizedCategories[0] || pendingJob.category || "",
            categories: normalizedCategories,
            planType: "pay_per_post",
            sessionId,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          setStatus("error");
          setMessage(data.error || "Payment received, but publishing the job failed.");
          return;
        }

        localStorage.removeItem("pendingJobPost");
        sessionStorage.removeItem("pendingJobPost");

        if (data.companyId) {
          const cid = String(data.companyId);
          setCompanyId(cid);
          localStorage.setItem("companyId", cid);
        }

        setStatus("success");
        setMessage("Payment confirmed! Your Single Featured Job Post ($75) is live for 30 days.");
      } catch {
        setStatus("error");
        setMessage("Something went wrong while publishing your paid job post.");
      }
    };

    finalizeJob();
  }, [router.isReady, router.query.session_id, router.query.sessionId]);

  return (
    <div className="container mx-auto max-w-lg p-8 mt-10 border rounded shadow-sm bg-white text-center">
      {status === "loading" && (
        <>
          <h2 className="text-xl font-bold text-gray-800">Finalizing Your Job Post...</h2>
          <p className="text-blue-600 mt-3">{message}</p>
        </>
      )}

      {status === "success" && (
        <>
          <h2 className="text-2xl font-bold text-green-600">Job Published!</h2>
          <p className="text-gray-700 mt-3">{message}</p>
          <button
            onClick={() => {
              const cid = companyId || localStorage.getItem("companyId");
              window.location.href = cid ? `/company/${cid}#posted-jobs` : "/";
            }}
            className="mt-6 px-5 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Back to Manage Jobs
          </button>
        </>
      )}

      {status === "error" && (
        <>
          <h2 className="text-2xl font-bold text-red-600">Publishing Issue</h2>
          <p className="text-gray-700 mt-3">{message}</p>
          <button
            onClick={() => {
              const cid = companyId || localStorage.getItem("companyId");
              window.location.href = cid ? `/company/${cid}#posted-jobs` : "/";
            }}
            className="mt-6 px-5 py-2 bg-gray-800 text-white rounded hover:bg-gray-900"
          >
            Back to Company Profile
          </button>
        </>
      )}
    </div>
  );
};

export default PostJobSuccess;