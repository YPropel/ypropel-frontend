/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useState } from "react";
import { apiFetch } from "../../apiClient";

type Product = {
  id: number;
  title: string;
  note?: string;
  price_text?: string;
  image_url?: string | null;
  affiliate_url: string;
  store?: string | null;
};

function storeOf(p: Product): string {
  if (p.store) return p.store;
  try {
    const h = new URL(p.affiliate_url).hostname.replace(/^www\./, "");
    if (/amazon\.|amzn\.to|^a\.co$/i.test(h)) return "Amazon";
    const base = h.split(".").slice(-2, -1)[0] || h;
    return base.charAt(0).toUpperCase() + base.slice(1);
  } catch {
    return "store";
  }
}

function imageSrc(url: string): string {
  // Resize only Cloudinary images; other stores' images are used as-is
  return url.includes("res.cloudinary.com") && url.includes("/upload/")
    ? url.replace("/upload/", "/upload/c_fill,g_auto,w_600,h_600,f_auto,q_auto/")
    : url;
}

export default function ShopPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch(`/shop/products?category=dorm-essentials`);
        const data = await res.json();
        setProducts(Array.isArray(data) ? data : []);
      } catch {
        setProducts([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div className="p-6">Loading…</div>;

  const hasAmazon = products.some((p) => storeOf(p) === "Amazon");

  return (
    <div className="max-w-6xl mx-auto p-6">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-blue-900">Dorm Essentials</h1>
        <p className="text-gray-600 mt-1">Practical picks for move-in — curated for students.</p>
        <p className="text-xs text-gray-500 mt-2 border-l-4 border-gray-200 pl-2">
          Disclosure: some links on this page are affiliate links. If you buy through them, YPropel may
          earn a small commission at no extra cost to you.
          {hasAmazon && " As an Amazon Associate, YPropel earns from qualifying purchases."}
        </p>
      </header>

      {products.length === 0 ? (
        <p>No products yet. Check back soon!</p>
      ) : (
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-6">
          {products.map((p) => {
            const store = storeOf(p);
            return (
              <article key={p.id} className="border rounded-xl bg-white overflow-hidden shadow-sm flex flex-col">
                {p.image_url ? (
                  <img
                    src={imageSrc(p.image_url)}
                    alt={p.title}
                    className="w-full h-56 object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-56 bg-gradient-to-br from-blue-50 to-emerald-50 flex flex-col items-center justify-center text-center px-4">
                    <span className="text-5xl">🛏️</span>
                    <span className="mt-2 text-sm text-blue-900 font-medium">Dorm pick</span>
                  </div>
                )}
                <div className="p-4 space-y-2 flex-1 flex flex-col">
                  <h2 className="font-semibold text-blue-900">{p.title}</h2>
                  {p.note && <p className="text-sm text-gray-700">{p.note}</p>}
                  {store === "Amazon" ? (
                    <p className="text-xs text-gray-500">See today&apos;s price on Amazon</p>
                  ) : (
                    p.price_text && <p className="text-xs text-gray-500">{p.price_text}</p>
                  )}
                  <div className="flex-1" />
                  <a
                    href={p.affiliate_url}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    className="inline-flex items-center justify-center rounded-lg px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                  >
                    View on {store}
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
