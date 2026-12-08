import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiFetch } from "../apiClient";

type Article = {
  id: number;
  title: string;
  cover_image?: string;
  content: string;
  total_likes?: number;
};

export default function ArticlesPage() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [isGuest, setIsGuest] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsGuest(!localStorage.getItem("token"));
    }

    const fetchArticles = async () => {
      try {
        const res = await apiFetch("/articles");
        const data = await res.json();
        setArticles(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to fetch articles:", err);
      }
    };

    fetchArticles();
  }, []);

  const getExcerpt = (htmlContent: string, maxLength = 120) => {
    if (!htmlContent) return "";
    const text =
      typeof document !== "undefined"
        ? (() => {
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = htmlContent;
            return tempDiv.textContent || tempDiv.innerText || "";
          })()
        : htmlContent.replace(/<[^>]*>/g, " ");

    const clean = text.replace(/\s+/g, " ").trim();
    if (clean.length <= maxLength) return clean;
    return clean.substring(0, maxLength) + "...";
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {isGuest && (
        <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-blue-900">
              Exploring YPropel Career Articles as a Guest
            </p>
            <p className="text-xs text-blue-800 mt-0.5">
              Create a free account to read full articles, like posts, and
              connect with early-career peers &amp; hiring teams.
            </p>
          </div>
          <Link
            href="/main?next=/articles"
            className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Join Free / Sign In
          </Link>
        </div>
      )}

      <h1 className="text-3xl font-bold text-blue-900 mb-6">📚 Articles</h1>

      {articles.length === 0 ? (
        <p className="text-gray-500">No articles available.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
          {articles.map((article) => (
            <div
              key={article.id}
              className="border rounded shadow hover:shadow-lg cursor-pointer bg-white flex flex-col"
              onClick={() => router.push(`/articles/${article.id}`)}
            >
              {article.cover_image && (
                <img
                  src={article.cover_image}
                  alt={article.title}
                  className="w-full h-48 object-cover rounded-t"
                />
              )}
              <div className="p-4 flex flex-col flex-grow">
                <h2 className="text-lg font-semibold text-blue-800 mb-2">
                  {article.title}
                </h2>
                <p className="text-sm text-green-600 font-semibold mb-2">
                  ♥ Likes: {article.total_likes ?? 0}
                </p>
                <p className="text-gray-600 text-sm flex-grow">
                  {getExcerpt(article.content)}
                </p>
                <span className="mt-3 text-green-600 font-semibold text-sm">
                  Read More →
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}