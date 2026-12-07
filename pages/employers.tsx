/* eslint-disable @next/next/no-img-element */
import React, { useMemo, useRef } from "react";
import Head from "next/head";
import { useRouter } from "next/router";

const SALES_EMAIL = "ypropel@ypropel.com";

function useMailtoForFoundingPartner() {
  return useMemo(() => {
    const subject = "YPropel Founding Partner: Free Branded Profile & Open Pipeline Roles";
    const body = [
      "Hi YPropel team,",
      "",
      "We'd like to claim the Founding Partner offer (free branded company profile + up to 4–5 open pipeline roles + first 3 matched candidates free):",
      "",
      "Company name:",
      "Contact name & title:",
      "Work email:",
      "Careers page / website:",
      "",
      "Target Pipeline Roles (0–5 years experience / internships):",
      "• Role / Track 1:",
      "• Role / Track 2:",
      "• Role / Track 3:",
      "• Role / Track 4 (optional):",
      "",
      "Location (Remote / Hybrid / City):",
      "Notes (must-have skills, graduation years, timelines):",
      "",
      "Thanks!",
    ].join("\n");

    return (
      `mailto:${SALES_EMAIL}?` +
      `subject=${encodeURIComponent(subject)}&` +
      `body=${encodeURIComponent(body)}`
    );
  }, []);
}

function EmailChip({ withLink = false, darkBg = false }: { withLink?: boolean; darkBg?: boolean }) {
  const mailto = useMailtoForFoundingPartner();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SALES_EMAIL);
      alert("Email copied: " + SALES_EMAIL);
    } catch {
      // ignore
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {withLink && (
        <span className={darkBg ? "text-emerald-50" : "text-gray-600"}>
          <a
            href={mailto}
            className={
              darkBg
                ? "text-white underline font-semibold hover:text-emerald-100"
                : "text-blue-900 underline font-semibold hover:text-blue-950"
            }
          >
            Claim Founding Partner Offer (Free Branded Profile + 4–5 Open Pipeline Roles) →
          </a>{" "}
          •
        </span>
      )}
      <a
        href={mailto}
        className={darkBg ? "underline text-white" : "underline text-emerald-700 font-medium"}
      >
        Email {SALES_EMAIL}
      </a>
      <button
        type="button"
        onClick={copy}
        className={
          darkBg
            ? "px-2 py-1 text-xs rounded border border-white/40 text-white hover:bg-white/10"
            : "px-2 py-1 text-xs rounded border border-gray-300 hover:bg-gray-50 text-gray-700"
        }
      >
        Copy
      </button>
    </div>
  );
}

