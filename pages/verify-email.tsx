import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { apiFetch } from "../apiClient";

const resolveSafePath = (value: unknown) => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return trimmed;
};

const VerifyEmail = () => {
  const router = useRouter();
  const [status, setStatus] = useState<"verifying" | "success" | "error">("verifying");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [isEmployer, setIsEmployer] = useState<boolean>(false);

  useEffect(() => {
    if (!router.isReady) return;

    let cancelled = false;
    let redirectTimer: ReturnType<typeof setTimeout> | null = null;

    const token = typeof router.query.token === "string" ? router.query.token : "";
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

        if (cancelled) return;

        if (!response.ok || !data.verified) {
          setStatus("error");
          setErrorMessage(data.error || "Invalid or expired verification link.");
          return;
        }

        if (data.token) {
          localStorage.setItem("token", data.token);
        }

        const userAccountType = data.user?.account_type || data.user?.accountType || "member";
        setIsEmployer(userAccountType === "employer");

        if (data.user) {
          localStorage.setItem("user", JSON.stringify(data.user));
          if (data.user.id !== undefined) {
            localStorage.setItem("userId", String(data.user.id));
          }
          if (data.user.name) {
            localStorage.setItem("userName", data.user.name);
          }
          localStorage.setItem("role", data.user.is_admin ? "admin" : "user");
          localStorage.setItem("accountType", userAccountType);
        }

        window.dispatchEvent(new Event("login"));

        let savedReturnTo: string | null = null;
        try {
          savedReturnTo = resolveSafePath(sessionStorage.getItem("returnTo"));
          sessionStorage.removeItem("returnTo");
        } catch {}

        const queryRedirect = resolveSafePath(router.query.redirect);
        const defaultDestination = userAccountType === "employer" ? "/CreateCompany" : "/";
        const destination = queryRedirect || savedReturnTo || defaultDestination;

        setStatus("success");
        redirectTimer = setTimeout(() => {
          if (!cancelled) {
            router.replace(destination);
          }
        }, 1200);
      } catch (err) {
        if (cancelled) return;
        console.error("Verify email error:", err);
        setStatus("error");
        setErrorMessage("Unable to verify email right now. Please try again.");
      }
    };

    verify();

    return () => {
      cancelled = true;
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [router.isReady, router.query.token, router.query.redirect, router]);

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-16">
      <div className="mx-auto max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        {status === "verifying" && (
          <>
            <h1 className="text-2xl font-bold text-gray-900">Confirming your email...</h1>
            <p className="mt-2 text-gray-600">
              Please wait a moment while we activate your YPropel account.
            </p>
          </>
        )}

        {status === "success" && (
          <>
            <h1 className="text-2xl font-bold text-emerald-700">Email Confirmed!</h1>
            <p className="mt-2 text-gray-600">
              {isEmployer
                ? "Your employer account is active. Redirecting you to set up your company profile..."
                : "Your account is active. Redirecting you now..."}
            </p>
          </>
        )}

        {status === "error" && (
          <>
            <h1 className="text-2xl font-bold text-red-700">Verification Failed</h1>
            <p className="mt-2 text-gray-600">{errorMessage}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/?view=signup"
                className="inline-block rounded-lg bg-blue-900 px-5 py-2.5 font-semibold text-white hover:bg-blue-950"
              >
                Member Sign Up
              </Link>
              <Link
                href="/employer-signup?redirect=%2FCreateCompany"
                className="inline-block rounded-lg bg-emerald-600 px-5 py-2.5 font-semibold text-white hover:bg-emerald-700"
              >
                Employer Sign Up
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyEmail;