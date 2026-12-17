import React, { useState } from "react";
import { apiFetch } from "../apiClient";

export default function StudentSubscribePage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubscribe() {
  setLoading(true);
  setError(null);
  try {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("No auth token found");

    // $8/month Student Premium (AI resume tailoring + mini courses)
    const res = await apiFetch("/ai-resume/checkout", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ kind: "subscription" }),
    });

    if (!res.ok) throw new Error("Failed to create checkout session");
    const data = await res.json();
    window.location.href = data.url;
  } catch (err: any) {
    setError(err.message || "Unknown error");
    setLoading(false);
  }
}


  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">YPropel Student Premium</h1>
      <p>
        AI resume tailoring for every job (with a gap analysis and interview guide), plus premium mini
        courses, for just <strong>$8/month</strong>.
      </p>
      {error && <p className="text-red-600">{error}</p>}
      <button
        onClick={handleSubscribe}
        disabled={loading}
        className="mt-4 px-6 py-3 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
      >
        {loading ? "Redirecting..." : "Subscribe"}
      </button>
    </div>
  );
}
