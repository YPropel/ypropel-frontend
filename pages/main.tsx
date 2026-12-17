/* eslint-disable @next/next/no-img-element */
declare global {
  interface Window {
    google: any;
  }
}

import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Script from "next/script";
import { apiFetch } from "../apiClient";

enum AuthView {
  Login = "login",
  SignUp = "signup",
  ForgotPassword = "forgotPassword",
}

interface LandingPageProps {
  defaultAuthMode?: "login" | "signup";
}

const GOOGLE_CLIENT_ID =
  "914673158285-2kvn5lcd073aflv4smut843b1jh74k6t.apps.googleusercontent.com";

// Active Company Pipelines preview cards (0–5 years experience focus)
const activePipelinesPreview = [
  {
    company: "High-Growth Tech & Product Teams",
    focus: "0–5 Yrs Experience & Interns",
    primaryRole: "Software Engineering",
    roles: ["Software Engineering", "Product Management", "Data & Analytics"],
    note: "Continuous talent pool for upcoming cohorts, internships, and entry-level roles.",
  },
  {
    company: "Growth, Marketing & Brand Partners",
    focus: "Students & Early-Career (0–5 Yrs)",
    primaryRole: "Marketing & Growth",
    roles: ["Marketing & Growth", "Social Media", "Business Operations"],
    note: "Get matched into active hiring pipelines before public job postings hit other boards.",
  },
  {
    company: "Security, Finance & Emerging Talent",
    focus: "Internships & Entry-Level",
    primaryRole: "Cybersecurity",
    roles: ["Cybersecurity", "Finance & Strategy", "Customer & Talent Ops"],
    note: "Complete your YPropel profile & target roles so partner teams can discover you first.",
  },
];

// Demo content arrays
const newsItems = [
  {
    tag: "AI",
    title: "Resume scanners now prefer concrete metrics",
    time: "2h ago",
  },
  {
    tag: "Careers",
    title: "Top 5 internship interview questions this week",
    time: "6h ago",
  },
  {
    tag: "Productivity",
    title: "Study sprint: 45/15 beats 25/5 for most students",
    time: "1d ago",
  },
];

const hourlyJobsDemo = [
  {
    role: "Lab Assistant (On-Campus)",
    pay: "$14–$18/hr",
    location: "Nearby",
    type: "Part-time",
  },
  {
    role: "Math Tutor (HS Students)",
    pay: "$18–$22/hr",
    location: "Remote",
    type: "Hourly",
  },
  {
    role: "Front Desk (Community Center)",
    pay: "$13–$16/hr",
    location: "Local",
    type: "Evenings",
  },
];

const studyCirclesDemo = [
  { name: "Intro to Python", cadence: "2x/week", members: 124 },
  { name: "SAT/ACT Verbal", cadence: "3x/week", members: 89 },
  { name: "UX Portfolio Club", cadence: "Weekly", members: 64 },
];

// ---------- Types from your routes ----------
interface Job {
  id: number;
  title?: string;
  position_name?: string;
  company?: string;
  city?: string;
  state?: string;
  country?: string;
  job_type?: string;
  category?: string;
  salary?: string;
  posted_at?: string;
  [key: string]: any;
}

interface Article {
  id: number;
  title: string;
  cover_image?: string;
  content?: string;
  total_likes?: number;
}

interface JobFair {
  id: number;
  name?: string;
  title?: string;
  location?: string;
  start_datetime?: string;
  end_datetime?: string;
  description?: string;
  [key: string]: any;
}

// Detect random keyboard-mash bot names (e.g. "Pkjxy Wqnpaqf", "Xtrgshnq Sexzdbvi")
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

