/* components/ShopBulkAdd.tsx
   Admin: paste many product links at once, review the filled-in details, save them all. */
/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";

const UploadImageButton = dynamic(() => import("./UploadImageButton"), { ssr: false });

type Row = {
  input: string;
  ok: boolean;
  store: string;
  title: string;
  price_text: string;
  image_url: string;
  affiliate_url: string;
  note?: string;
  warning?: string;
  error?: string;
  selected?: boolean;
};

type Category = { id: number; slug: string; name: string };

export default function ShopBulkAdd() {
  const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";
  const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD || "";
  const UPLOAD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UNSIGNED_PRESET || "";
  const FOLDER = process.env.NEXT_PUBLIC_CLOUDINARY_FOLDER || "ypropel-shop";

  const [links, setLinks] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState("dorm-essentials");
  const [busy, setBusy] = useState<"" | "reading" | "saving">("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch(`${API_BASE}/shop/categories`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setCategories(d))
      .catch(() => {});
  }, [API_BASE]);

  const token = () => (typeof window !== "undefined" ? localStorage.getItem("token") : null);

  const linkCount = Array.from(
    new Set(links.split(/[\s,]+/).filter((s) => /^https?:\/\//i.test(s.trim())))
  ).length;

  const readLinks = async () => {
    setMsg("");
    if (!token()) return setMsg("You must be logged in as an admin.");
    setBusy("reading");
    try {
      const res = await fetch(`${API_BASE}/admin/shop/preview-links`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ links }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't read the links");
      setRows(
        (data.rows as Row[]).map((r) => ({
          ...r,
          selected: r.ok && !(r.warning || "").startsWith("Already in your shop"),
        }))
      );
    } catch (e: any) {
      setMsg(e?.message || "Couldn't read the links");
    } finally {
      setBusy("");
    }
  };

  const update = (i: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const chosen = rows.filter((r) => r.selected);
  const missingName = chosen.filter((r) => !r.title.trim()).length;

  const saveAll = async () => {
    setMsg("");
    if (missingName) return setMsg(`Add a name to ${missingName} product(s) first, or untick them.`);
    if (!token()) return setMsg("You must be logged in as an admin.");
    setBusy("saving");
    try {
      const res = await fetch(`${API_BASE}/admin/shop/products/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify({
          category_slug: category,
          items: chosen.map(({ title, price_text, image_url, affiliate_url, store, note }) => ({
            title, price_text, image_url, affiliate_url, store, note,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't save");
      const skipped = (data.skipped || []) as { title: string; reason: string }[];
      setMsg(
        `✅ Added ${data.added} product(s) to the shop.` +
          (skipped.length ? ` Skipped ${skipped.length}: ${skipped.map((s) => `${s.title} (${s.reason})`).join("; ")}` : "")
      );
      setRows([]);
      setLinks("");
    } catch (e: any) {
      setMsg(e?.message || "Couldn't save");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="bg-white border rounded p-4 shadow-sm space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-blue-900">Add many products at once</h2>
        <p className="text-sm text-gray-600 mt-1">
          Paste up to 50 product links, one per line. Use your affiliate links (Amazon SiteStripe links or
          links from Walmart, Target, etc.). YPropel fills in the name, photo and price where the store allows it.
        </p>
      </div>

      <textarea
        className="w-full border rounded px-3 py-2 font-mono text-xs h-40"
        value={links}
        onChange={(e) => setLinks(e.target.value)}
        placeholder={"https://www.amazon.com/...\nhttps://amzn.to/...\nhttps://www.target.com/p/..."}
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={readLinks}
          disabled={!linkCount || busy !== ""}
          className="px-4 py-2 bg-blue-900 text-white rounded hover:bg-blue-950 disabled:opacity-60"
        >
          {busy === "reading" ? "Reading links…" : `Fill in details${linkCount ? ` (${linkCount})` : ""}`}
        </button>
        <label className="text-sm text-gray-600">
          Category{" "}
          <select
            className="border rounded px-2 py-1 ml-1"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.length === 0 && <option value="dorm-essentials">Dorm Essentials</option>}
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>
        </label>
      </div>

      {rows.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            Check each product, fix anything that's missing, then press <b>Add to shop</b>.
          </p>

          {rows.map((r, i) => (
            <div
              key={i}
              className={`border rounded p-3 flex gap-3 ${r.selected ? "bg-white" : "bg-gray-50 opacity-70"}`}
            >
              <input
                type="checkbox"
                className="mt-2"
                checked={!!r.selected}
                disabled={!r.ok}
                onChange={(e) => update(i, { selected: e.target.checked })}
              />
              <div className="w-20 h-20 flex-shrink-0 rounded border bg-gray-100 flex items-center justify-center overflow-hidden">
                {r.image_url ? (
                  <img src={r.image_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-2xl">🛏️</span>
                )}
              </div>
              <div className="flex-1 space-y-2 min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-900 font-semibold">{r.store || "?"}</span>
                  <a href={r.affiliate_url || r.input} target="_blank" rel="noopener noreferrer" className="text-gray-500 truncate underline">
                    {r.affiliate_url || r.input}
                  </a>
                </div>
                {r.error && <p className="text-xs text-red-700">{r.error}</p>}
                {r.warning && <p className="text-xs text-amber-700">{r.warning}</p>}
                {r.ok && (
                  <>
                    <input
                      className="w-full border rounded px-2 py-1 text-sm"
                      value={r.title}
                      onChange={(e) => update(i, { title: e.target.value })}
                      placeholder="Product name"
                    />
                    <div className="flex flex-wrap gap-2 items-center">
                      {r.store === "Amazon" ? (
                        <span className="text-xs text-gray-500">Price: shown as "See price on Amazon"</span>
                      ) : (
                        <input
                          className="w-28 border rounded px-2 py-1 text-sm"
                          value={r.price_text}
                          onChange={(e) => update(i, { price_text: e.target.value })}
                          placeholder="Price"
                        />
                      )}
                      <input
                        className="flex-1 min-w-[10rem] border rounded px-2 py-1 text-sm"
                        value={r.note || ""}
                        onChange={(e) => update(i, { note: e.target.value })}
                        placeholder="Short note (optional), e.g. Fits XL twin beds"
                      />
                      {CLOUD_NAME && UPLOAD_PRESET && (
                        <UploadImageButton
                          cloudName={CLOUD_NAME}
                          uploadPreset={UPLOAD_PRESET}
                          folder={FOLDER}
                          buttonText={r.image_url ? "Change photo" : "Add photo"}
                          onUploaded={(url) => update(i, { image_url: url })}
                        />
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={saveAll}
            disabled={!chosen.length || busy !== ""}
            className="px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy === "saving" ? "Saving…" : `Add to shop (${chosen.length})`}
          </button>
        </div>
      )}

      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}
