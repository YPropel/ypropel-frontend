import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { apiFetch } from "../apiClient";

const SubscriptionSuccess = () => {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!router.isReady) return;

    const verifyAndActivateSubscription = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) {
          setError("User not logged in.");
          setLoading(false);
          return;
        }

        const sessionId =
          typeof router.query.session_id === "string"
            ? router.query.session_id
            : typeof router.query.sessionId === "string"
            ? router.query.sessionId
            : null;

        // Step 1: Check current user status
        const response = await apiFetch("/users/me", {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
          setError("Failed to verify subscription.");
          setLoading(false);
          return;
        }

        const userData = await response.json();

        if (!userData.is_company_premium) {
          // Step 2: Confirm with Stripe sessionId and activate company premium status
          const setPremiumResponse = await apiFetch("/users/set-company-premium", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              sessionId,
              subscriptionType: "company",
            }),
          });

          if (!setPremiumResponse.ok) {
            const errData = await setPremiumResponse.json().catch(() => ({}));
            setError(errData.error || "Failed to activate company premium status.");
            setLoading(false);
            return;
          }
        }

        // Clear any pending job draft after subscription confirmation
        sessionStorage.removeItem("pendingJobPost");
        setLoading(false);
      } catch {
        setError("An error occurred. Please try again.");
        setLoading(false);
      }
    };

    verifyAndActivateSubscription();
  }, [router.isReady, router.query.session_id, router.query.sessionId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Activating your Pipeline &amp; Recruiting Plan...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-center px-6">
        <h1 className="text-2xl font-bold text-red-600 mb-4">Oops!</h1>
        <p className="mb-6">{error}</p>
        <button
          onClick={() => router.push("/subscription")}
          className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white text-center px-6">
      <h1 className="text-3xl font-bold text-green-600 mb-4">Subscription Successful!</h1>
      <p className="text-lg text-gray-700 max-w-xl mb-6">
        Welcome to the YPropel Pipeline &amp; Recruiting Plan ($249/mo). You now have unlimited active job posts, unlimited candidates per talent pool, and full pipeline outreach.
      </p>
      <div className="flex flex-wrap gap-4 justify-center">
        <button
          onClick={() => router.push("/postjob")}
          className="px-6 py-2.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition"
        >
          Post a Job Now
        </button>
        <button
          onClick={() => router.push("/pipeline-pillars")}
          className="px-6 py-2.5 bg-gray-100 text-gray-800 font-semibold rounded-lg hover:bg-gray-200 transition"
        >
          Open Talent Pipelines
        </button>
      </div>
    </div>
  );
};

export default SubscriptionSuccess;