export default function LandingPage({
  defaultAuthMode = "signup",
}: LandingPageProps) {
  const initialView =
    defaultAuthMode === "login" ? AuthView.Login : AuthView.SignUp;

  const [view, setView] = useState<AuthView>(initialView);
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
  const [forgotEmail, setForgotEmail] = useState("");
  const router = useRouter();

  // Bot protection state
  const [honeypot, setHoneypot] = useState("");
  const [formMountedAt, setFormMountedAt] = useState<number>(() => Date.now());

  // Employer portal link destination
  const [employerHref, setEmployerHref] = useState("/employers");

  // Member email verification state
  const [verificationSent, setVerificationSent] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [signUpError, setSignUpError] = useState<string | null>(null);

  // Content state
  const [jobs, setJobs] = useState<Job[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [jobFairs, setJobFairs] = useState<JobFair[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);

  // Auth modal state & selected pipeline/job context
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [selectedRedirect, setSelectedRedirect] = useState<string | null>(null);

  // ---- Redirect helpers ----
  const isSafeInternalPath = (
    value: string | string[] | null | undefined
  ) => {
    const str = Array.isArray(value) ? value[0] : value;
    if (!str) return false;
    return str.startsWith("/") && !str.startsWith("//");
  };

  const getRedirectTarget = () => {
    if (selectedRedirect && isSafeInternalPath(selectedRedirect)) {
      return selectedRedirect;
    }
    if (typeof window === "undefined") return "/";
    const qs = new URLSearchParams(window.location.search);
    const candidates = [
      router.query.next,
      router.query.redirect,
      qs.get("next"),
      qs.get("redirect"),
      sessionStorage.getItem("returnTo"),
    ];
    for (const c of candidates) {
      const val = Array.isArray(c) ? c[0] : c;
      if (isSafeInternalPath(val)) return val!;
    }
    return "/";
  };

  const finishLogin = () => {
    const target = getRedirectTarget();
    try {
      sessionStorage.removeItem("returnTo");
    } catch {}
    window.location.assign(target);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    const companyId = localStorage.getItem("companyId");
    if (token && companyId) {
      setEmployerHref(`/company/${companyId}`);
    } else if (token) {
      setEmployerHref("/CreateCompany");
    } else {
      setEmployerHref("/employers");
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const qs = new URLSearchParams(window.location.search);
    const nextParam =
      router.query.next ||
      router.query.redirect ||
      qs.get("next") ||
      qs.get("redirect");
    const resolvedNext = Array.isArray(nextParam) ? nextParam[0] : nextParam;

    if (isSafeInternalPath(resolvedNext)) {
      try {
        sessionStorage.setItem("returnTo", resolvedNext!);
      } catch {}
    }

    const v = qs.get("view");
    if (v === "signup") {
      setView(AuthView.SignUp);
    } else if (v === "login") {
      setView(AuthView.Login);
    } else {
      setView(initialView);
    }
  }, [initialView, router.isReady, router.asPath, router.query.next, router.query.redirect]);

  // ----------- Experience levels -----------
  const experienceLevels = [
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

  // ---------- Fetch preview content from your routes ----------
  useEffect(() => {
    const fetchContent = async () => {
      setLoadingContent(true);
      setContentError(null);
      try {
        const [jobsRes, articlesRes, fairsRes] = await Promise.all([
          apiFetch("/jobs"),
          apiFetch("/articles"),
          apiFetch("/job-fairs"),
        ]);

        if (jobsRes.ok) {
          const jobsJson = await jobsRes.json();
          setJobs(jobsJson || []);
        } else {
          console.error("Failed to fetch jobs");
        }

        if (articlesRes.ok) {
          const articlesJson = await articlesRes.json();
          setArticles(articlesJson || []);
        } else {
          console.error("Failed to fetch articles");
        }

        if (fairsRes.ok) {
          const fairsJson = await fairsRes.json();
          setJobFairs(fairsJson || []);
        } else {
          console.error("Failed to fetch job fairs");
        }
      } catch (err) {
        console.error("Error loading preview content:", err);
        setContentError("Unable to load preview content right now.");
      } finally {
        setLoadingContent(false);
      }
    };

    fetchContent();
  }, []);

  // ---------- Input handlers ----------
  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    if (view === AuthView.Login) {
      setLoginUnverifiedEmail(null);
      setLoginData((p) => ({ ...p, [name]: value }));
    } else if (view === AuthView.SignUp) {
      setSignUpError(null);
      setSignUpData((p) => ({ ...p, [name]: value }));
    } else setForgotEmail(value);
  };

  // ---------- Google callbacks ----------
  const handleGoogleCallback = (response: any) => {
    handleGoogleResponse(
      response,
      view === AuthView.Login ? "login" : "signup"
    );
  };

  const handleGoogleResponse = async (
    response: any,
    mode: "login" | "signup"
  ) => {
    const idToken = response.credential;
    if (!idToken) {
      alert("Google sign-in failed: no token received");
      return;
    }
    const endpoint = "/auth/google-login";
    try {
      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokenId: idToken,
          ...(selectedRole ? { pipelineRole: selectedRole } : {}),
          ...(selectedJobId ? { jobId: selectedJobId } : {}),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        alert(
          `${
            mode === "login" ? "Google login" : "Google signup"
          } failed: ${err.error || "Unknown error"}`
        );
        return;
      }
      const data = await res.json();
      localStorage.setItem("token", data.token);
      localStorage.setItem("userId", data.user.id.toString());
      localStorage.setItem("userName", data.user.name);
      localStorage.setItem("role", data.user.is_admin ? "admin" : "user");
      localStorage.setItem("accountType", data.user.account_type || "member");
      if (data.isNewUser && mode === "signup")
        alert(`Welcome ${data.user.name}!`);
      window.dispatchEvent(new Event("login"));
      finishLogin();
    } catch (error) {
      alert(
        `${
          mode === "login" ? "Google login" : "Google signup"
        } error: ${(error as Error).message}`
      );
    }
  };

  // ---------- Initialize Google button (single active container at a time) ----------
  useEffect(() => {
    if (typeof window === "undefined" || !window.google) return;

    const targetSelector = showAuthModal
      ? view === AuthView.Login
        ? "#modal-google-signin"
        : "#modal-google-signup"
      : view === AuthView.Login
        ? "#hero-google-signin"
        : "#hero-google-signup";

    const targetEl = document.querySelector<HTMLElement>(targetSelector);
    if (!targetEl) return;

    targetEl.innerHTML = "";

    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleGoogleCallback,
    });

    const opts = { theme: "outline", size: "large", width: 290 };
    if (
      view === AuthView.Login ||
      (view === AuthView.SignUp && !verificationSent)
    ) {
      window.google.accounts.id.renderButton(targetEl, opts);
    }
  }, [view, verificationSent, showAuthModal]);

  // ---------- Auth handlers ----------
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginUnverifiedEmail(null);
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
      localStorage.setItem("token", data.token);
      localStorage.setItem("userId", data.user.id.toString());
      localStorage.setItem("userName", data.user.name);
      localStorage.setItem("role", data.user.is_admin ? "admin" : "user");
      localStorage.setItem("accountType", data.user.account_type || "member");
      window.dispatchEvent(new Event("login"));
      finishLogin();
    } catch (error) {
      alert(`Login error: ${(error as Error).message}`);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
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

    try {
      const res = await apiFetch("/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: signUpData.name.trim(),
          email: signUpData.email.trim(),
          password: signUpData.password,
          experience_level: signUpData.experienceLevel,
          accountType: "member",
          redirectTo: getRedirectTarget(),
          website: honeypot,
          elapsedMs,
          ...(selectedRole ? { pipelineRole: selectedRole } : {}),
          ...(selectedJobId ? { jobId: selectedJobId } : {}),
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

      alert(`Account created! Welcome ${data.user.name}`);
      localStorage.setItem("token", data.token);
      localStorage.setItem("userId", data.user.id.toString());
      localStorage.setItem("userName", data.user.name);
      localStorage.setItem("role", data.user.is_admin ? "admin" : "user");
      localStorage.setItem("accountType", data.user.account_type || "member");
      window.dispatchEvent(new Event("login"));
      finishLogin();
    } catch (error) {
      setSignUpError(`Sign-up error: ${(error as Error).message}`);
    }
  };

  const handleResendVerification = async (targetEmail?: string) => {
    const emailToSend = (targetEmail || signUpData.email).trim();
    if (!emailToSend) return;

    setResendingVerification(true);
    setResendMessage(null);
    setSignUpError(null);

    try {
      const res = await apiFetch("/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailToSend,
          redirectTo: getRedirectTarget(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSignUpError(data.error || "Could not resend confirmation email.");
        return;
      }
      setResendMessage(
        data.message ||
          "Confirmation email resent. Please check your inbox and spam/junk folder."
      );
    } catch (error) {
      setSignUpError(`Failed to resend email: ${(error as Error).message}`);
    } finally {
      setResendingVerification(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send reset link");
      alert(
        `Password reset link sent to ${forgotEmail}. Please check your inbox and spam/junk folder.`
      );
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  // ---------- Helpers ----------
  const openAuthModal = (
    mode: "login" | "signup" = defaultAuthMode,
    context?: {
      role?: string | null;
      jobId?: number | null;
      redirectTo?: string | null;
    }
  ) => {
    setSignUpError(null);
    setResendMessage(null);
    setLoginUnverifiedEmail(null);
    setVerificationSent(false);
    setFormMountedAt(Date.now());
    setSelectedRole(context?.role ?? null);
    setSelectedJobId(context?.jobId ?? null);
    setSelectedRedirect(context?.redirectTo ?? null);
    setView(mode === "signup" ? AuthView.SignUp : AuthView.Login);
    setShowAuthModal(true);
  };

  const handleLockedClick = (context?: {
    role?: string | null;
    jobId?: number | null;
    redirectTo?: string | null;
  }) => {
    openAuthModal("signup", context);
  };

  const formatDate = (value?: string) => {
    if (!value) return "";
    const d = new Date(value);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const truncate = (text: string | undefined, length: number) => {
    if (!text) return "";
    if (text.length <= length) return text;
    return text.slice(0, length) + "…";
  };

  // ---- Job grouping helpers (strictly real API matches per category) ----
  const normType = (job: Job) =>
    (job.job_type || "").toString().trim().toLowerCase();

  const internships = jobs.filter((j) => normType(j).includes("intern"));
  const entryLevel = jobs.filter((j) => normType(j).includes("entry"));
  const hourly = jobs.filter((j) => {
    const t = normType(j);
    return (
      t.includes("hour") ||
      t.includes("part-time") ||
      t.includes("part time")
    );
  });

  const getCategoryJobs = (arr: Job[], count: number) => arr.slice(0, count);

  const internshipSample = getCategoryJobs(internships, 6);
  const entryLevelSample = getCategoryJobs(entryLevel, 6);
  const hourlySample = getCategoryJobs(hourly, 6);

  // Reusable auth card (unique Google container ID per placement)
  const renderAuthCard = (placement: "hero" | "modal") => (
    <>
      {placement === "modal" && view === AuthView.SignUp && selectedRole && (
        <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
          <span className="font-semibold">Heads up:</span> Creating your free
          account saves <span className="font-semibold">{selectedRole}</span> as
          your target role so you can apply early and get matched into matching
          company pipelines &amp; alerts.
        </div>
      )}

      {/* Tabs: Login left, Sign Up right */}
      <div className="flex mb-3 border-b border-gray-200">
        <button
          onClick={() => {
            setSignUpError(null);
            setResendMessage(null);
            setLoginUnverifiedEmail(null);
            setView(AuthView.Login);
          }}
          className={`flex-1 py-2 text-center font-semibold text-sm ${
            view === AuthView.Login
              ? "border-b-4 border-blue-900 text-blue-900"
              : "text-gray-500 hover:text-gray-700"
          }`}
          type="button"
          aria-current={view === AuthView.Login}
        >
          Log In
        </button>
        <button
          onClick={() => {
            setSignUpError(null);
            setResendMessage(null);
            setLoginUnverifiedEmail(null);
            setFormMountedAt(Date.now());
            setView(AuthView.SignUp);
          }}
          className={`flex-1 py-2 text-center font-semibold text-sm ${
            view === AuthView.SignUp
              ? "border-b-4 border-blue-900 text-blue-900"
              : "text-gray-500 hover:text-gray-700"
          }`}
          type="button"
          aria-current={view === AuthView.SignUp}
        >
          Sign Up Free
        </button>
      </div>

      {view === AuthView.SignUp && (
        <>
          {signUpError && (
            <div className="mb-3 rounded border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
              {signUpError}
            </div>
          )}

          {verificationSent ? (
            <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm">
              <h3 className="font-bold text-emerald-900">Check your inbox</h3>
              <p className="text-xs text-emerald-800">
                We sent a verification link to{" "}
                <span className="font-semibold">{signUpData.email}</span>.
                Please verify your email first before completing your member
                registration.
              </p>
              <p className="rounded bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs text-amber-900">
                Don&apos;t see it in your inbox? Be sure to check your{" "}
                <span className="font-semibold">spam or junk folder</span>.
              </p>
              {resendMessage && (
                <p className="rounded bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700">
                  {resendMessage}
                </p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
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
                <button
                  type="button"
                  onClick={() => {
                    setVerificationSent(false);
                    setResendMessage(null);
                  }}
                  className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Edit details
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-2.5">
                <div
                  id={`${placement}-google-signup`}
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

              <form onSubmit={handleSignUp} className="space-y-2">
                <input
                  type="text"
                  name="name"
                  placeholder="Full name"
                  value={signUpData.name}
                  onChange={handleChange}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
                <input
                  type="email"
                  name="email"
                  placeholder="Email address"
                  value={signUpData.email}
                  onChange={handleChange}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
                <input
                  type="password"
                  name="password"
                  placeholder="Create password (7+ characters)"
                  value={signUpData.password}
                  onChange={handleChange}
                  minLength={7}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
                <input
                  type="password"
                  name="confirmPassword"
                  placeholder="Confirm password"
                  value={signUpData.confirmPassword}
                  onChange={handleChange}
                  minLength={7}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
                <select
                  name="experienceLevel"
                  value={signUpData.experienceLevel}
                  onChange={handleChange}
                  required
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-700"
                >
                  <option value="">Select your current stage</option>
                  {experienceLevels.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>

                {/* Off-screen honeypot trap for automated signup bots */}
                <input
                  type="text"
                  name="website"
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
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-lg font-semibold text-sm transition"
                >
                  Create Free Account →
                </button>
              </form>
              <p className="mt-2 text-center text-[11px] text-gray-500">
                Free forever for students &amp; early-career talent. By joining
                you agree to our Terms &amp; Privacy.
              </p>
              <div className="mt-2.5 pt-2 border-t border-gray-100 text-center">
                <a
                  href={employerHref}
                  className="text-xs font-semibold text-blue-900 hover:text-emerald-700 hover:underline"
                >
                  Hiring talent? Go to the Employer Page →
                </a>
              </div>
            </>
          )}
        </>
      )}

      {view === AuthView.Login && (
        <>
          {loginUnverifiedEmail && (
            <div className="mb-3 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
              <p>
                Please verify{" "}
                <span className="font-semibold">{loginUnverifiedEmail}</span>{" "}
                before logging in. Check your inbox and{" "}
                <span className="font-semibold">spam or junk folder</span>.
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
            <div
              id={`${placement}-google-signin`}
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

          <form onSubmit={handleLogin} className="space-y-2">
            <input
              type="email"
              name="email"
              placeholder="Email address"
              value={loginData.email}
              onChange={handleChange}
              required
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
            <input
              type="password"
              name="password"
              placeholder="Password"
              value={loginData.password}
              onChange={handleChange}
              required
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
            <button
              type="submit"
              className="w-full bg-blue-900 hover:bg-blue-950 text-white py-2.5 rounded-lg font-semibold text-sm transition"
            >
              Log In
            </button>
          </form>
          <div
            className="mt-2.5 text-center text-xs text-blue-700 hover:underline cursor-pointer"
            onClick={() => setView(AuthView.ForgotPassword)}
          >
            Forgot Password?
          </div>
          <div className="mt-2.5 pt-2 border-t border-gray-100 text-center">
            <a
              href={employerHref}
              className="text-xs font-semibold text-blue-900 hover:text-emerald-700 hover:underline"
            >
              Hiring talent? Go to the Employer Page →
            </a>
          </div>
        </>
      )}

      {view === AuthView.ForgotPassword && (
        <form onSubmit={handleForgotPassword} className="space-y-3">
          <input
            type="email"
            placeholder="Enter your email address"
            value={forgotEmail}
            onChange={handleChange}
            required
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
          />
          <button
            type="submit"
            className="w-full bg-blue-900 hover:bg-blue-950 text-white py-2.5 rounded-lg font-semibold text-sm"
          >
            Send Reset Link
          </button>
          <div className="text-center text-xs mt-2">
            Remember your password?{" "}
            <button
              className="text-blue-700 hover:underline font-semibold"
              onClick={() => setView(AuthView.Login)}
              type="button"
            >
              Log In
            </button>
          </div>
        </form>
      )}
    </>
  );

  return (
    <div className="w-full max-w-full overflow-x-hidden">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="beforeInteractive"
      />

      {/* Hero – inline auth card visible on desktop right; modal on mobile */}
      <section className="bg-gray-50">
        <div className="mx-auto max-w-6xl px-3.5 sm:px-4 pt-3 pb-5 md:pt-8 md:pb-10">
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] gap-4 md:gap-8 items-start">
            {/* LEFT SIDE – Headline & Value Prop */}
            <div className="w-full text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start mb-2">
                <span className="inline-block rounded-xl sm:rounded-full bg-blue-900 text-white text-xs sm:text-sm md:text-[15px] font-bold px-3.5 py-1.5 shadow-sm tracking-tight">
                  Student &amp; Early-Career Network • Connect With Hiring Teams
                  &amp; Executives Hiring 0–5 Yrs
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-blue-900 leading-tight md:leading-snug">
                Direct Networking &amp; Jobs —{" "}
                <span className="text-emerald-600">Be an Early Applicant</span>
              </h1>

              <p className="mt-1.5 sm:mt-2 text-gray-700 text-sm md:text-[15px] leading-snug sm:leading-relaxed">
                Built for{" "}
                <span className="font-semibold text-blue-900">
                  high school &amp; college students and early-career
                  professionals (0–5 yrs)
                </span>
                . We list internships, entry-level roles, and part-time &amp;
                hourly gigs directly from companies{" "}
                <span className="font-semibold text-blue-900">
                  before they hit other job boards
                </span>
                —so you can apply early, connect with companies specifically
                looking for you right now, and get matched into{" "}
                <span className="font-semibold text-blue-900">
                  YPropel&apos;s partner company list
                </span>{" "}
                pipelines year-round until you land an interview.
              </p>

              <p className="hidden sm:block mt-2.5 text-xs md:text-sm font-semibold text-emerald-700">
                Fresh direct-from-company roles added daily—be an early
                applicant on every opportunity and connect directly with hiring
                teams.
              </p>

              <div className="mt-3 sm:mt-4 flex flex-wrap justify-center md:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => openAuthModal("signup")}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold px-4 py-2 sm:py-2.5 shadow-sm"
                >
                  Join &amp; Apply Early Free →
                </button>
                <a
                  href="/jobs"
                  className="rounded-lg border border-blue-900 text-blue-900 hover:bg-blue-50 text-xs sm:text-sm font-semibold px-4 py-2 sm:py-2.5"
                >
                  Browse All Jobs
                </a>
              </div>
            </div>

            {/* RIGHT SIDE (desktop only) – Single Auth Card */}
            <div className="hidden md:flex justify-end w-full">
              <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-4 sm:p-5 w-full md:w-[350px]">
                {!showAuthModal && renderAuthCard("hero")}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Global content error bar if needed */}
      {contentError && (
        <div className="bg-red-50 text-red-700 text-sm text-center py-2">
          {contentError}
        </div>
      )}

      {/* 1. Jobs FIRST – Entry-Level, Internships, and Part-Time / Student Gigs */}
      <section
        id="jobs"
        className="bg-white border-t border-b border-gray-100 overflow-x-hidden"
      >
        <div className="mx-auto max-w-6xl px-4 py-6 md:py-8 space-y-4">
          {loadingContent && (
            <p className="text-sm text-gray-500">Loading jobs…</p>
          )}

          {/* 3 vertical rows: entry-level, internships, hourly/gigs */}
          <div className="space-y-4 min-w-0">
            {/* Entry-level block – light blue (ON TOP) */}
            <div className="rounded-xl bg-blue-50/80 p-4 overflow-hidden">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-blue-900">
                    Entry-level roles (0–5 yrs)
                  </h3>
                  <p className="text-xs text-blue-800/80">
                    Active · Direct from company career sites, before other job
                    boards
                  </p>
                </div>
                <span className="text-[11px] font-medium text-blue-700 md:hidden shrink-0">
                  Swipe →
                </span>
              </div>
              <div className="flex w-full max-w-full overflow-x-auto gap-3 pb-2 snap-x snap-mandatory md:grid md:grid-cols-3 md:overflow-visible md:pb-0">
                {entryLevelSample.slice(0, 6).map((job, idx) => {
                  const title =
                    job.title || job.position_name || "Entry-level role";
                  const company = job.company || "Company";
                  const locationParts = [
                    job.city,
                    job.state,
                    job.country,
                  ].filter(Boolean);
                  const location = locationParts.join(", ") || "Location";

                  return (
                    <div
                      key={`entry-${job.id}-${idx}`}
                      className="w-[82%] shrink-0 snap-start md:w-auto md:shrink rounded-lg border border-blue-100 bg-white p-3 flex flex-col"
                    >
                      <div className="text-xs font-semibold inline-flex items-center px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 self-start">
                        Entry-level
                      </div>
                      <div className="mt-2 text-base md:text-sm font-semibold text-blue-900 line-clamp-2">
                        {title}
                      </div>
                      <div className="mt-1 text-xs text-gray-600">
                        {company}
                      </div>
                      <div className="mt-1 text-xs text-gray-500">
                        {location}
                      </div>
                      <button
                        onClick={() =>
                          handleLockedClick({
                            role: job.category || "Entry-Level Roles",
                            jobId: job.id,
                            redirectTo: `/jobs/${job.id}`,
                          })
                        }
                        className="mt-3 inline-flex items-center rounded-full bg-blue-900 hover:bg-blue-950 text-white text-[11px] font-semibold px-3 py-1 self-start"
                      >
                        Apply Early →
                      </button>
                    </div>
                  );
                })}
                {entryLevelSample.length === 0 && !loadingContent && (
                  <p className="text-xs text-gray-500">
                    No entry-level roles yet. New opportunities will appear
                    here.
                  </p>
                )}
              </div>
              <div className="mt-2.5 flex justify-end">
                <a
                  href="/jobs?type=entry"
                  className="text-xs sm:text-sm font-semibold text-blue-900 hover:text-blue-700 hover:underline"
                >
                  Browse all entry-level roles →
                </a>
              </div>
            </div>

            {/* Internships block – light green */}
            <div className="rounded-xl bg-emerald-50/80 p-4 overflow-hidden">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-emerald-900">
                    Internships
                  </h3>
                  <p className="text-xs text-emerald-800/80">
                    Active · Direct from company career sites, before other job
                    boards
                  </p>
                </div>
                <span className="text-[11px] font-medium text-emerald-700 md:hidden shrink-0">
                  Swipe →
                </span>
              </div>
              <div className="flex w-full max-w-full overflow-x-auto gap-3 pb-2 snap-x snap-mandatory md:grid md:grid-cols-3 md:overflow-visible md:pb-0">
                {internshipSample.slice(0, 6).map((job, idx) => {
                  const title =
                    job.title || job.position_name || "Internship opportunity";
                  const company = job.company || "Company";
                  const locationParts = [
                    job.city,
                    job.state,
                    job.country,
                  ].filter(Boolean);
                  const location = locationParts.join(", ") || "Location";

                  return (
                    <div
                      key={`intern-${job.id}-${idx}`}
                      className="w-[82%] shrink-0 snap-start md:w-auto md:shrink rounded-lg border border-emerald-100 bg-white p-3 flex flex-col"
                    >
                      <div className="text-xs font-semibold inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 self-start">
                        Internship
                      </div>
                      <div className="mt-2 text-base md:text-sm font-semibold text-blue-900 line-clamp-2">
                        {title}
                      </div>
                      <div className="mt-1 text-xs text-gray-600">
                        {company}
                      </div>
                      <div className="mt-1 text-xs text-gray-500">
                        {location}
                      </div>
                      <button
                        onClick={() =>
                          handleLockedClick({
                            role: job.category || "Internships",
                            jobId: job.id,
                            redirectTo: `/jobs/${job.id}`,
                          })
                        }
                        className="mt-3 inline-flex items-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold px-3 py-1 self-start"
                      >
                        Apply Early →
                      </button>
                    </div>
                  );
                })}
                {internshipSample.length === 0 && !loadingContent && (
                  <p className="text-xs text-gray-500">
                    No internships listed yet. New roles will appear here.
                  </p>
                )}
              </div>
              <div className="mt-2.5 flex justify-end">
                <a
                  href="/jobs?type=internship"
                  className="text-xs sm:text-sm font-semibold text-emerald-800 hover:text-emerald-600 hover:underline"
                >
                  Browse all internships →
                </a>
              </div>
            </div>

            {/* Hourly & Student Gigs block – light amber */}
            <div className="rounded-xl bg-amber-50/80 p-4 overflow-hidden">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-amber-900">
                    Part-time &amp; hourly gigs (High School &amp; College)
                  </h3>
                  <p className="text-xs text-amber-800/80">
                    Active · Direct from company career sites, before other job
                    boards
                  </p>
                </div>
                <span className="text-[11px] font-medium text-amber-700 md:hidden shrink-0">
                  Swipe →
                </span>
              </div>
              <div className="flex w-full max-w-full overflow-x-auto gap-3 pb-2 snap-x snap-mandatory md:grid md:grid-cols-3 md:overflow-visible md:pb-0">
                {hourlySample.slice(0, 6).map((job, idx) => {
                  const title =
                    job.title ||
                    job.position_name ||
                    "Part-time / hourly student gig";
                  const company = job.company || "Company";
                  const locationParts = [
                    job.city,
                    job.state,
                    job.country,
                  ].filter(Boolean);
                  const location = locationParts.join(", ") || "Location";

                  return (
                    <div
                      key={`hourly-${job.id}-${idx}`}
                      className="w-[82%] shrink-0 snap-start md:w-auto md:shrink rounded-lg border border-amber-100 bg-white p-3 flex flex-col"
                    >
                      <div className="text-xs font-semibold inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 self-start">
                        Part-Time / Student Gig
                      </div>
                      <div className="mt-2 text-base md:text-sm font-semibold text-blue-900 line-clamp-2">
                        {title}
                      </div>
                      <div className="mt-1 text-xs text-gray-600">
                        {company}
                      </div>
                      <div className="mt-1 text-xs text-gray-500">
                        {location}
                      </div>
                      <button
                        onClick={() =>
                          handleLockedClick({
                            role: job.category || "Hourly & Part-Time",
                            jobId: job.id,
                            redirectTo: `/jobs/${job.id}`,
                          })
                        }
                        className="mt-3 inline-flex items-center rounded-full bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-semibold px-3 py-1 self-start"
                      >
                        Apply Early →
                      </button>
                    </div>
                  );
                })}
                {hourlySample.length === 0 && !loadingContent && (
                  <p className="text-xs text-gray-500">
                    No part-time or hourly gigs yet. New roles will appear here.
                  </p>
                )}
              </div>
              <div className="mt-2.5 flex justify-end">
                <a
                  href="/jobs?type=hourly"
                  className="text-xs sm:text-sm font-semibold text-amber-900 hover:text-amber-700 hover:underline"
                >
                  Browse all part-time &amp; hourly gigs →
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Active Company Pipelines SECOND – catch visitors who want ongoing matching */}
      <section
        id="pipelines"
        className="bg-gray-50 border-b border-gray-100"
      >
        <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold text-blue-900">
                Continuous Company Talent Pipelines
              </h2>
              <p className="mt-1 text-sm text-gray-700">
                Don&apos;t see your exact role yet? Select your target role
                categories to stay visible for upcoming internships, entry-level
                roles, and student gigs all year long before they go public
                elsewhere.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAuthModal("signup")}
              className="inline-flex items-center justify-center self-start sm:self-auto rounded-lg bg-blue-900 hover:bg-blue-950 text-white text-sm font-semibold px-5 py-2.5"
            >
              Set Your Target Roles →
            </button>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {activePipelinesPreview.map((p) => (
              <div
                key={p.company}
                className="rounded-xl border border-blue-100 bg-white p-5 flex flex-col justify-between"
              >
                <div>
                  <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {p.focus}
                  </span>
                  <h3 className="mt-3 text-base font-bold text-blue-900">
                    {p.company}
                  </h3>
                  <p className="mt-1.5 text-xs text-gray-600">{p.note}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.roles.map((r) => (
                      <span
                        key={r}
                        className="px-2 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-800 border border-blue-200"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleLockedClick({ role: p.primaryRole })}
                  className="mt-4 inline-flex items-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3.5 py-1.5 self-start"
                >
                  Get Matched →
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Last added articles */}
      <section id="articles" className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold text-blue-900">
                Last added articles
              </h2>
              <p className="mt-1 text-sm text-gray-700">
                Fresh career tips, study advice, and early-career stories from
                inside YPropel.
              </p>
            </div>
            <button
              onClick={() => openAuthModal("signup")}
              className="inline-flex items-center justify-center self-start sm:self-auto rounded-lg bg-blue-900 hover:bg-blue-950 text-white text-sm font-semibold px-5 py-2.5"
            >
              Unlock All Articles →
            </button>
          </div>

          {loadingContent && (
            <p className="text-sm text-gray-500">Loading articles…</p>
          )}

          <div className="grid gap-5 md:grid-cols-3">
            {(articles || []).slice(0, 3).map((article) => (
              <div
                key={article.id}
                className="text-left rounded-xl border bg-gray-50 hover:border-emerald-500 hover:bg-white hover:shadow-sm transition flex flex-col overflow-hidden"
              >
                {article.cover_image && (
                  <div className="h-32 w-full bg-gray-100 overflow-hidden">
                    <img
                      src={article.cover_image}
                      alt={article.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-4 flex flex-col flex-1">
                  <h3 className="text-sm font-semibold text-blue-900 line-clamp-2">
                    {article.title}
                  </h3>
                  <p className="mt-2 text-xs text-gray-600 line-clamp-3 flex-1">
                    {truncate(article.content, 130)}
                  </p>
                  <button
                    onClick={() => handleLockedClick()}
                    className="mt-3 inline-flex items-center rounded-full bg-blue-900 hover:bg-blue-950 text-white text-[11px] font-semibold px-3 py-1 self-start"
                  >
                    Read Free →
                  </button>
                </div>
              </div>
            ))}
            {articles.length === 0 && !loadingContent && (
              <p className="text-xs text-gray-500">
                No articles published yet. New ones will appear here.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Last added job fairs */}
      <section id="job-fairs" className="bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold text-blue-900">
                Last added job fairs &amp; events
              </h2>
              <p className="mt-1 text-sm text-gray-700">
                A sample of the events YPropel members track to meet employers
                and universities.
              </p>
            </div>
            <button
              onClick={() => openAuthModal("signup")}
              className="inline-flex items-center justify-center self-start sm:self-auto rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-5 py-2.5"
            >
              View All Events Free →
            </button>
          </div>

          {loadingContent && (
            <p className="text-sm text-gray-500">Loading job fairs…</p>
          )}

          <div className="grid gap-5 md:grid-cols-3">
            {(jobFairs || []).slice(0, 3).map((fair) => {
              const name = fair.name || fair.title || "Job Fair / Event";
              const location = fair.location || "Online / TBD";
              const date = formatDate(fair.start_datetime);

              return (
                <div
                  key={fair.id}
                  className="text-left rounded-xl border bg-white hover:border-emerald-500 hover:shadow-sm transition p-4 flex flex-col"
                >
                  <h3 className="text-sm font-semibold text-blue-900 line-clamp-2">
                    {name}
                  </h3>
                  <p className="mt-1 text-xs text-gray-600">{location}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    {date || "Upcoming"}
                  </p>
                  <p className="mt-2 text-xs text-gray-600 line-clamp-3 flex-1">
                    {truncate(fair.description as string, 120) ||
                      "Create a free account to see full event details, schedule, and how to register."}
                  </p>
                  <button
                    onClick={() => handleLockedClick()}
                    className="mt-3 inline-flex items-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold px-3 py-1 self-start"
                  >
                    Register Free →
                  </button>
                </div>
              );
            })}
            {jobFairs.length === 0 && !loadingContent && (
              <p className="text-xs text-gray-500">
                No job fairs listed yet. New events will appear here.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* "Inside YPropel you'll find..." */}
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6">
          <h3 className="text-sm font-semibold text-blue-900 mb-2">
            Inside YPropel you&apos;ll find:
          </h3>
          <ul className="space-y-1 text-sm text-gray-700 list-disc list-inside">
            <li>
              Jobs sourced directly from companies before they hit major job
              boards
            </li>
            <li>
              Active company pipelines for students &amp; early-career talent
              (0–5 years) all year long
            </li>
            <li>
              Internships, entry-level &amp; part-time student gigs across tech,
              business, marketing, and non-profits
            </li>
          </ul>
        </div>
      </section>

      {/* Social Proof */}
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 grid grid-cols-2 sm:grid-cols-4 gap-6 items-center text-center">
          <div className="text-sm text-gray-500">
            <span className="font-semibold text-blue-900">7,000+</span> student
            &amp; early-career members
          </div>
          <div className="text-sm text-gray-500">Direct-from-company jobs</div>
          <div className="text-sm text-gray-500">
            Mentors &amp; peers worldwide
          </div>
          <div className="text-sm text-gray-500">Fast, supportive community</div>
        </div>
      </section>

      {/* High-level Features */}
      <section id="features" className="bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-12 grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
          {[
            {
              icon: "⚡",
              title: "Apply Early",
              desc: "See internships, entry-level roles, and student gigs direct from companies before they hit other job boards.",
            },
            {
              icon: "🎯",
              title: "Match Into Pipelines",
              desc: "Get discovered inside ongoing company talent pools for 0–5 year roles all year long.",
            },
            {
              icon: "📚",
              title: "Grow Your Skills",
              desc: "Career resources, mini-courses, and expert advice to nail the interview.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="p-6 bg-white rounded-xl border shadow-sm hover:shadow-md transition"
            >
              <div className="mb-3 text-blue-900 text-4xl">{f.icon}</div>
              <h3 className="text-lg font-semibold mb-1">{f.title}</h3>
              <p className="text-gray-700">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Study Circles / Discussion Board */}
      <section id="circles" className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 grid md:grid-cols-2 gap-10 items-start">
          <div>
            <h2 className="text-3xl font-bold text-blue-900">
              Discussion Board &amp; Study Circles
            </h2>
            <p className="mt-3 text-gray-700">
              Collaborate with peers in focused groups. Ask questions, share
              notes, and keep each other accountable.
            </p>
            <ul className="mt-4 space-y-2 text-gray-700 list-disc list-inside">
              <li>Topic channels for courses, majors, interview prep</li>
              <li>Study Circles with goals, schedules, and progress tracking</li>
              <li>Moderated, supportive spaces — no noise, no spam</li>
            </ul>
            <button
              onClick={() => openAuthModal("signup")}
              className="mt-6 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-3"
            >
              Join a Study Circle
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {studyCirclesDemo.map((c) => (
              <div key={c.name} className="p-4 border rounded-xl bg-gray-50">
                <h3 className="font-semibold text-blue-900">{c.name}</h3>
                <p className="text-sm text-gray-600 mt-1">Cadence: {c.cadence}</p>
                <p className="text-sm text-gray-600">Members: {c.members}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Daily News & Updates */}
      <section id="news" className="bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-3xl font-bold text-blue-900 text-center">
            Daily, Relevant &amp; Distraction-Free
          </h2>
          <p className="mt-2 text-center text-gray-700">
            Student-friendly summaries of news that impacts your studies,
            internships, and early career.
          </p>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            {newsItems.map((n, idx) => (
              <article
                key={idx}
                className="p-6 bg-white border rounded-xl hover:shadow-md transition"
              >
                <span className="inline-block text-xs px-2 py-1 bg-emerald-50 text-emerald-700 rounded">
                  {n.tag}
                </span>
                <h3 className="mt-3 font-semibold text-blue-900">{n.title}</h3>
                <p className="mt-2 text-xs text-gray-500">{n.time}</p>
                <button
                  onClick={() => openAuthModal("signup")}
                  className="mt-4 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  Get full access →
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Hourly Jobs for HS Students */}
      <section id="jobs-hs" className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 grid md:grid-cols-2 gap-10 items-start">
          <div>
            <h2 className="text-3xl font-bold text-blue-900">
              Hourly Jobs &amp; Gigs for High-School &amp; College Students
            </h2>
            <p className="mt-3 text-gray-700">
              Flexible, student-safe listings to help you earn experience (and
              money) while in school.
            </p>
            <ul className="mt-4 space-y-2 text-gray-700 list-disc list-inside">
              <li>Curated by relevance and safety</li>
              <li>Local &amp; remote options with evening/weekend shifts</li>
              <li>Simple applications + resume tips included</li>
            </ul>
            <a
              href="/jobs"
              className="mt-6 inline-block rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-3"
            >
              Browse Jobs &amp; Internships
            </a>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {hourlyJobsDemo.map((j) => (
              <div key={j.role} className="p-4 border rounded-xl bg-gray-50">
                <h3 className="font-semibold text-blue-900">{j.role}</h3>
                <p className="text-sm text-gray-600 mt-1">{j.pay}</p>
                <p className="text-sm text-gray-600">
                  {j.location} • {j.type}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PitchPoint Video Hub */}
      <section id="pitchpoint" className="bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-12 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <h2 className="text-3xl font-bold text-blue-900">
              PitchPoint: Your Video Elevator Pitch
            </h2>
            <p className="mt-3 text-gray-700">
              Record a short video to showcase your skills, projects, and story —
              then share it with employers and universities.
            </p>
            <ul className="mt-4 space-y-2 text-gray-700 list-disc list-inside">
              <li>Clean, distraction-free viewer page</li>
              <li>Auto-generated cover + easy sharing</li>
              <li>Tips &amp; examples to nail your pitch</li>
            </ul>
            <button
              onClick={() => openAuthModal("signup")}
              className="mt-6 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-3"
            >
              Create My Pitch
            </button>
          </div>
          <div className="aspect-square bg-white border rounded-xl overflow-hidden">
            <img
              src="https://res.cloudinary.com/denggbgma/image/upload/pexels-olly-3783839_zcfasg.jpg"
              alt="PitchPoint preview"
              className="w-full h-full object-cover"
              loading="lazy"
            />
          </div>
        </div>
      </section>

      {/* Educational Videos (Distraction-Free) */}
      <section id="videos" className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 grid md:grid-cols-2 gap-10 items-start">
          <div>
            <h2 className="text-3xl font-bold text-blue-900">
              Educational Videos without the Noise
            </h2>
            <p className="mt-3 text-gray-700">
              We curate the best how-tos and lectures from around the web and
              present them in a focused player — no comments, no autoplay rabbit
              holes, just learning.
            </p>
            <ul className="mt-4 space-y-2 text-gray-700 list-disc list-inside">
              <li>Topic playlists: coding, design, AI, career prep</li>
              <li>Time-boxed modules with notes &amp; key takeaways</li>
              <li>Save to your queue; discuss in Study Circles</li>
            </ul>
            <button
              onClick={() => openAuthModal("signup")}
              className="mt-6 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-3"
            >
              Start Learning
            </button>
          </div>
          <div className="aspect-video bg-gray-50 border rounded-xl grid place-items-center text-gray-400">
            <span className="text-sm">Video player preview</span>
          </div>
        </div>
      </section>

      {/* Why We're Different */}
      <section id="why" className="bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-3xl font-bold text-blue-900 text-center">
            What Makes YPropel Different
          </h2>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                title: "Direct From Companies — Apply Early",
                desc: "Roles hit YPropel directly from hiring teams before other job boards, so early applicants get noticed and interviewed faster.",
              },
              {
                title: "Built for Early-Career Talent",
                desc: "Focused on high school & college students and early-career professionals (0–5 years) — not mid-career noise.",
              },
              {
                title: "Active Company Pipelines",
                desc: "Get matched into ongoing talent pools and target roles all year long — not just one-off job boards.",
              },
            ].map((b) => (
              <div key={b.title} className="p-6 bg-white border rounded-xl">
                <h3 className="font-semibold text-blue-900">{b.title}</h3>
                <p className="mt-2 text-gray-700">{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="community" className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-2xl font-bold text-blue-900 text-center">
            What Members Say
          </h2>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                name: "Sara, CS Student",
                quote:
                  "I landed my first paid internship through YPropel in 3 weeks.",
              },
              {
                name: "Leo, Grad",
                quote:
                  "Finally a platform that’s not overwhelming—super targeted for us.",
              },
              {
                name: "Amira, HS Senior",
                quote:
                  "The community helped me choose a major and build a starter portfolio.",
              },
            ].map((t) => (
              <div key={t.name} className="p-6 rounded-xl border bg-gray-50">
                <p className="text-gray-800 italic">“{t.quote}”</p>
                <p className="mt-3 text-sm font-semibold text-blue-900">
                  {t.name}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Expanded FAQ */}
      <section id="faq" className="bg-gray-50">
        <div className="mx-auto max-w-4xl px-4 py-12">
          <h2 className="text-2xl font-bold text-blue-900 text-center">FAQ</h2>
          <div className="mt-6 divide-y divide-gray-200 border rounded-xl bg-white">
            {[
              {
                q: "Is YPropel free?",
                a: "Yes. You can join free and upgrade later if you want more features.",
              },
              {
                q: "Why should I apply through YPropel?",
                a: "We list jobs, internships, and student gigs directly from companies before they hit other job boards and platforms, so applying early puts you at the front of the queue for interviews.",
              },
              {
                q: "Who is YPropel for?",
                a: "High school & university students, recent grads, and early-career professionals (0–5 years of experience).",
              },
              {
                q: "How do active company pipelines work?",
                a: "Once you sign up and complete your profile with your target role categories, skills, and projects, YPropel and partner employers match you into active talent pipelines all year long.",
              },
              {
                q: "How long does sign-up take?",
                a: "Less than 60 seconds. Continue with Google for the fastest start.",
              },
              {
                q: "What are Study Circles?",
                a: "Small, goal-oriented groups with cadence, shared resources, and progress tracking.",
              },
              {
                q: "What is PitchPoint?",
                a: "A clean video hub to host your short pitch—share it with employers and universities.",
              },
              {
                q: "Do you list part-time gigs & hourly jobs for students?",
                a: "Yes. Curated, student-safe roles and gigs for both high school and college students with simple applications.",
              },
            ].map((item) => (
              <details key={item.q} className="p-5 group">
                <summary className="cursor-pointer font-semibold text-blue-900 flex justify-between items-center">
                  {item.q}{" "}
                  <span className="text-gray-400 group-open:rotate-180 transition">
                    ⌄
                  </span>
                </summary>
                <p className="mt-2 text-gray-700">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* For Employers Section */}
      <section id="employers" className="bg-white border-t border-gray-100">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-emerald-50/60 p-6 md:p-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="max-w-2xl">
              <span className="inline-block rounded-full bg-blue-900 text-white text-xs font-semibold px-3 py-1">
                For Employers &amp; Recruiting Teams
              </span>
              <h2 className="mt-3 text-2xl md:text-3xl font-bold text-blue-900">
                Hire Motivated Students &amp; Early-Career Talent Faster
              </h2>
              <p className="mt-2 text-sm md:text-base text-gray-700">
                Build your branded company profile, post internships and
                entry-level roles, and connect directly with pre-aligned
                candidates (0–5 years of experience).
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <a
                href={employerHref}
                className="inline-flex items-center justify-center rounded-lg bg-blue-900 hover:bg-blue-950 text-white text-sm font-semibold px-6 py-3"
              >
                Go to Employer Page →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-blue-900">
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-white">
          <h2 className="text-3xl font-extrabold">
            Be an early applicant — before jobs hit other boards
          </h2>
          <p className="mt-2 text-blue-100">
            Create your free profile and get matched directly with hiring teams
            for student gigs, internships &amp; early-career opportunities (0–5
            years) all year long.
          </p>
          <button
            onClick={() => openAuthModal("signup")}
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 px-6 py-3 font-semibold"
          >
            Join YPropel Free
          </button>
        </div>
      </section>

      {/* Auth modal popup */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl p-6">
            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              className="absolute right-3 top-3 text-gray-400 hover:text-gray-600 text-xl leading-none"
              aria-label="Close"
            >
              ×
            </button>
            <h2 className="mb-3 text-lg font-semibold text-blue-900 text-center">
              Log in or create a YPropel account
            </h2>
            {renderAuthCard("modal")}
          </div>
        </div>
      )}

      {/* Footer – simple & clean */}
      <footer className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 text-xs text-gray-500 flex flex-col sm:flex-row gap-2 sm:gap-6 justify-between">
          <p>© {new Date().getFullYear()} YPropel. All rights reserved.</p>
          <div className="flex gap-4">
            <a className="hover:text-blue-900" href="/terms">
              Terms
            </a>
            <a className="hover:text-blue-900" href="/privacy">
              Privacy
            </a>
            <a className="hover:text-blue-900" href="/contact">
              Contact
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}