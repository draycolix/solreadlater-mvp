"use client";

import { useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { Bookmark, fetchUserBookmarks } from "@/lib/solana";

export default function BookmarkList({ ownerAddress }: { ownerAddress: string }) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const bms = await fetchUserBookmarks(new PublicKey(ownerAddress), 50);
      setBookmarks(bms);
    } catch (e: any) {
      setError(e.message || "Failed to load");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerAddress]);

  const filtered = filter
    ? bookmarks.filter(
        (b) =>
          b.url.toLowerCase().includes(filter.toLowerCase()) ||
          b.title.toLowerCase().includes(filter.toLowerCase()) ||
          b.tags.some((t) => t.toLowerCase().includes(filter.toLowerCase())),
      )
    : bookmarks;

  const allTags = Array.from(new Set(bookmarks.flatMap((b) => b.tags))).sort();

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">
          Your Bookmarks{" "}
          <span className="text-sm text-gray-500">({bookmarks.length})</span>
        </h2>
        <button
          onClick={load}
          disabled={loading}
          className="text-xs px-3 py-1 rounded bg-solana-dark border border-solana-border hover:border-solana-purple disabled:opacity-50"
        >
          {loading ? "Loading..." : "↻ Refresh"}
        </button>
      </div>

      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-4">
          <button
            onClick={() => setFilter("")}
            className={`text-xs px-2 py-0.5 rounded ${
              !filter ? "bg-solana-purple text-black" : "tag-pill"
            }`}
          >
            all
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setFilter(tag)}
              className={`text-xs px-2 py-0.5 rounded ${
                filter === tag ? "bg-solana-purple text-black" : "tag-pill"
              }`}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {error && <div className="text-red-400 text-sm mb-3">{error}</div>}

      {loading && bookmarks.length === 0 && (
        <div className="text-gray-500 text-sm py-8 text-center">Loading bookmarks from Solana...</div>
      )}

      {!loading && bookmarks.length === 0 && (
        <div className="text-gray-500 text-sm py-8 text-center">
          No bookmarks yet. Save your first one above ☝️
        </div>
      )}

      <ul className="space-y-3">
        {filtered.map((bm) => (
          <li
            key={bm.signature}
            className="bg-solana-dark border border-solana-border rounded-lg p-4 hover:border-solana-purple transition"
          >
            <a
              href={bm.url}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-white hover:text-solana-purple block break-all"
            >
              {bm.title}
            </a>
            <div className="text-xs text-gray-500 mt-1 break-all">{bm.url}</div>
            <div className="flex items-center justify-between mt-2 flex-wrap gap-2">
              <div className="flex flex-wrap gap-1">
                {bm.tags.map((t) => (
                  <span key={t} className="text-xs tag-pill px-1.5 py-0.5 rounded">
                    #{t}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-3 text-xs text-gray-500">
                <span>{new Date(bm.timestamp).toLocaleDateString()}</span>
                <a
                  href={`https://explorer.solana.com/tx/${bm.signature}?cluster=devnet`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-solana-purple"
                >
                  tx ↗
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}