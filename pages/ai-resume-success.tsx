// pages/ai-resume-success.tsx
// Stripe sends members here after buying Premium or an AI resume credit pack.
// We confirm the payment, then send them back to the job they were on.
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { apiFetch } from "../apiClient";

export default function AiResumeSuccessPage() {
  const router = useRouter();
  const { session_id, job } = router.query;
  const ret = typeof router.query.return === "string" ? router.query.return : "";
  const returnPath = /^\/[a-zA-Z0-9\-_/?=&]*$/.test(ret) && !ret.startsWith("//") ? ret : "";
  const [state, setState] = useState<"loading" | "ok" | "pending" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!router.isReady || typeof session_id !== "string") return;
    const token = localStorage.getItem("token");
    if (!token) {
      setState("error");
      setMessage("Please log in again to finish activating your purchase.");
      return;
    }

    let tries = 0;
    const confirm = async () => {
      try {
        const res = await apiFetch("/ai-resume/confirm-checkout", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: session_id }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "We couldn't confirm your payment.");
        if (data.ok) {
          setState("ok");
          const jobId = typeof job === "string" && /^\d+$/.test(job) ? job : null;
          setTimeout(() => {
            router.replace(jobId ? `/jobs/${jobId}?aiTailor=1` : returnPath || "/jobs");
          }, 1500);
        } else if (tries++ < 5) {
          setState("pending");
          setTimeout(confirm, 2000);
        } else {
          setState("pending");
        }
      } catch (e: any) {
        setState("error");
        setMessage(e.message);
      }
    };
    confirm();
  }, [router.isReady, session_id, job, router, returnPath]);

  return (
    <main className="min-h-[60vh] grid place-items-center px-4">
      <div className="max-w-md text-center space-y-3">
        {state === "loading" && <p className="text-gray-600">Confirming your payment…</p>}
        {state === "ok" && (
          <>
            <h1 className="text-2xl font-bold text-blue-900">You&apos;re all set! ✨</h1>
            <p className="text-gray-700">Taking you back…</p>
          </>
        )}
        {state === "pending" && (
          <>
            <h1 className="text-xl font-bold text-blue-900">Payment is processing</h1>
            <p className="text-gray-700">
              This can take a minute. Your access will turn on automatically. You can go back to the job and try again shortly.
            </p>
            <Link href={typeof job === "string" ? `/jobs/${job}` : "/jobs"} className="text-blue-700 underline">
              Back to the job
            </Link>
          </>
        )}
        {state === "error" && (
          <>
            <h1 className="text-xl font-bold text-red-700">Something went wrong</h1>
            <p className="text-gray-700">{message}</p>
            <Link href="/jobs" className="text-blue-700 underline">
              Back to jobs
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
