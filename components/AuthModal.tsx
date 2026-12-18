/* components/AuthModal.tsx */
/* eslint-disable @next/next/no-img-element */
declare global {
  interface Window {
    google: any;
  }
}

import React, { useEffect, useState } from "react";
import { apiFetch } from "../apiClient";

const GOOGLE_CLIENT_ID =
  "914673158285-2kvn5lcd073aflv4smut843b1jh74k6t.apps.googleusercontent.com";

const EXPERIENCE_LEVELS = [
  "University/College Student",
  "High School Student",
  "Vocational Student (Trade School)",
  "Postgraduate Student (Master’s/PhD)",
  "Graduate",
  "Entry-Level Professional",
  "Mid-Level Professional",
  "Experienced",
  "Other",
];

function looksLikeRandomMash(rawName: string): boolean {
  const tokens = rawName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const allowedClusters = [
    "sch",
    "tch",
    "ght",
    "chr",
    "str",
    "thr",
    "nth",
    "rth",
    "ndy",
    "lph",
  ];

  return tokens.some((word) => {
    const cleaned = word.toLowerCase().replace(/[^a-z]/g, "");
    if (!cleaned) return true;
    const consonantRuns = cleaned.match(/[^aeiouy]{4,}/g) || [];
    return consonantRuns.some(
      (run) => !allowedClusters.some((cluster) => run.includes(cluster))
    );
  });
}

