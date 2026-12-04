import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { apiFetch } from "../apiClient";

const VerifyEmail = () => {
  const router = useRouter();
  const [status, setStatus] = useState<"verifying" | "success" | "error">("verifying");
  const [errorMessage, setErrorMessage] = useState<string>("");

  useEffect(() => {
    if (!router.isReady) return;

    const token = typeof router.query.token === "string" ? router.query.token : "";
    const redirectPath =
      typeof router.query.redirect === "string" && router.query.redirect.startsWith("/")
        ? router.query.redirect
        : "/CreateCompany";

    if (!token) {
      setStatus("error");
      setErrorMessage("Missing verification token.");
      return;
    }

    const verify = async () => {
      try {
        const response = await apiFetch(
          `/auth/verify-email?token=${encodeURIComponent(token)}`,
          { method: "GET" }
        );
        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.verified) {
          setStatus("error");
          setErrorMessage(data.error || "Invalid or expired verification link.");
          return;
        }

        if (data.token) {
          localStorage.setItem("token", data.token);
        }
        if (data.user) {
          localStorage.setItem("user", JSON.stringify(data.user));
        }

        setStatus("success");
        setTimeout(() => {
          router.replace(redirectPath);
        }, 1200);
      } catch (err) {
        console.error("Verify email error:", err);
        setStatus("error");
        setErrorMessage("Unable to verify email right now. Please try again.");
      }
    };

    verify();
  }, [router]);

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-16">
      <div className="mx-auto max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        {status === "verifying" && (
          <>
            <h1 className="text-2xl font-bold text-gray-900">Confirming your email...</h1>
            <p className="mt-2 text-gray-600">
              Please wait a moment while we activate your YPropel employer account.
            </p>
          </>
        )}

        {status === "success" && (
          <>
            <h1 className="text-2xl font-bold text-emerald-700">Email Confirmed!</h1>
            <p className="mt-2 text-gray-600">
              Your employer account is active. Redirecting you to set up your company profile...
            </p>
          </>
        )}

        {status === "error" && (
          <>
            <h1 className="text-2xl font-bold text-red-700">Verification Failed</h1>
            <p className="mt-2 text-gray-600">{errorMessage}</p>
            <div className="mt-6">
              <Link
                href="/employer-signup?redirect=%2FCreateCompany"
                className="inline-block rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700"
              >
                Back to Employer Sign Up
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyEmail;