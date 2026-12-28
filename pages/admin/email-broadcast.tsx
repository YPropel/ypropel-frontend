// pages/admin/email-broadcast.tsx

import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { apiFetch } from "../../apiClient";

interface BroadcastResult {
  success: boolean;
  sent: number;
  failed: number;
  skipped?: number;
  total: number;
}

interface PipelinePillar {
  slug: string;
  label: string;
  short_label?: string;
}

interface PipelineAudience {
  total: number;
  unsubscribed: number;
  willReceive: number;
}

export default function AdminEmailBroadcastPage() {
  const router = useRouter();

  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [recipientEmails, setRecipientEmails] = useState("");
  const [jobId, setJobId] = useState("");
  const [subject, setSubject] = useState("");
  const [htmlBody, setHtmlBody] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [result, setResult] = useState<BroadcastResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pillars, setPillars] = useState<PipelinePillar[]>([]);
  const [pipelineSlug, setPipelineSlug] = useState("");
  const [audience, setAudience] = useState<PipelineAudience | null>(null);
  const [testMessage, setTestMessage] = useState<string | null>(null);

  // Check if user is admin using localStorage role
  useEffect(() => {
    if (typeof window === "undefined") return;

    const role = localStorage.getItem("role");
    if (role === "admin") {
      setIsAdmin(true);
    } else {
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    apiFetch("/pipeline-pillars")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setPillars(Array.isArray(data) ? data : []))
      .catch(() => setPillars([]));
  }, [isAdmin]);

  // Count who a pipeline email would reach before anything is sent
  useEffect(() => {
    setAudience(null);
    setError(null);
    if (!pipelineSlug) return;

    let cancelled = false;
    apiFetch(
      `/admin/email/pipeline-audience?slug=${encodeURIComponent(pipelineSlug)}`,
      { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
    )
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!cancelled) setAudience(data);
      })
      .catch(() => {
        if (!cancelled) {
          setError(
            "Could not count this pipeline's members. Log in again, or check that the backend update is live."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pipelineSlug]);

  const selectedPillar = pillars.find((p) => p.slug === pipelineSlug);
  const pipelineName = selectedPillar?.short_label || selectedPillar?.label || "";

  const parsedRecipients = recipientEmails
    .split(/[\s,;<>"]+/)
    .map((email) => email.trim())
    .filter((email) => email.includes("@"));

  const cleanJobId = jobId.trim();
  const previewSubject =
    cleanJobId && subject.trim() && !subject.includes(`#${cleanJobId}`)
      ? `${subject.trim()} [Job #${cleanJobId}]`
      : subject.trim();

  const sendEmail = async (isTest: boolean) => {
    setError(null);
    setTestMessage(null);
    setResult(null);

    if (!subject.trim() || !htmlBody.trim()) {
      setError("Subject and message body are required.");
      return;
    }

    if (typeof window === "undefined") {
      setError("This action must be performed in the browser.");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      setError("You must be logged in as an admin to send emails. Please log in again.");
      return;
    }

    if (!isTest) {
      if (pipelineSlug && !audience) {
        setError("Wait until the number of pipeline members is shown.");
        return;
      }
      const who = pipelineSlug
        ? `${audience?.willReceive} ${pipelineName} pipeline member(s)`
        : parsedRecipients.length > 0
        ? `${parsedRecipients.length} specific recipient(s)`
        : "ALL opted-in YPropel members";
      if (!window.confirm(`Send "${previewSubject}" to ${who}?`)) return;
    }

    const path = isTest
      ? "/admin/email/broadcast-test"
      : pipelineSlug
      ? "/admin/email/pipeline-broadcast"
      : "/admin/email/broadcast";

    try {
      setIsSending(true);

      const res = await apiFetch(path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          subject,
          htmlBody,
          ...(cleanJobId ? { jobId: cleanJobId } : {}),
          ...(pipelineSlug
            ? { pipelineSlug }
            : parsedRecipients.length > 0
            ? { recipientEmails: parsedRecipients }
            : {}),
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to send broadcast email.");
      }

      const data = await res.json();
      if (isTest) {
        if (data.sent !== 1) throw new Error("The test email could not be sent.");
        setTestMessage("Test sent to your own email. Check your inbox.");
      } else {
        setResult(data);
      }
    } catch (err: any) {
      setError(err.message || "Unexpected error while sending broadcast.");
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendEmail(false);
  };

  if (isAdmin === null) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-600">
        Checking access…
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow p-6 text-center">
          <h1 className="text-xl font-semibold text-red-600">Access denied</h1>
          <p className="mt-2 text-gray-600">
            This page is for admins only. If you think this is a mistake, please log in with an admin account.
          </p>
          <button
            onClick={() => router.push("/")}
            className="mt-4 inline-flex items-center px-4 py-2 rounded-lg bg-blue-900 text-white text-sm font-semibold hover:bg-blue-950"
          >
            Go back to home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Simple header */}
      <header className="border-b bg-white">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/ypropel-logo.png" alt="YPropel" className="h-8 w-8" />
            <span className="font-semibold text-blue-900">YPropel Admin</span>
          </div>
          <button
            onClick={() => router.push("/")}
            className="text-sm text-gray-600 hover:text-blue-900"
          >
            Back to site
          </button>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-5xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-blue-900">Send Broadcast Email</h1>
        <p className="mt-1 text-sm text-gray-600">
          {pipelineSlug
            ? `Pipeline mode: this will send ONLY to ${pipelineName} pipeline members who have not unsubscribed.`
            : parsedRecipients.length > 0
            ? `Targeted mode: this will send ONLY to the ${parsedRecipients.length} email(s) listed below.`
            : "Broadcast mode: this will email all users who have marketing emails enabled. An unsubscribe link will be added automatically."}
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-6 bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4"
        >
          <div>
            <label
              htmlFor="pipeline"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Send to a pipeline (Optional)
            </label>
            <select
              id="pipeline"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
              value={pipelineSlug}
              onChange={(e) => setPipelineSlug(e.target.value)}
            >
              <option value="">No pipeline (use the box below, or all members)</option>
              {pillars.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.short_label || p.label}
                </option>
              ))}
            </select>
            {audience && (
              <p className="mt-1 text-xs text-gray-600">
                <strong>{audience.willReceive}</strong> will get this email.{" "}
                {audience.total} are in this pipeline and {audience.unsubscribed}{" "}
                unsubscribed.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Specific Recipients (Optional — leave blank to send to all opted-in members)
              </label>
              <textarea
                className="w-full min-h-[76px] rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900 disabled:bg-gray-100"
                disabled={Boolean(pipelineSlug)}
                value={recipientEmails}
                onChange={(e) => setRecipientEmails(e.target.value)}
                placeholder="Paste comma- or newline-separated emails (e.g. candidate1@email.com, candidate2@email.com)"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Job ID (Optional)
              </label>
              <input
                type="text"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
                value={jobId}
                onChange={(e) => setJobId(e.target.value)}
                placeholder="e.g. 5197"
              />
              <p className="mt-1 text-xs text-gray-500">
                Appends <code>[Job #ID]</code> to the subject &amp; prevents duplicate sends for this job.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Subject
            </label>
            <input
              type="text"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Action needed: Complete your YPropel profile for the Houston Accountant role"
            />
            {previewSubject && (
              <p className="mt-1 text-xs text-gray-500">
                Final subject preview: <span className="font-medium text-gray-700">{previewSubject}</span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Message (Plain text paragraphs or HTML allowed — use <code>{"{name}"}</code> for first name)
            </label>
            <textarea
              className="w-full min-h-[200px] rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
              value={htmlBody}
              onChange={(e) => setHtmlBody(e.target.value)}
              placeholder={`Hi {name},\n\nWe received your resume and added you to the Accounting & Finance candidate pipeline on YPropel!\n\nTake 60 seconds to finish your profile details here so hiring teams can match you to the Houston Accountant role and similar openings:\nhttps://www.ypropel.com/profile?onboarding=pipeline\n\nBest,\nRania\nFounder, YPropel.com`}
            />
            <p className="mt-1 text-xs text-gray-500">
              Blank lines automatically convert into spaced paragraphs, <code>{"{name}"}</code> is replaced with each user&apos;s first name, and an unsubscribe link is appended automatically.
            </p>
          </div>

          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {testMessage && (
            <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {testMessage}
            </div>
          )}

          {result && (
            <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              Email broadcast completed. Sent: <strong>{result.sent}</strong>, Skipped (already sent):{" "}
              <strong>{result.skipped ?? 0}</strong>, Failed: <strong>{result.failed}</strong>, Total considered:{" "}
              <strong>{result.total}</strong>.
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-gray-500">
              {pipelineSlug
                ? `✅ Sending only to the ${pipelineName} pipeline.`
                : parsedRecipients.length > 0
                ? `✅ Sending only to ${parsedRecipients.length} specified recipient(s).`
                : "⚠️ Leave Specific Recipients blank ONLY if you intend to email all members."}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => sendEmail(true)}
                disabled={isSending}
                className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-semibold text-blue-900 border border-blue-900 hover:bg-blue-50 disabled:opacity-50"
              >
                Send me a test
              </button>
              <button
                type="submit"
                disabled={isSending || Boolean(pipelineSlug && !audience)}
                className={`inline-flex items-center px-4 py-2 rounded-lg text-sm font-semibold text-white ${
                  isSending
                    ? "bg-gray-400 cursor-not-allowed"
                    : "bg-blue-900 hover:bg-blue-950"
                }`}
              >
                {isSending
                  ? "Sending…"
                  : pipelineSlug
                  ? audience
                    ? `Send to ${audience.willReceive} pipeline member(s)`
                    : "Counting members…"
                  : parsedRecipients.length > 0
                  ? `Send to ${parsedRecipients.length} recipient(s)`
                  : "Send broadcast"}
              </button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}