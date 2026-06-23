"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { buildBookmarkMemo, fetchPageTitle, sendBookmarkMemo } from "@/lib/solana";

export default function Home() {
  return (
    <main className="max-w-2xl mx-auto px-4 py-10">
      <Header />
      <SaveForm />
      <Footer />
    </main>
  );
}

function Header() {
  return (
    <header className="mb-8">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-solana-purple to-solana-green" />
          <div>
            <h1 className="text-2xl font-bold">
              Sol<span className="text-solana-purple">Read</span>Later
            </h1>
            <p className="text-xs text-gray-500">Save bookmarks on Solana · v0.1 MVP</p>
          </div>
        </div>
        <WalletMultiButton className="!bg-solana-card !border !border-solana-border !rounded-lg !text-sm" />
      </div>
    </header>
  );
}

function SaveForm() {
  const { publicKey, signTransaction } = useWallet();
  const [url, setUrl] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [lastSig, setLastSig] = useState<string | null>(null);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!publicKey || !signTransaction) {
      setStatus("⚠️ Connect wallet dulu");
      return;
    }
    if (!url.trim()) {
      setStatus("⚠️ URL kosong");
      return;
    }
    try {
      new URL(url); // validate
    } catch {
      setStatus("⚠️ URL tidak valid");
      return;
    }

    setSaving(true);
    setStatus("🔍 Fetching page title...");
    const title = await fetchPageTitle(url);

    setStatus("📝 Building transaction...");
    const tagArr = tags
      .split(/[,\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    const memo = buildBookmarkMemo(url, title, tagArr);

    setStatus("✍️ Please sign in your wallet...");
    try {
      const sig = await sendBookmarkMemo(signTransaction, publicKey, memo);
      setLastSig(sig);
      setStatus(`✅ Saved! Tx: ${sig.slice(0, 16)}...`);
      setUrl("");
      setTags("");
    } catch (err: any) {
      setStatus(`❌ Error: ${err.message?.slice(0, 100) || String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <form onSubmit={onSave} className="glass rounded-2xl p-6 mb-6">
        <label className="block text-sm font-medium text-gray-400 mb-2">Article URL</label>
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/article-i-want-to-read"
          className="w-full px-4 py-3 bg-solana-dark border border-solana-border rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-solana-purple"
          disabled={saving}
        />

        <label className="block text-sm font-medium text-gray-400 mb-2 mt-4">
          Tags <span className="text-gray-600">(comma or space separated)</span>
        </label>
        <input
          type="text"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="crypto, defi, solana"
          className="w-full px-4 py-3 bg-solana-dark border border-solana-border rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-solana-purple"
          disabled={saving}
        />

        <button
          type="submit"
          disabled={!publicKey || saving}
          className="btn-primary w-full py-3 rounded-lg mt-5"
        >
          {saving ? "Saving..." : publicKey ? "🔖 Save to Solana" : "Connect wallet to save"}
        </button>

        {status && (
          <div className="mt-4 text-sm text-gray-300 break-all">
            {status}
            {lastSig && (
              <div className="mt-2">
                <a
                  href={`https://explorer.solana.com/tx/${lastSig}?cluster=devnet`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-solana-purple underline text-xs"
                >
                  View on Solana Explorer ↗
                </a>
              </div>
            )}
          </div>
        )}
      </form>

      <BookmarksSection />
    </>
  );
}

function BookmarksSection() {
  const { publicKey } = useWallet();

  if (!publicKey) {
    return (
      <div className="glass rounded-2xl p-6 text-center text-gray-500">
        Connect your wallet to view saved bookmarks
      </div>
    );
  }

  return <BookmarkList ownerAddress={publicKey.toString()} />;
}

// Lazy import to avoid SSR
import dynamic from "next/dynamic";
const BookmarkList = dynamic(() => import("@/components/BookmarkList"), { ssr: false });

function Footer() {
  return (
    <footer className="mt-12 text-center text-xs text-gray-600 space-y-1">
      <p>Your wallet = your bookmarks. No accounts. No servers. No tracking.</p>
      <p>
        Bookmarks stored as Solana memo transactions on <span className="text-solana-purple">devnet</span>
      </p>
    </footer>
  );
}