type AuthModalProps = {
  isOpen: boolean;
  initialMode?: "signup" | "login";
  contextTitle?: string;
  contextSubtitle?: string;
  pipelineRole?: string | null;
  jobId?: number | null;
  returnToPath?: string;
  onClose: () => void;
  onSuccess: () => void;
};

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode = "signup",
  contextTitle = "Apply to this role",
  contextSubtitle = "Enter your details to continue to the application.",
  pipelineRole = null,
  jobId = null,
  returnToPath = "/",
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<"signup" | "login">(initialMode);
  const [loginData, setLoginData] = useState({ email: "", password: "" });
  const [loginUnverifiedEmail, setLoginUnverifiedEmail] = useState<string | null>(
    null
  );
  const [signUpData, setSignUpData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    experienceLevel: "",
  });
  const [honeypot, setHoneypot] = useState("");
  const [formMountedAt, setFormMountedAt] = useState<number>(() => Date.now());
  const [verificationSent, setVerificationSent] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [signUpError, setSignUpError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalizedRole =
    typeof pipelineRole === "string" && pipelineRole.trim()
      ? pipelineRole.trim()
      : null;
  const roleLabel = normalizedRole || "similar roles";

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setSignUpError(null);
      setResendMessage(null);
      setLoginUnverifiedEmail(null);
      setVerificationSent(false);
      setFormMountedAt(Date.now());
    }
  }, [isOpen, initialMode]);

  const persistSessionAndFinish = (data: any, isNewSignUp = false) => {
    if (typeof window !== "undefined") {
      if (data.token) localStorage.setItem("token", data.token);
      if (data.user?.id !== undefined) {
        localStorage.setItem("userId", data.user.id.toString());
      }
      if (data.user?.name) localStorage.setItem("userName", data.user.name);
      localStorage.setItem("role", data.user?.is_admin ? "admin" : "user");
      localStorage.setItem(
        "accountType",
        data.user?.account_type || "member"
      );
      try {
        sessionStorage.removeItem("returnTo");
      } catch {}
      window.dispatchEvent(new Event("login"));
    }
    if (isNewSignUp && data.isNewUser && data.user?.name) {
      alert(`Welcome ${data.user.name}!`);
    }
    onSuccess();
  };

  useEffect(() => {
    if (!isOpen || typeof window === "undefined" || !window.google) return;

    const handleGoogleCallback = async (response: any) => {
      const idToken = response?.credential;
      if (!idToken) {
        alert("Google sign-in failed: no token received");
        return;
      }
      try {
        const res = await apiFetch("/auth/google-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tokenId: idToken,
            pipelineRole: mode === "signup" ? normalizedRole : null,
            jobId: mode === "signup" ? jobId : null,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(`Google sign-in failed: ${data.error || "Unknown error"}`);
          return;
        }
        persistSessionAndFinish(data, mode === "signup");
      } catch (err) {
        alert(`Google sign-in error: ${(err as Error).message}`);
      }
    };

    const containers = document.querySelectorAll<HTMLElement>(
      "[data-modal-google-auth]"
    );
    containers.forEach((div) => (div.innerHTML = ""));

    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleGoogleCallback,
    });

    containers.forEach((div) =>
      window.google.accounts.id.renderButton(div, {
        theme: "outline",
        size: "large",
        width: 300,
      })
    );
  }, [isOpen, mode, verificationSent, normalizedRole, jobId]);

  if (!isOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginUnverifiedEmail(null);
    setSubmitting(true);
    try {
      const res = await apiFetch("/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403 && data.requiresEmailVerification) {
          setLoginUnverifiedEmail(loginData.email.trim());
          return;
        }
        alert(`Login failed: ${data.error || "Unknown error"}`);
        return;
      }
      persistSessionAndFinish(data, false);
    } catch (err) {
      alert(`Login error: ${(err as Error).message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignUpError(null);
    setResendMessage(null);

    const elapsedMs = Date.now() - formMountedAt;
    if (honeypot.trim() !== "") {
      setSignUpError("Unable to complete sign-up. Please try again.");
      return;
    }
    if (elapsedMs < 2500) {
      setSignUpError(
        "Please take a moment to complete your details before submitting."
      );
      return;
    }
    if (looksLikeRandomMash(signUpData.name)) {
      setSignUpError("Please enter your real full name.");
      return;
    }
    if (signUpData.password.length < 7) {
      setSignUpError("Password must be at least 7 characters.");
      return;
    }
    if (signUpData.password !== signUpData.confirmPassword) {
      setSignUpError("Passwords do not match!");
      return;
    }
    if (!signUpData.experienceLevel) {
      setSignUpError("Please select your level of experience!");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch("/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: signUpData.name.trim(),
          email: signUpData.email.trim(),
          password: signUpData.password,
          experience_level: signUpData.experienceLevel,
          pipelineRole: normalizedRole,
          jobId,
          accountType: "member",
          redirectTo: returnToPath,
          website: honeypot,
          elapsedMs,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSignUpError(data.error || "Sign-up failed. Please try again.");
        return;
      }
      if (data.requiresEmailVerification || !data.token) {
        setVerificationSent(true);
        return;
      }
      persistSessionAndFinish(data, true);
    } catch (err) {
      setSignUpError(`Sign-up error: ${(err as Error).message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async (targetEmail: string) => {
    const cleanEmail = targetEmail.trim();
    if (!cleanEmail) return;
    setResendingVerification(true);
    setResendMessage(null);
    setSignUpError(null);
    try {
      const res = await apiFetch("/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, redirectTo: returnToPath }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSignUpError(data.error || "Could not resend confirmation email.");
        return;
      }
      setResendMessage(
        data.message ||
          "Confirmation email resent. Check your inbox and spam/junk folder."
      );
    } catch (err) {
      setSignUpError(`Failed to resend email: ${(err as Error).message}`);
    } finally {
      setResendingVerification(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-3.5 text-xl text-gray-400 hover:text-gray-700"
        >
          ×
        </button>

        <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
          Quick Apply
        </span>
        <h2 className="mt-2 text-lg font-bold text-blue-900 pr-6">
          {contextTitle}
        </h2>
        <p className="mt-1 text-xs text-gray-600">{contextSubtitle}</p>

        <div className="flex mt-4 mb-3 border-b border-gray-200">
          <button
            type="button"
            onClick={() => {
              setSignUpError(null);
              setResendMessage(null);
              setLoginUnverifiedEmail(null);
              setMode("signup");
            }}
            className={`flex-1 py-2 text-center font-semibold text-sm ${
              mode === "signup"
                ? "border-b-4 border-emerald-600 text-blue-900"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            New here
          </button>
          <button
            type="button"
            onClick={() => {
              setSignUpError(null);
              setResendMessage(null);
              setLoginUnverifiedEmail(null);
              setMode("login");
            }}
            className={`flex-1 py-2 text-center font-semibold text-sm ${
              mode === "login"
                ? "border-b-4 border-blue-900 text-blue-900"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            I have an account
          </button>
        </div>

        {mode === "signup" ? (
          verificationSent ? (
            <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm">
              <h3 className="font-bold text-emerald-900">Check your inbox</h3>
              <p className="text-xs text-emerald-800">
                We sent a verification link to{" "}
                <span className="font-semibold">{signUpData.email}</span>.
                Please verify your email first, then click{" "}
                <strong>I have an account</strong> above to log in and finish applying.
              </p>
              <p className="rounded bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs text-amber-900">
                Check your <span className="font-semibold">spam or junk folder</span>{" "}
                if you don&apos;t see it.
              </p>
              {resendMessage && (
                <p className="rounded bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700">
                  {resendMessage}
                </p>
              )}
              <button
                type="button"
                onClick={() => handleResendVerification(signUpData.email)}
                disabled={resendingVerification}
                className="rounded bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {resendingVerification
                  ? "Resending..."
                  : "Resend Confirmation Email"}
              </button>
            </div>
          ) : (
            <>
              {signUpError && (
                <div className="mb-3 rounded border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  {signUpError}
                </div>
              )}

              <div className="mb-2.5">
                <div
                  data-modal-google-auth
                  className="flex justify-center"
                ></div>
              </div>

              <div className="relative my-2.5 flex items-center">
                <div className="flex-grow border-t border-gray-200" />
                <span className="mx-2.5 text-[11px] uppercase tracking-wider text-gray-400">
                  or with email
                </span>
                <div className="flex-grow border-t border-gray-200" />
              </div>

              <form onSubmit={handleSignUpSubmit} className="space-y-2">
                <input
                  type="text"
                  placeholder="Full name"
                  value={signUpData.name}
                  onChange={(e) => {
                    setSignUpError(null);
                    setSignUpData((p) => ({ ...p, name: e.target.value }));
                  }}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
                <input
                  type="email"
                  placeholder="Email address"
                  value={signUpData.email}
                  onChange={(e) => {
                    setSignUpError(null);
                    setSignUpData((p) => ({ ...p, email: e.target.value }));
                  }}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
                <input
                  type="password"
                  placeholder="Create password (7+ characters)"
                  value={signUpData.password}
                  onChange={(e) => {
                    setSignUpError(null);
                    setSignUpData((p) => ({ ...p, password: e.target.value }));
                  }}
                  minLength={7}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
                <input
                  type="password"
                  placeholder="Confirm password"
                  value={signUpData.confirmPassword}
                  onChange={(e) => {
                    setSignUpError(null);
                    setSignUpData((p) => ({
                      ...p,
                      confirmPassword: e.target.value,
                    }));
                  }}
                  minLength={7}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
                <select
                  value={signUpData.experienceLevel}
                  onChange={(e) => {
                    setSignUpError(null);
                    setSignUpData((p) => ({
                      ...p,
                      experienceLevel: e.target.value,
                    }));
                  }}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-700"
                >
                  <option value="">Select your current stage</option>
                  {EXPERIENCE_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>

                <div className="rounded-lg border border-blue-100 bg-blue-50/80 px-3 py-2 text-[11px] leading-relaxed text-blue-900">
                  By continuing, you agree to sign up for a free YPropel account
                  so you can track your applications. Your account sets{" "}
                  <span className="font-semibold">{roleLabel}</span> as a target
                  role, adds you to similar role pipelines, and sends you email
                  alerts for matching openings. You can change your target roles
                  or unsubscribe anytime. You also agree to our{" "}
                  <a
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline"
                  >
                    Terms
                  </a>
                  .
                </div>

                <input
                  type="text"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: "-9999px",
                    opacity: 0,
                    height: 0,
                  }}
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-lg font-semibold text-sm transition disabled:opacity-50"
                >
                  {submitting
                    ? "Continuing..."
                    : "Continue to application →"}
                </button>
              </form>
            </>
          )
        ) : (
          <>
            {loginUnverifiedEmail && (
              <div className="mb-3 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                <p>
                  Please verify{" "}
                  <span className="font-semibold">{loginUnverifiedEmail}</span>{" "}
                  before logging in. Check your inbox and spam/junk folder.
                </p>
                {resendMessage && (
                  <p className="rounded bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700">
                    {resendMessage}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => handleResendVerification(loginUnverifiedEmail)}
                  disabled={resendingVerification}
                  className="rounded bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {resendingVerification
                    ? "Resending..."
                    : "Resend Verification Email"}
                </button>
              </div>
            )}

            <div className="mb-2.5">
              <div data-modal-google-auth className="flex justify-center"></div>
            </div>

            <div className="relative my-2.5 flex items-center">
              <div className="flex-grow border-t border-gray-200" />
              <span className="mx-2.5 text-[11px] uppercase tracking-wider text-gray-400">
                or with email
              </span>
              <div className="flex-grow border-t border-gray-200" />
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-2">
              <input
                type="email"
                placeholder="Email address"
                value={loginData.email}
                onChange={(e) => {
                  setLoginUnverifiedEmail(null);
                  setLoginData((p) => ({ ...p, email: e.target.value }));
                }}
                required
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
              />
              <input
                type="password"
                placeholder="Password"
                value={loginData.password}
                onChange={(e) => {
                  setLoginUnverifiedEmail(null);
                  setLoginData((p) => ({ ...p, password: e.target.value }));
                }}
                required
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-900 hover:bg-blue-950 text-white py-2.5 rounded-lg font-semibold text-sm transition disabled:opacity-50"
              >
                {submitting ? "Logging in..." : "Log in & continue to application →"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};