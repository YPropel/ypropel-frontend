"use client";
import { useRouter } from "next/router";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../apiClient";

type Article = {
  id: number;
  title: string;
  content: string;
  cover_image?: string;
  published_at: string;
  total_likes?: number;
};

function getPreviewHtml(rawContent: string): { previewHtml: string; isTruncated: boolean } {
  const normalized = rawContent.replace(/\r\n/g, "\n").trim();
  const paragraphs = normalized.split(/\n\s*\n/).filter(Boolean);

  if (paragraphs.length > 4) {
    const firstFour = paragraphs.slice(0, 4).join("\n\n");
    return {
      previewHtml: firstFour.replace(/\n/g, "<br />"),
      isTruncated: true,
    };
  }

  if (normalized.length > 1100) {
    const cut = normalized.slice(0, 1100);
    const lastSpace = cut.lastIndexOf(" ");
    const safeCut = lastSpace > 600 ? cut.slice(0, lastSpace) : cut;
    return {
      previewHtml: `${safeCut}...`.replace(/\n/g, "<br />"),
      isTruncated: true,
    };
  }

  return {
    previewHtml: normalized.replace(/\n/g, "<br />"),
    isTruncated: false,
  };
}
export default function ArticleDetailPage() {
  const router = useRouter();
  const { id } = router.query;
  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);
  const [totalLikes, setTotalLikes] = useState(0);
  const [userLiked, setUserLiked] = useState(false);
  const [isGuest, setIsGuest] = useState(false);

  useEffect(() => {
    if (!id) return;

    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    setIsGuest(!token);

    const fetchArticle = async () => {
      try {
        const res = await apiFetch(`/articles/${id}`);
        if (res.ok) {
          const data = await res.json();
          setArticle(data);
          if (typeof data.total_likes === "number") {
            setTotalLikes(data.total_likes);
          }
        }
        if (token) {
          const resLikes = await apiFetch(`/articles/${id}/likes`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
          if (resLikes.ok) {
            const likesData = await resLikes.json();
            setTotalLikes(likesData.totalLikes);
            setUserLiked(likesData.userLiked);
          }
        }
      } catch (err) {
        console.error("Failed to load article or likes:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchArticle();
  }, [id]);

  const { previewHtml, isTruncated } = useMemo(() => {
    if (!article?.content) return { previewHtml: "", isTruncated: false };
    return getPreviewHtml(article.content);
  }, [article?.content]);

  if (loading) return <p className="p-6">Loading...</p>;
  if (!article) return <p className="p-6">Article not found.</p>;

  const toggleLike = async () => {
    if (!id) return;
    const token =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;

    if (!token) {
      router.push(`/main?next=/articles/${id}`);
      return;
    }

    try {
      const method = userLiked ? "DELETE" : "POST";
      const res = await apiFetch(`/articles/${id}/like`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.ok) {
        setUserLiked(!userLiked);
        setTotalLikes((count) => (userLiked ? count - 1 : count + 1));
      } else {
        alert("Failed to update like");
      }
    } catch {
      alert("Error updating like");
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-4">
        <Link
          href="/articles"
          className="text-sm font-medium text-blue-900 hover:underline"
        >
          ← Back to Articles
        </Link>
      </div>

      {article.cover_image && (
        <img
          src={article.cover_image}
          alt={article.title}
          className="w-full h-64 object-cover rounded mb-6"
        />
      )}

      <h1 className="text-3xl font-bold text-blue-900 mb-2">{article.title}</h1>
      <p className="text-sm text-gray-500 mb-6">
        Published on {new Date(article.published_at).toLocaleDateString()}
      </p>

      {isGuest ? (
        <div>
          {/* Partial preview with subtle fade-out at bottom */}
          <div className="relative">
            <div
              className="prose max-w-none text-gray-800 leading-relaxed"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
            {isTruncated && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white to-transparent" />
            )}
          </div>

          {/* Gated Like counter + Sign-Up Unlock Box */}
          <div className="mt-6 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-emerald-50 p-6 text-center shadow-sm space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              Free Member Preview
            </p>
            <h2 className="text-xl font-bold text-blue-900">
              Create a free YPropel account to read the full article &amp; like
            </h2>
            <p className="text-sm text-gray-600 max-w-lg mx-auto">
              Join 7,600+ students and early-career professionals to unlock all
              career articles, like &amp; bookmark posts, and get matched with
              hiring companies.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={`/main?next=/articles/${id}`}
                className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Sign Up Free to Continue Reading
              </Link>
              <button
                type="button"
                onClick={toggleLike}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                ♡ Like ({totalLikes})
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div
            className="prose max-w-none text-gray-800 leading-relaxed"
            dangerouslySetInnerHTML={{
              __html: article.content.replace(/\n/g, "<br />"),
            }}
          />

          <button
            onClick={toggleLike}
            className={`mt-6 px-4 py-2 rounded font-medium ${
              userLiked
                ? "bg-red-600 text-white"
                : "bg-gray-200 text-gray-900 hover:bg-gray-300"
            }`}
          >
            {userLiked ? "♥ Liked" : "♡ Like"} ({totalLikes})
          </button>
        </>
      )}
    </div>
  );
}