/* eslint-disable @next/next/no-img-element */
import { apiFetch } from "../apiClient"; // Adjust path as needed
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import {
  FaBars,
  FaTimes,
  FaHome,
  FaNewspaper,
  FaBriefcase,
  FaComments,
  FaFileUpload,
  FaVideo,
  FaGraduationCap,
  FaSchool,
  FaUserGraduate,
  FaCalendarAlt,
  FaNewspaper as FaArticles,
  FaTools,
  FaUsers,
  FaUser,
  FaBuilding,
  FaPlusCircle,
  FaIdBadge,
} from "react-icons/fa";

type UserProfile = {
  name: string;
  photo_url?: string;
  experience_level?: string;
};

type MenuItem = {
  label: string;
  href?: string;
  icon: React.ReactNode;
  action?: "viewCompanyProfile";
};

const sidebarMenu: { title: string; items: MenuItem[] }[] = [
  {
    title: "Students' & Early-Career Resources",
    items: [
      { label: "Home", href: "/", icon: <FaHome /> },
      { label: "Latest News & Updates", href: "/news-updates", icon: <FaNewspaper /> },
      { label: "Jobs & Internships (0–5 Yrs)", href: "/apply-to-jobs", icon: <FaBriefcase /> },
      { label: "Discussion Board & Study Circle", href: "/discussion-board", icon: <FaComments /> },
      { label: "Upload Your Resume", href: "/upload-resume", icon: <FaFileUpload /> },
      { label: "PitchPoint Video Hub", href: "/pitchpoint", icon: <FaVideo /> },
      { label: "Mini-Courses", href: "/mini-courses", icon: <FaGraduationCap /> },
      { label: "High School Students Resources", href: "/high-school-resources", icon: <FaSchool /> },
      { label: "University Students Resources", href: "/university-students-resources", icon: <FaUserGraduate /> },
      { label: "Jobs Fair", href: "/job-fairs", icon: <FaCalendarAlt /> },
      { label: "Articles", href: "/articles", icon: <FaArticles /> },
      { label: "Freelance", href: "/freelance", icon: <FaTools /> },
      { label: "Members Directory", href: "/members", icon: <FaUsers /> },
    ],
  },
  {
    title: "Business",
    items: [
      { label: "Companies", href: "/companies", icon: <FaBuilding /> },
      { label: "Create Your Company Profile", href: "/CreateCompany", icon: <FaPlusCircle /> },
      {
        label: "View Your Company Profile",
        icon: <FaIdBadge />,
        action: "viewCompanyProfile",
      },
      { label: "My Company Pools", href: "/company-pools", icon: <FaUsers /> },
      { label: "Resume Database (Premium)", href: "/resume-database", icon: <FaFileUpload /> },
    ],
  },
  {
    title: "Your Account",
    items: [
      { label: "View-Edit Profile", href: "/profile", icon: <FaUser /> },
    ],
  },
];

const navyColor = "#001F54"; // Navy hex color

