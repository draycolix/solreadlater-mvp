"use client";

import { useEffect, useState, useMemo } from "react";
import { PublicKey } from "@solana/web3.js";
import {
  Bookmark,
  fetchUserBookmarks,
  buildDeleteMemo,
  sendBookmarkMemo,
  SOLANA_NETWORK,
} from "@/lib/solana";
import { useWallet } from "@solana/wallet-adapter-react";

type SortMode = "newest" | "oldest" | "title";

export default function BookmarkList({ owner }: { owner: PublicKey }) {
  const { signTransaction } = useWallet();
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [sort, setSort] = useState<SortMode>("newest");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const bms = await fetchUserBookmarks(owner, 100);
      setBookmarks(bms);
    } catch (e: any) {
      setError(e?.message || "Failed to load bookmarks");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner.toBase58()]);

  // Collect all tags + counts
  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const bm of bookmarks) {
      for (const tag of bm.tags) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [bookmarks]);

  // Filter + sort
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let result = bookmarks.filter((bm) => {
      if (activeTag && !bm.tags.includes(activeTag)) return false;
      if (q) {
        const hay = `${bm.title} ${bm.url} ${bm.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sort === "newest") result.sort((a, b) => b.timestamp - a.timestamp);
    else if (sort === "oldest") result.sort((a, b) => a.timestamp - b.timestamp);
    else if (sort === "title") result.sort((a, b) => a.title.localeCompare(b.title));
    return result;
  }, [bookmarks, search, activeTag, sort]);

  async function handleDelete(bm: Bookmark) {
    if (!signTransaction) return;
    if (!confirm(`Delete "${bm.title}"?\n\nThis creates a delete marker on-chain (bookmark itself remains, but marked deleted in your view).`)) return;
    try {
      const memo = buildDeleteMemo(bm.url, bm.timestamp);
      await sendBookmarkMemo(signTransaction, owner, memo);
      await load();
    } catch (e: any) {
      alert(`Delete failed: ${e?.message || "unknown error"}`);
    }
  }

  function toggleExpand(sig: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(sig)) next.delete(sig);
      else next.add(sig);
      return next;
    });
  }

  function exportJson() {
    const data = {
      version: 1,
      network: SOLANA_NETWORK,
      exportedAt: new Date().toISOString(),
      wallet: owner.toBase58(),
      bookmarks: filtered.map((bm) => ({
        url: bm.url,
        title: bm.title,
        tags: bm.tags,
        savedAt: new Date(bm.timestamp).toISOString(),
        signature: bm.signature,
        arweaveRef: bm.arRef,
      })),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solreadlater-${owner.toBase58().slice(0, 8)}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-lg font-semibold text-gray-200">
          Your Bookmarks
          {bookmarks.length > 0 && (
            <span className="ml-2 text-sm text-gray-500 font-normal">
              ({filtered.length}{filtered.length !== bookmarks.length && ` of ${bookmarks.length}`})
            </span>
          )}
        </h2>
        <div className="flex gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 rounded text-xs text-gray-200"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
          {bookmarks.length > 0 && (
            <button
              onClick={exportJson}
              className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 rounded text-xs text-gray-200"
              title="Export filtered bookmarks as JSON"
            >
              Export JSON
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      {bookmarks.length > 0 && (
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-gray-900/50 border border-gray-800 rounded p-2">
            <div className="text-xl font-bold text-purple-300">{bookmarks.length}</div>
            <div className="text-xs text-gray-500">Bookmarks</div>
          </div>
          <div className="bg-gray-900/50 border border-gray-800 rounded p-2">
            <div className="text-xl font-bold text-pink-300">{tagCounts.length}</div>
            <div className="text-xs text-gray-500">Unique tags</div>
          </div>
          <div className="bg-gray-900/50 border border-gray-800 rounded p-2">
            <div className="text-xl font-bold text-blue-300">
              {Math.round(bookmarks.reduce((acc, bm) => acc + bm.url.length, 0) / 1024)}KB
            </div>
            <div className="text-xs text-gray-500">URL data</div>
          </div>
        </div>
      )}

      {/* Search + sort */}
      {bookmarks.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, url, tag..."
            className="flex-1 min-w-[200px] bg-gray-950 border border-gray-700 rounded px-3 py-1.5 text-sm text-gray-100 focus:border-purple-500 focus:outline-none"
          />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            className="bg-gray-950 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">By title</option>
          </select>
        </div>
      )}

      {/* Tag filter */}
      {tagCounts.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setActiveTag(null)}
            className={`px-2 py-0.5 rounded text-xs border ${
              !activeTag
                ? "bg-purple-900/60 border-purple-500 text-purple-100"
                : "bg-gray-900 border-gray-700 text-gray-400 hover:border-gray-600"
            }`}
          >
            All
          </button>
          {tagCounts.slice(0, 20).map(([tag, count]) => (
            <button
              key={tag}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
              className={`px-2 py-0.5 rounded text-xs border ${
                activeTag === tag
                  ? "bg-purple-900/60 border-purple-500 text-purple-100"
                  : "bg-gray-900 border-gray-700 text-gray-400 hover:border-gray-600"
              }`}
            >
              #{tag} <span className="opacity-50">({count})</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="text-xs text-red-400 bg-red-950/30 border border-red-900 rounded p-2">{error}</div>
      )}

      {loading && bookmarks.length === 0 && (
        <div className="text-center text-sm text-gray-500 py-8">Loading bookmarks from chain...</div>
      )}

      {!loading && bookmarks.length === 0 && !error && (
        <div className="text-center text-sm text-gray-500 py-8 border border-dashed border-gray-800 rounded">
          No bookmarks yet. Save your first one above to get started.
        </div>
      )}

      {!loading && filtered.length === 0 && bookmarks.length > 0 && (
        <div className="text-center text-sm text-gray-500 py-6 border border-dashed border-gray-800 rounded">
          No bookmarks match your search/filter.
        </div>
      )}

      <ul className="space-y-2">
        {filtered.map((bm) => {
          const expanded = expandedIds.has(bm.signature);
          return (
            <li
              key={bm.signature}
              className="bg-gray-900/40 border border-gray-800 rounded p-3 hover:border-gray-700 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <a
                    href={bm.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-purple-300 hover:text-purple-200 hover:underline font-medium block truncate"
                  >
                    {bm.title}
                  </a>
                  <div className="text-xs text-gray-500 truncate mt-0.5">{bm.url}</div>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    {bm.tags.map((t) => (
                      <button
                        key={t}
                        onClick={() => setActiveTag(activeTag === t ? null : t)}
                        className="text-xs text-purple-400 hover:text-purple-200"
                      >
                        #{t}
                      </button>
                    ))}
                    <span className="text-xs text-gray-600">•</span>
                    <span className="text-xs text-gray-500">
                      {new Date(bm.timestamp).toLocaleDateString()}
                    </span>
                    {bm.arRef && (
                      <>
                        <span className="text-xs text-gray-600">•</span>
                        <a
                          href={`https://arweave.net/${bm.arRef.replace("ar://", "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-orange-400 hover:text-orange-300"
                        >
                          Archived
                        </a>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <button
                    onClick={() => toggleExpand(bm.signature)}
                    className="text-xs text-gray-500 hover:text-gray-300 px-2 py-0.5"
                    title="Show details"
                  >
                    {expanded ? "▲" : "▼"}
                  </button>
                  <button
                    onClick={() => handleDelete(bm)}
                    className="text-xs text-red-500 hover:text-red-300 px-2 py-0.5"
                    title="Delete (creates on-chain delete marker)"
                  >
                    Delete
                  </button>
                </div>
              </div>
              {expanded && (
                <div className="mt-2 pt-2 border-t border-gray-800 text-xs text-gray-500 space-y-1 break-all">
                  <div>
                    <span className="text-gray-600">Saved:</span>{" "}
                    {new Date(bm.timestamp).toLocaleString()}
                  </div>
                  <div>
                    <span className="text-gray-600">TX:</span>{" "}
                    <a
                      href={`https://explorer.solana.com/tx/${bm.signature}?cluster=${SOLANA_NETWORK}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-purple-400 hover:text-purple-300"
                    >
                      {bm.signature}
                    </a>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
