import React, { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { apiFetch } from "../apiClient";

const EmployerSignup = () => {
  const router = useRouter();
  const redirectPath =
    typeof router.query.redirect === "string" && router.query.redirect.startsWith("/")
      ? router.query.redirect
      : "/CreateCompany";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [verificationSent, setVerificationSent] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !email.trim() || !password) {
      setError("Full name, work email, and password are required.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiFetch("/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          accountType: "employer",
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Failed to create employer account.");
        return;
      }

      if (data.requiresEmailVerification) {
        setVerificationSent(true);
        return;
      }

      if (data.token) {
        localStorage.setItem("token", data.token);
        if (data.user) {
          localStorage.setItem("user", JSON.stringify(data.user));
          localStorage.setItem("userId", String(data.user.id));
        }
        router.push(redirectPath);
      }
    } catch (err) {
      console.error("Employer signup error:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setResendMessage(null);
    setError(null);

    try {
      const response = await apiFetch("/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not resend verification email.");
        return;
      }

      setResendMessage(data.message || "Verification email resent.");
    } catch (err) {
      console.error("Resend verification error:", err);
      setError("Failed to resend email. Please try again.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-xl">
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-blue-900 to-blue-600 px-6 py-8 text-white sm:px-10">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
              Step 1 of 2 • Employer Account
            </span>
            <h1 className="mt-1 text-3xl font-bold">Create an Employer Account</h1>
            <p className="mt-2 text-blue-100">
              Sign up with your work email to set up your company profile and reach early-career
              talent on YPropel.
            </p>
          </div>

          <div className="p-6 sm:p-10">
            {error && (
              <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
                {error}
              </div>
            )}

            {verificationSent ? (
              <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-6">
                <h2 className="text-xl font-bold text-emerald-900">Check your inbox</h2>
                <p className="text-emerald-800">
                  We sent a confirmation link to <span className="font-semibold">{email}</span>.
                  Click the link in that email to activate your account and continue to{" "}
                  <span className="font-semibold">Create Your Company Profile</span>.
                </p>

                {resendMessage && (
                  <p className="rounded-lg bg-white px-3 py-2 text-sm font-medium text-emerald-700">
                    {resendMessage}
                  </p>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resending}
                    className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {resending ? "Resending..." : "Resend Confirmation Email"}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label htmlFor="employer-name" className="mb-1 block font-semibold text-gray-800">
                    Your Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="employer-name"
                    type="text"
                    placeholder="Alex Morgan"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label htmlFor="employer-email" className="mb-1 block font-semibold text-gray-800">
                    Work Email <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="employer-email"
                    type="email"
                    placeholder="alex@company.com"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="employer-password"
                    className="mb-1 block font-semibold text-gray-800"
                  >
                    Password <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="employer-password"
                    type="password"
                    placeholder="At least 6 characters"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? "Creating Employer Account..." : "Continue to Email Confirmation"}
                </button>
              </form>
            )}

            <p className="mt-6 text-center text-sm text-gray-600">
              Already have an employer account?{" "}
              <Link
                href={`/?view=login&redirect=${encodeURIComponent(redirectPath)}`}
                className="font-semibold text-blue-600 hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployerSignup;