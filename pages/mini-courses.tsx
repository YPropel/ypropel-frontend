import React, { useEffect, useState } from "react";
import AuthGuard from "../components/AuthGuard";
import { apiFetch } from "../apiClient";
import { PremiumUpgradeModal } from "../components/AiResumeTailor";

type MiniCourse = {
  id: number;
  title: string;
  description: string | null;
  brief?: string | null;
  cover_photo_url?: string;
  content_url?: string;
};

export default function MiniCoursesPage() {
  const [courses, setCourses] = useState<MiniCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCourse, setSelectedCourse] = useState<MiniCourse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [subscriptionId, setSubscriptionId] = useState<string | null>(null);
  const [userLoading, setUserLoading] = useState(true);
  const [showPremiumMessage, setShowPremiumMessage] = useState(false);
  const [ownedCourseIds, setOwnedCourseIds] = useState<number[]>([]);
  const [upgradeCourse, setUpgradeCourse] = useState<MiniCourse | null>(null);

  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelMessage, setCancelMessage] = useState("");

  // Fetch courses
  useEffect(() => {
    async function fetchCourses() {
      try {
        const res = await apiFetch("/mini-courses");
        if (!res.ok) throw new Error("Failed to fetch courses");
        const data = await res.json();
        setCourses(data);
      } catch (err: any) {
        setError(err.message || "Unknown error");
      } finally {
        setLoading(false);
      }
    }
    fetchCourses();
  }, []);

  // Fetch user profile to get is_premium & subscriptionId
  useEffect(() => {
    async function fetchUserProfile() {
      try {
        const token = localStorage.getItem("token");
        if (!token) return;

        const res = await apiFetch("/users/me", {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) throw new Error("Failed to fetch user profile");

        const data = await res.json();

        // Normalize is_premium to boolean true/false here:
        setIsPremium(data.is_premium === "t" || data.is_premium === true);

        setSubscriptionId(data.subscription_id || null);

        // Courses bought one by one ($4.99, lifetime)
        const owned = await apiFetch("/ai-resume/my-courses", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (owned.ok) {
          const o = await owned.json();
          setOwnedCourseIds(Array.isArray(o.courseIds) ? o.courseIds : []);
        }
      } catch {
        setIsPremium(false);
      } finally {
        setUserLoading(false);
      }
    }
    fetchUserProfile();
  }, []);

 // Cancel subscription
async function handleCancelSubscription() {
  if (!subscriptionId) return;
  setCancelLoading(true);
  setCancelMessage("");

  try {
    const token = localStorage.getItem("token");
    if (!token) {
      setCancelMessage("You must be logged in to cancel your subscription.");
      setCancelLoading(false);
      return;
    }

    const res = await apiFetch("/stripe/cancel-subscription", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`, // ✅ Send token for authenticateToken
      },
      body: JSON.stringify({ subscriptionId }),
    });

    const data = await res.json();

    if (res.ok) {
      setCancelMessage(data.message || "Subscription cancellation scheduled.");
      setIsPremium(false); // update local state
      setSubscriptionId(null);
    } else {
      setCancelMessage(data.error || "Failed to cancel subscription.");
    }
  } catch (err) {
    console.error("Cancel subscription error:", err);
    setCancelMessage("Failed to cancel subscription.");
  } finally {
    setCancelLoading(false);
  }
}


  // After buying a single course, Stripe sends members back with ?course=ID
  useEffect(() => {
    if (userLoading || loading || typeof window === "undefined") return;
    const id = Number(new URLSearchParams(window.location.search).get("course"));
    if (id && (isPremium || ownedCourseIds.includes(id))) {
      openCourseDetail(id);
      window.history.replaceState(null, "", "/mini-courses");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, loading, isPremium, ownedCourseIds]);

  // Open course detail
  async function openCourseDetail(id: number) {
    if (userLoading) return;
    if (!isPremium && !ownedCourseIds.includes(id)) {
      setUpgradeCourse(courses.find((c) => c.id === id) || null);
      setShowPremiumMessage(true);
      return;
    }

    setShowPremiumMessage(false);
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const res = await apiFetch(`/mini-courses/${id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` },
      });
      if (res.status === 402) {
        setUpgradeCourse(courses.find((c) => c.id === id) || null);
        setShowPremiumMessage(true);
        return;
      }
      if (!res.ok) throw new Error("Failed to fetch course details");
      const data = await res.json();
      setSelectedCourse(data);
    } catch (err: any) {
      setDetailError(err.message || "Unknown error");
    } finally {
      setLoadingDetail(false);
    }
  }

  function closeModal() {
    setSelectedCourse(null);
    setDetailError(null);
  }

  if (userLoading) return <p>Loading user info...</p>;
  if (loading) return <p>Loading courses...</p>;
  if (error) return <p className="text-red-600">Error: {error}</p>;


  return (
    <AuthGuard>
      <div className="container mx-auto p-4">
        <h1 className="text-3xl font-bold mb-6">Mini Courses</h1>

        {/* Cancel subscription UI */}
        {isPremium && subscriptionId && (
          <div className="mb-6 p-4 bg-gray-100 border rounded flex flex-col items-start">
            <div className="flex items-center justify-between w-full">
              <div>
                You have a premium subscription.
                {cancelMessage && (
                  <p className="mt-1 text-sm text-gray-600">{cancelMessage}</p>
                )}
              </div>
              <button
                onClick={handleCancelSubscription}
                disabled={cancelLoading}
                className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700"
              >
                {cancelLoading ? "Cancelling..." : "Cancel Subscription"}
              </button>
            </div>
            {/* Show cancellation confirmation and premium access revoked message */}
            {cancelMessage && (
              <p className="mt-4 text-red-700 font-semibold">
                Your subscription is canceled. You will no longer have access to premium features.
              </p>
            )}
          </div>
        )}

        {/* Premium upgrade window (same $8 Student Premium offer as jobs & freelance) */}
        {showPremiumMessage && !isPremium && (
          <PremiumUpgradeModal
            title="Unlock all mini courses"
            message="Mini courses are part of Student Premium, together with AI resume tailoring and more. Or buy just this one course."
            returnPath="/mini-courses"
            singleCourse={upgradeCourse ? { id: upgradeCourse.id, title: upgradeCourse.title } : undefined}
            onClose={() => setShowPremiumMessage(false)}
          />
        )}

        {/* Courses list */}
        <div className="divide-y divide-gray-300">
          {courses.map((course) => (
            <div
              key={course.id}
              className="cursor-pointer py-6"
              onClick={() => openCourseDetail(course.id)}
            >
              {course.cover_photo_url ? (
                <img
                  src={
                    course.cover_photo_url.startsWith("http")
                      ? course.cover_photo_url
                      : `h${course.cover_photo_url}`
                  }
                  alt={course.title}
                  className="w-full h-56 object-cover rounded mb-4"
                />
              ) : (
                <div className="w-full h-56 bg-gray-200 flex items-center justify-center rounded mb-4">
                  <span className="text-gray-500 text-sm">No image</span>
                </div>
              )}

              <h2 className="text-2xl font-semibold mb-2">
                {course.title}
                {!isPremium && ownedCourseIds.includes(course.id) && (
                  <span className="ml-2 align-middle rounded bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                    Owned ✓
                  </span>
                )}
              </h2>
              <p className="text-gray-700 whitespace-pre-line mb-4">
                {course.brief || course.description || "No brief available."}
              </p>

              <button
                onClick={() => openCourseDetail(course.id)}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                aria-label={`Access course: ${course.title}`}
              >
                Access Course
              </button>
            </div>
          ))}
        </div>

        {/* Course details modal */}
        {selectedCourse && (
          <div
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
            onClick={closeModal}
          >
            <div
              className="bg-white rounded-lg max-w-3xl w-full max-h-[80vh] overflow-y-auto p-6 relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="absolute top-2 right-2 text-gray-600 hover:text-gray-900"
                onClick={closeModal}
                aria-label="Close course details"
              >
                &times;
              </button>

              {loadingDetail ? (
                <p>Loading course details...</p>
              ) : detailError ? (
                <p className="text-red-600">Error: {detailError}</p>
              ) : (
                <>
                  {selectedCourse.cover_photo_url && (
                    <img
                      src={
                        selectedCourse.cover_photo_url.startsWith("http")
                          ? selectedCourse.cover_photo_url
                          : `${selectedCourse.cover_photo_url}`
                      }
                      alt={selectedCourse.title}
                      className="w-full h-64 object-cover rounded mb-4"
                    />
                  )}

                  <h2 className="text-2xl font-bold mb-4">
                    {selectedCourse.title}
                  </h2>

                  {selectedCourse.content_url &&
                  selectedCourse.content_url.trim() !== "" ? (
                    <div
                      className="prose max-w-none"
                      dangerouslySetInnerHTML={{
                        __html: selectedCourse.content_url,
                      }}
                    />
                  ) : selectedCourse.description ? (
                    <p className="whitespace-pre-line">
                      {selectedCourse.description}
                    </p>
                  ) : (
                    <p>No content available.</p>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