export default function EmployersLandingPage() {
  const router = useRouter();
  const pricingRef = useRef<HTMLDivElement | null>(null);
  const faqRef = useRef<HTMLDivElement | null>(null);
  const mailto = useMailtoForFoundingPartner();

  const scrollTo = (el: HTMLElement | null) =>
    el?.scrollIntoView({ behavior: "smooth", block: "start" });

  const handleGoToCreateCompany = () => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("token");
      const companyId = localStorage.getItem("companyId");
      if (token && companyId) {
        router.push(`/company/${companyId}`).catch(() => {});
        return;
      }
    }
    router.push("/CreateCompany?role=employer").catch(() => {});
  };

  return (
    <>
      <Head>
        <title>Open Early-Career Talent Pipelines (0–5 Yrs) | YPropel for Employers</title>
        <meta
          name="description"
          content="Access 7,000+ pre-screened students and early-career professionals (0–5 years) in Software Engineering, Product Management, Marketing, Social Media, and Cybersecurity. Start with a free branded company profile and your first 3 matched candidates free."
        />
      </Head>

      {/* Header */}
      <header className="bg-white border-b border-gray-100">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/ypropel-logo.png" alt="YPropel" className="h-9 w-9" />
            <span className="font-semibold text-blue-900">YPropel</span>
            <span className="ml-2 text-xs rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 font-medium">
              For Employers
            </span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm text-gray-700">
            <a
              href="#how"
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById("how")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              className="hover:text-blue-900"
            >
              How Pipelines Work
            </a>
            <a
              href="#talent-pools"
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById("talent-pools")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              className="hover:text-blue-900"
            >
              Talent Pools
            </a>
            <button
              type="button"
              onClick={() => scrollTo(pricingRef.current)}
              className="hover:text-blue-900"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => scrollTo(faqRef.current)}
              className="hover:text-blue-900"
            >
              FAQ
            </button>
            <a href={mailto} className="hover:text-blue-900">
              Contact Sales
            </a>
          </nav>
          <button
            type="button"
            onClick={handleGoToCreateCompany}
            className="hidden sm:inline-flex items-center justify-center rounded-lg px-4 py-2 text-white font-semibold bg-emerald-600 hover:bg-emerald-700 transition text-sm"
          >
            Create Free Company Profile
          </button>
        </div>
      </header>

      {/* Founding Partner Promo Ribbon */}
      <div className="bg-emerald-600/10 border-y border-emerald-600/20">
        <div className="mx-auto max-w-6xl px-4 py-2 text-center text-sm text-emerald-900">
          <strong>Founding Partner Offer:</strong> Get a free branded company profile, up to{" "}
          <strong>4–5 open pipeline roles</strong>, and your{" "}
          <a className="underline font-semibold" href={mailto}>
            first 3 matched candidates free
          </a>{" "}
          before any subscription.
        </div>
      </div>

      {/* Hero */}
      <section className="bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-12 md:py-16 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <span className="inline-block rounded-full bg-blue-100 text-blue-900 text-xs font-semibold px-3 py-1 mb-3">
              7,000+ Students &amp; Early-Career Professionals (0–5 Years)
            </span>
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-blue-900 leading-tight">
              Build an Always-On{" "}
              <span className="text-emerald-600">Early-Career Talent Pipeline.</span>
            </h1>
            <p className="mt-4 text-gray-700 text-base md:text-lg leading-relaxed">
              Stop sifting through hundreds of unqualified public resumes. YPropel connects
              hiring teams directly with 7,000+ pre-screened students and early-career talent
              (0–5 years of experience) who have already selected your target role categories.
            </p>
            <p className="mt-2.5 text-sm md:text-base font-semibold text-blue-900">
              Start as a Founding Partner: get a free branded company page, 4–5 open pipeline
              roles, and your first 3 matched candidates on us.
            </p>

            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleGoToCreateCompany}
                className="w-full sm:w-auto rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-3"
              >
                Create Free Company Profile
              </button>
              <button
                type="button"
                onClick={() => scrollTo(pricingRef.current)}
                className="w-full sm:w-auto rounded-lg border border-gray-300 hover:border-blue-900 text-blue-900 font-semibold px-6 py-3 bg-white"
              >
                See Partner Plans ($200–$250/mo)
              </button>
            </div>

            <div className="mt-4">
              <EmailChip withLink />
            </div>

            <p className="mt-3 text-sm text-gray-500">
              Already have a company profile?{" "}
              <a href="/employers/post" className="text-blue-900 underline font-medium">
                Open a new pipeline role →
              </a>
            </p>
          </div>

          {/* Right-side Live Pipeline Snapshot Card */}
          <div className="bg-white border border-blue-100 rounded-2xl shadow-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Live Talent Pool Snapshot
                </p>
                <h2 className="text-lg font-bold text-blue-900">
                  Pre-Opted-In Early-Career Candidates
                </h2>
              </div>
              <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-50 text-blue-900">
                0–5 Yrs Exp
              </span>
            </div>

            <div className="space-y-3">
              {[
                {
                  poolKey: "software-engineering",
                  track: "Software Engineering & AI",
                  levels: "CS/Eng Students • New Grads • 1–5 Yrs",
                  skills: "Python, TypeScript, React, SQL, Cloud",
                },
                {
                  poolKey: "product-management",
                  track: "Product Management & Strategy",
                  levels: "APM • Junior PM • Business & Tech Grads",
                  skills: "Roadmapping, Analytics, User Research, GTM",
                },
                {
                  poolKey: "marketing-growth",
                  track: "Marketing, Social Media & Growth",
                  levels: "Content, Paid Social, Brand & Digital Marketing",
                  skills: "Campaigns, SEO, TikTok/LinkedIn Growth, Canva",
                },
                {
                  poolKey: "cybersecurity",
                  track: "Cybersecurity & IT Operations",
                  levels: "SOC Analysts • Security Interns • Junior Eng",
                  skills: "Network Security, IAM, Compliance, Linux",
                },
              ].map((pool) => (
                <div
                  key={pool.track}
                  className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <h3 className="text-sm font-bold text-blue-900">{pool.track}</h3>
                    <p className="text-xs text-gray-600">{pool.levels}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">Skills: {pool.skills}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push(`/pipeline?pool=${pool.poolKey}`).catch(() => {})}
                    className="shrink-0 self-start sm:self-center px-3 py-1.5 rounded-full bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold"
                  >
                    Tap Pool →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* How Open Pipelines Work */}
      <section id="how" className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-3xl font-bold text-blue-900 text-center">
            How YPropel Open Pipelines Work
          </h2>
          <p className="mt-2 text-center text-gray-600 max-w-2xl mx-auto text-sm md:text-base">
            Keep a continuous pipeline warm for recurring internships, rotational programs, and
            entry-level roles—before posting publicly.
          </p>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-4 gap-5">
            {[
              {
                step: "Step 1",
                icon: "🏢",
                title: "Launch Your Branded Company Page",
                desc: "Showcase your team, culture, and early-career tracks free as a Founding Partner.",
              },
              {
                step: "Step 2",
                icon: "🎯",
                title: "Open 4–5 Pipeline Tracks",
                desc: "Define the target roles, skills, and graduation years you hire for year-round.",
              },
              {
                step: "Step 3",
                icon: "🎁",
                title: "Receive 3 Matched Candidates Free",
                desc: "We match and screen opted-in members from our 7,000+ pool and deliver your first 3 free.",
              },
              {
                step: "Step 4",
                icon: "🚀",
                title: "Hire Directly & Scale Anytime",
                desc: "Browse full member profiles (projects, coursework, target roles) and message talent directly.",
              },
            ].map((s) => (
              <div
                key={s.title}
                className="p-5 border rounded-xl bg-gray-50 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-2xl">{s.icon}</span>
                    <span className="text-xs font-bold uppercase text-emerald-700">
                      {s.step}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-blue-900">{s.title}</h3>
                  <p className="mt-1.5 text-sm text-gray-700">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why YPropel */}
      <section id="talent-pools" className="bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-3xl font-bold text-blue-900 text-center">
            Why Hiring Teams Partner With YPropel
          </h2>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                t: "100% Focused on 0–5 Years Experience",
                d: "Every member is a high school/college student, recent grad, or early-career professional—zero mid-career clutter.",
              },
              {
                t: "Pre-Declared Target Roles",
                d: "Members explicitly tag their target roles (Software, PM, Marketing, Social Media, Cybersecurity) so you only see aligned talent.",
              },
              {
                t: "Richer Signal Than a 1-Page Resume",
                d: "Inspect completed projects, coursework, volunteering, skills, and PitchPoint video introductions in one view.",
              },
              {
                t: "Fill Roles Before Posting Publicly",
                d: "Tap your open YPropel pipeline the moment headcount opens up—saving weeks of job board screening.",
              },
              {
                t: "Simple Flat Monthly Pricing",
                d: "Predictable $200–$250/month partner pricing—a fraction of traditional recruiter fees or enterprise job board seats.",
              },
              {
                t: "Zero-Risk Founding Trial",
                d: "Test candidate quality with a free company profile, 4–5 open pipeline roles, and 3 free matched candidates first.",
              },
            ].map((f) => (
              <div key={f.t} className="p-6 bg-white border rounded-xl shadow-sm">
                <h3 className="text-lg font-semibold text-blue-900">{f.t}</h3>
                <p className="mt-2 text-sm text-gray-700">{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" ref={pricingRef} className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-3xl font-bold text-blue-900 text-center">
            Simple, Transparent Partner Pricing
          </h2>
          <p className="mt-2 text-center text-gray-600 text-sm md:text-base">
            Start free with your first 3 matched candidates—upgrade only when you see the quality.
          </p>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Founding Partner Trial */}
            <div className="p-6 border-2 border-emerald-500 rounded-xl bg-emerald-50/40 flex flex-col justify-between">
              <div>
                <span className="inline-block text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Start Here
                </span>
                <h3 className="mt-2 text-xl font-bold text-blue-900">
                  Founding Partner Trial
                </h3>
                <p className="mt-1 text-2xl font-extrabold text-emerald-700">$0</p>
                <ul className="mt-4 space-y-2 text-sm text-gray-700 list-disc list-inside">
                  <li>Free branded company profile page</li>
                  <li>Up to 4–5 open talent pipeline roles</li>
                  <li>First 3 pre-screened matched candidates free</li>
                  <li>No credit card or long-term contract required</li>
                </ul>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={handleGoToCreateCompany}
                  className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 text-sm"
                >
                  Start Free Trial
                </button>
              </div>
            </div>

            {/* Growth Pipeline Partner */}
            <div className="p-6 border-2 border-blue-900 rounded-xl bg-white shadow-md flex flex-col justify-between">
              <div>
                <span className="inline-block text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-900">
                  Most Popular
                </span>
                <h3 className="mt-2 text-xl font-bold text-blue-900">
                  Pipeline Partner
                </h3>
                <p className="mt-1 text-2xl font-extrabold text-blue-900">
                  $200–$250 <span className="text-sm font-normal text-gray-600">/ month</span>
                </p>
                <ul className="mt-4 space-y-2 text-sm text-gray-700 list-disc list-inside">
                  <li>Unlimited open early-career talent pipelines</li>
                  <li>Full directory search across 7,000+ members</li>
                  <li>Direct candidate messaging &amp; resume access</li>
                  <li>Featured company placement to opted-in talent</li>
                  <li>Cancel anytime — no per-hire placement fees</li>
                </ul>
              </div>
              <div className="mt-6">
                <a
                  href={mailto}
                  className="block text-center w-full rounded-lg bg-blue-900 hover:bg-blue-950 text-white font-semibold py-2.5 text-sm"
                >
                  Activate Partner Plan →
                </a>
              </div>
            </div>

            {/* Custom / Multi-Team */}
            <div className="p-6 border rounded-xl bg-gray-50 flex flex-col justify-between">
              <div>
                <span className="inline-block text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-gray-200 text-gray-800">
                  High-Volume Hiring
                </span>
                <h3 className="mt-2 text-xl font-bold text-blue-900">
                  Custom Campus &amp; Cohort Plan
                </h3>
                <p className="mt-1 text-2xl font-extrabold text-blue-900">Custom</p>
                <ul className="mt-4 space-y-2 text-sm text-gray-700 list-disc list-inside">
                  <li>Dedicated human candidate screening &amp; shortlists</li>
                  <li>Virtual job fair &amp; university cohort spotlights</li>
                  <li>PitchPoint video pitch screening prompts</li>
                  <li>Multi-recruiter seats &amp; custom CSV/ATS exports</li>
                </ul>
              </div>
              <div className="mt-6">
                <a
                  href={mailto}
                  className="block text-center w-full rounded-lg border border-blue-900 text-blue-900 hover:bg-blue-50 font-semibold py-2.5 text-sm"
                >
                  Contact {SALES_EMAIL}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Founding Offer Banner */}
      <section className="bg-emerald-600">
        <div className="mx-auto max-w-6xl px-4 py-10 text-white">
          <div className="grid md:grid-cols-2 gap-6 items-center">
            <div>
              <h3 className="text-2xl md:text-3xl font-extrabold">
                Founding Partner Offer (Zero Risk)
              </h3>
              <ul className="mt-3 space-y-1.5 list-disc list-inside text-emerald-50 text-sm md:text-base">
                <li>Free branded company profile on YPropel</li>
                <li>Up to 4–5 open talent pipeline roles set up for your team</li>
                <li>Your first 3 pre-screened matched candidates delivered free</li>
                <li>Continue at $200–$250/mo only if candidate quality meets your bar</li>
              </ul>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 md:justify-end">
              <button
                type="button"
                onClick={handleGoToCreateCompany}
                className="inline-flex items-center justify-center rounded-lg bg-white text-emerald-700 font-semibold px-6 py-3 hover:bg-emerald-50"
              >
                Create Free Company Profile
              </button>
            </div>
            <div className="md:col-span-2 mt-1">
              <EmailChip withLink darkBg />
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" ref={faqRef} className="bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-3xl font-bold text-blue-900 text-center">FAQ</h2>
          <div className="mt-6 divide-y divide-gray-200 border rounded-xl bg-white">
            {[
              {
                q: "What makes YPropel different from traditional job boards?",
                a: "Instead of waiting for cold applicants on one-off postings, YPropel maintains continuous talent pipelines of 7,000+ students and early-career professionals (0–5 years) who have already declared their target roles and opted into company matching.",
              },
              {
                q: "What is included in the Founding Partner trial?",
                a: "You get a free branded company profile, up to 4–5 open pipeline roles, and your first 3 matched candidates delivered free so you can evaluate candidate quality firsthand.",
              },
              {
                q: "What happens after our first 3 free matched candidates?",
                a: "If you love the talent quality, you can continue on our Pipeline Partner plan ($200–$250/month) for unlimited open pipelines, full member directory search, and direct messaging. There are no placement fees or long-term contracts.",
              },
              {
                q: "Which roles and backgrounds are strongest on YPropel?",
                a: "Our 7,000+ community spans internships, new grads, and 0–5 year professionals across Software Engineering, Product Management, Marketing, Social Media, Cybersecurity, Finance, and Business Operations.",
              },
              {
                q: "Can your team help set up our company page and pipeline roles?",
                a: `Yes—email ${SALES_EMAIL} with your careers page or 4–5 target roles and we will set up your branded profile and start matching candidates for you.`,
              },
            ].map((item) => (
              <details key={item.q} className="p-5 group">
                <summary className="cursor-pointer font-semibold text-blue-900 flex justify-between items-center">
                  {item.q}{" "}
                  <span className="text-gray-400 group-open:rotate-180 transition">⌄</span>
                </summary>
                <p className="mt-2 text-gray-700 text-sm md:text-base">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-blue-900">
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-white">
          <h2 className="text-3xl font-extrabold">
            Start building your early-career pipeline today.
          </h2>
          <p className="mt-2 text-blue-100 max-w-2xl mx-auto">
            Claim your free branded company profile, open 4–5 talent pipelines, and meet your
            first 3 matched candidates on us.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleGoToCreateCompany}
              className="inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 px-6 py-3 font-semibold"
            >
              Create Free Company Profile
            </button>
          </div>
          <div className="mt-4 flex justify-center">
            <EmailChip withLink darkBg />
          </div>
        </div>
      </section>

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
            <a className="hover:text-blue-900" href={mailto}>
              Contact
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}