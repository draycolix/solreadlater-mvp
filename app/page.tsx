"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import {
  buildBookmarkMemo,
  sendBookmarkMemo,
  fetchPageTitle,
  SOLANA_NETWORK,
} from "@/lib/solana";
import BookmarkList from "@/components/BookmarkList";

export default function Home() {
  const { publicKey, signTransaction, connected } = useWallet();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "success" | "error"; msg?: string; sig?: string }>({ kind: "idle" });
  const [refreshKey, setRefreshKey] = useState(0);
  const [autoTitle, setAutoTitle] = useState(true);

  async function handleAutoTitle() {
    if (!url) return;
    setStatus({ kind: "saving", msg: "Fetching title..." });
    const t = await fetchPageTitle(url);
    setTitle(t);
    setStatus({ kind: "idle" });
  }

  async function handleSave() {
    if (!publicKey || !signTransaction) return;
    if (!url.trim()) {
      setStatus({ kind: "error", msg: "URL required" });
      return;
    }
    setStatus({ kind: "saving", msg: "Awaiting wallet signature..." });
    try {
      // Auto-fetch title if empty and autoTitle is on
      let finalTitle = title.trim() || url;
      if (!title.trim() && autoTitle) {
        setStatus({ kind: "saving", msg: "Fetching title..." });
        finalTitle = await fetchPageTitle(url);
        setTitle(finalTitle);
      }
      const tags = tagsInput
        .split(/[,\s]+/)
        .map((t) => t.replace(/^#/, "").trim())
        .filter(Boolean);

      const memo = buildBookmarkMemo(url, finalTitle, tags);
      const sig = await sendBookmarkMemo(signTransaction, publicKey, memo);
      setStatus({
        kind: "success",
        msg: `Saved! TX: ${sig.slice(0, 8)}...${sig.slice(-8)}`,
        sig,
      });
      setUrl("");
      setTitle("");
      setTagsInput("");
      setRefreshKey((k) => k + 1);
    } catch (e: any) {
      setStatus({ kind: "error", msg: e?.message || "Transaction failed" });
    }
  }

  return (
    <main className="space-y-8">
      <header className="text-center pt-8">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
          SolReadLater
        </h1>
        <p className="text-sm text-gray-400 mt-2">
          Your wallet = your bookmarks. No account, no server, no tracking.
        </p>
        <p className="text-xs text-gray-500 mt-1">
          Network: <span className="text-purple-300">{SOLANA_NETWORK}</span>
        </p>
        <div className="flex justify-center mt-4">
          <WalletMultiButton />
        </div>
      </header>

      {connected && publicKey && (
        <section className="bg-gray-900/50 border border-gray-800 rounded-lg p-6 space-y-4">
          <h2 className="text-lg font-semibold text-gray-200">Save a new bookmark</h2>

          <div className="space-y-2">
            <label className="text-xs text-gray-400 uppercase tracking-wide">URL</label>
            <div className="flex gap-2">
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 bg-gray-950 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 focus:border-purple-500 focus:outline-none"
                onKeyDown={(e) => e.key === "Enter" && handleSave()}
              />
              {autoTitle && (
                <button
                  onClick={handleAutoTitle}
                  disabled={!url}
                  className="px-3 py-2 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 rounded text-xs text-gray-200"
                  title="Fetch page title"
                >
                  Auto-fetch
                </button>
              )}
            </div>
            <label className="text-xs text-gray-500 flex items-center gap-1">
              <input
                type="checkbox"
                checked={autoTitle}
                onChange={(e) => setAutoTitle(e.target.checked)}
                className="rounded"
              />
              Auto-fetch title on save
            </label>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-gray-400 uppercase tracking-wide">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Article title (auto-detected if empty)"
              className="w-full bg-gray-950 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 focus:border-purple-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs text-gray-400 uppercase tracking-wide">Tags</label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="solana, defi, anchor (comma or space separated)"
              className="w-full bg-gray-950 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 focus:border-purple-500 focus:outline-none"
            />
            {tagsInput && (
              <div className="flex flex-wrap gap-1">
                {tagsInput
                  .split(/[,\s]+/)
                  .map((t) => t.replace(/^#/, "").trim())
                  .filter(Boolean)
                  .map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 bg-purple-900/40 border border-purple-700/50 rounded text-xs text-purple-200"
                    >
                      #{t}
                    </span>
                  ))}
              </div>
            )}
          </div>

          <button
            onClick={handleSave}
            disabled={status.kind === "saving" || !url.trim()}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded transition-all"
          >
            {status.kind === "saving" ? status.msg || "Saving..." : "Save to Solana"}
          </button>

          {status.kind === "error" && (
            <div className="text-xs text-red-400 bg-red-950/30 border border-red-900 rounded p-2">
              {status.msg}
            </div>
          )}
          {status.kind === "success" && (
            <div className="text-xs text-green-400 bg-green-950/30 border border-green-900 rounded p-2 space-y-1">
              <div>{status.msg}</div>
              {status.sig && (
                <a
                  href={`https://explorer.solana.com/tx/${status.sig}?cluster=${SOLANA_NETWORK}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-green-300 underline hover:text-green-200 block"
                >
                  View on Solana Explorer →
                </a>
              )}
            </div>
          )}

          <p className="text-xs text-gray-500">
            Each save = 1 memo transaction. Cost: ~$0.0007 on mainnet / free on devnet.
          </p>
        </section>
      )}

      {connected && publicKey && <BookmarkList key={refreshKey} owner={publicKey} />}

      {!connected && (
        <section className="text-center text-gray-400 text-sm py-8">
          Connect your wallet to start saving bookmarks on-chain.
        </section>
      )}

      <footer className="text-center text-xs text-gray-500 pt-8 pb-4 space-y-1">
        <div>
          Open source on{" "}
          <a
            href="https://github.com/draycolix/solreadlater-mvp"
            target="_blank"
            rel="noopener noreferrer"
            className="text-purple-400 hover:text-purple-300"
          >
            GitHub
          </a>
        </div>
        <div>MIT license. Built for the Solana ecosystem.</div>
      </footer>
    </main>
  );
}