export default function Sidebar() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [checkingCompany, setCheckingCompany] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const fetchProfile = async (id: string | null) => {
    if (!id) {
      setProfile(null);
      return;
    }
    const token = localStorage.getItem("token");
    if (!token) {
      setProfile(null);
      return;
    }
    const res = await apiFetch(`/users/${id}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (res.ok) {
      const data = await res.json();
      setProfile(data);
    } else {
      setProfile(null);
    }
  };

  useEffect(() => {
    const id = localStorage.getItem("userId");
    setUserId(id);
    fetchProfile(id);

    const onLogout = () => {
      setUserId(null);
      setProfile(null);
      localStorage.removeItem("companyId");
    };
    window.addEventListener("logout", onLogout);

    return () => {
      window.removeEventListener("logout", onLogout);
    };
  }, []);

  useEffect(() => {
    fetchProfile(userId);
  }, [userId]);

  useEffect(() => {
    function onStorageChange(e: StorageEvent) {
      if (e.key === "token" || e.key === "userId") {
        const newId = localStorage.getItem("userId");
        setUserId(newId);
        if (newId) {
          fetchProfile(newId);
        } else {
          setProfile(null);
          localStorage.removeItem("companyId");
        }
      }
    }

    function onLogout() {
      setUserId(null);
      setProfile(null);
      localStorage.removeItem("companyId");
    }
    function onLogin() {
      localStorage.removeItem("companyId");
      const newId = localStorage.getItem("userId");
      setUserId(newId);
      if (newId) {
        fetchProfile(newId);
      }
    }
    function onProfileUpdated() {
      if (userId) {
        fetchProfile(userId);
      }
    }

    window.addEventListener("storage", onStorageChange);
    window.addEventListener("logout", onLogout);
    window.addEventListener("login", onLogin);
    window.addEventListener("profileUpdated", onProfileUpdated);

    return () => {
      window.removeEventListener("storage", onStorageChange);
      window.removeEventListener("logout", onLogout);
      window.removeEventListener("login", onLogin);
      window.removeEventListener("profileUpdated", onProfileUpdated);
    };
  }, [userId]);

  // Close mobile drawer automatically on route changes
  useEffect(() => {
    setMobileOpen(false);
  }, [router.asPath]);

  const handleViewCompanyProfile = async () => {
    if (checkingCompany) return;

    const token = localStorage.getItem("token");
    const currentUserId = userId || localStorage.getItem("userId");

    if (!token || !currentUserId) {
      setMobileOpen(false);
      router.push("/CreateCompany");
      return;
    }

    setCheckingCompany(true);
    try {
      // 1. Check cached companyId first and verify ownership
      const cachedCompanyId = localStorage.getItem("companyId");
      if (
        cachedCompanyId &&
        cachedCompanyId !== "null" &&
        cachedCompanyId !== "undefined"
      ) {
        const checkRes = await apiFetch(`/companies/${cachedCompanyId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (checkRes.ok) {
          const comp = await checkRes.json();
          if (comp?.id && String(comp.user_id) === String(currentUserId)) {
            setMobileOpen(false);
            router.push(`/company/${comp.id}`);
            return;
          }
        }
        localStorage.removeItem("companyId");
      }

      // 2. Otherwise look up the user's company from the companies list
      const listRes = await apiFetch("/companies", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (listRes.ok) {
        const companies = await listRes.json();
        if (Array.isArray(companies)) {
          const myCompany = companies.find(
            (c: any) => String(c.user_id) === String(currentUserId)
          );
          if (myCompany?.id) {
            localStorage.setItem("companyId", String(myCompany.id));
            setMobileOpen(false);
            router.push(`/company/${myCompany.id}`);
            return;
          }
        }
      }

      // 3. No company found for this user -> go to CreateCompany
      setMobileOpen(false);
      router.push("/CreateCompany");
    } catch {
      setMobileOpen(false);
      router.push("/CreateCompany");
    } finally {
      setCheckingCompany(false);
    }
  };

  const renderSidebarContent = () => (
    <>
      {/* Profile badge */}
      {profile && (
        <div className="border border-gray-300 rounded-lg p-4 mb-6 bg-gray-50 text-center shadow-sm">
          <img
            src={
              profile.photo_url && profile.photo_url.trim() !== ""
                ? `${profile.photo_url}?t=${new Date().getTime()}`
                : "/images/default-profile.png"
            }
            alt="Profile"
            className="w-16 h-16 rounded-full mx-auto object-cover"
            onError={(e) => {
              (e.target as HTMLImageElement).src = "/images/default-profile.png";
            }}
          />
          <h3 className="mt-2 font-semibold text-sm" style={{ color: navyColor }}>
            {profile.name}
          </h3>
          <p className="text-xs" style={{ color: navyColor }}>
            {profile.experience_level || "Student"}
          </p>
          <Link
            href="/profile"
            onClick={() => setMobileOpen(false)}
            className="text-xs underline hover:text-blue-800"
            style={{ color: navyColor }}
          >
            Edit Profile
          </Link>
        </div>
      )}

      {/* Sidebar Menu */}
      {sidebarMenu.map((section, idx) => (
        <div key={idx} className="mb-8">
          <h2 className="font-bold mb-3" style={{ color: navyColor }}>
            {section.title}
          </h2>
          <ul className="space-y-2">
            {section.items.map((item, subIdx) => (
              <li key={subIdx}>
                {item.action === "viewCompanyProfile" ? (
                  <button
                    type="button"
                    onClick={handleViewCompanyProfile}
                    disabled={checkingCompany}
                    className="flex items-center gap-2 text-left hover:underline disabled:opacity-60"
                    style={{ color: navyColor }}
                  >
                    <span className="text-lg">{item.icon}</span>
                    <span>
                      {checkingCompany ? "Opening Company..." : item.label}
                    </span>
                  </button>
                ) : (
                  <Link
                    href={item.href || "/"}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 hover:underline"
                    style={{ color: navyColor }}
                  >
                    <span className="text-lg">{item.icon}</span>
                    <span>{item.label}</span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}

      {/* About Us */}
      <div className="border border-gray-300 rounded p-3 text-gray-600 text-xs max-w-[90%] mx-auto mb-2">
        <Link
          href="/about"
          onClick={() => setMobileOpen(false)}
          className="hover:underline"
        >
          About Us
        </Link>
      </div>

      {/* Terms */}
      <div className="border border-gray-300 rounded p-3 text-gray-600 text-xs max-w-[90%] mx-auto mb-6">
        <Link
          href="/terms"
          onClick={() => setMobileOpen(false)}
          className="hover:underline"
        >
          Terms of Use
        </Link>
      </div>

      {/* Contact */}
      <div className="border border-gray-300 rounded p-3 text-gray-600 text-xs max-w-[90%] mx-auto">
        Contact Us at{" "}
        <a
          href="mailto:ypropel@ypropel.com"
          className="underline hover:text-blue-700"
        >
          ypropel@ypropel.com
        </a>
        .
      </div>
    </>
  );

  return (
    <>
      {/* Mobile-only floating Menu toggle button */}
      {!mobileOpen && (
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="md:hidden fixed top-3 left-3 z-40 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white/95 px-3 py-2 text-xs font-semibold shadow-md backdrop-blur"
          style={{ color: navyColor }}
        >
          <FaBars className="text-sm" />
          <span>Menu</span>
        </button>
      )}

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex bg-black/50"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full overflow-y-auto bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-gray-200">
              <span className="font-bold text-sm" style={{ color: navyColor }}>
                YPropel Menu
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-gray-600 hover:bg-gray-100"
              >
                <FaTimes className="text-lg" />
              </button>
            </div>

            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Desktop persistent sidebar */}
      <aside className="hidden md:block w-64 shrink-0 p-4 bg-white border-r border-gray-200 min-h-screen">
        {renderSidebarContent()}
      </aside>
    </>
  );
}