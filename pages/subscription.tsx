//------- Page: subscription for companies to post jobs & access unlimited talent pools
//-------------------------

import React, { useState } from "react";
import { apiFetch } from "../apiClient";

const SubscriptionPage = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubscribe = async () => {
    setError(null);
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setError("Please log in to subscribe.");
        return;
      }

      setLoading(true);
      const response = await apiFetch("/payment/create-subscription-checkout-session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          subscriptionType: "company",
        }),
      });

      const data = await response.json();
      if (response.ok && data.url) {
        window.location.href = data.url;
      } else {
        setError(data.error || "Unable to start checkout session.");
        setLoading(false);
      }
    } catch (err) {
      console.error("Subscription failed:", err);
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-6">
      <div className="max-w-5xl w-full grid md:grid-cols-2 gap-10 bg-white rounded-2xl shadow-xl p-10">
        {/* Left Column: Content */}
        <div>
          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-blue-700 bg-blue-50 px-3 py-1 rounded-full mb-3">
            Pipeline &amp; Recruiting Plan
          </span>
          <h1 className="text-4xl font-bold text-blue-900 mb-4">
            Supercharge Your Hiring
          </h1>
          <p className="text-gray-600 mb-6 text-lg">
            Unlock unlimited active job posts, unlimited candidates in every talent pool, and direct pipeline outreach to pre-vetted student and early-career talent.
          </p>

          <ul className="list-disc list-inside text-gray-700 space-y-2 mb-6">
            <li>Unlimited active job &amp; internship postings</li>
            <li>Unlimited candidates per talent pool</li>
            <li>Direct pipeline outreach to opted-in candidates</li>
            <li>Featured visibility &amp; priority candidate matching</li>
            <li>Branded company profile</li>
            <li>Cancel anytime</li>
          </ul>

          <div className="text-3xl font-bold text-green-600 mb-4">
            $249 <span className="text-base font-normal text-gray-500">/ month</span>
          </div>

          {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

          <button
            onClick={handleSubscribe}
            disabled={loading}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl shadow-md transition"
          >
            {loading ? "Redirecting to Stripe..." : "Subscribe Now — $249/mo"}
          </button>

          <p className="text-xs text-gray-400 mt-2">Secured by Stripe. Cancel anytime.</p>
        </div>

        {/* Right Column: Visual */}
        <div className="flex items-center justify-center">
          <img
            src="/images/featured-job-illustration.png"
            alt="Featured Job Listing Illustration"
            className="w-full h-auto rounded-xl shadow-sm"
          />
        </div>
      </div>
    </div>
  );
};

export default SubscriptionPage;