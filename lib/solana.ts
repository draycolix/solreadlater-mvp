import { Connection, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

// Memo program on Solana (works on devnet + mainnet)
export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

// Network config: use NEXT_PUBLIC_SOLANA_NETWORK env var, default to mainnet-beta
// Set to "devnet" in .env.local for free testing
export const SOLANA_NETWORK = (process.env.NEXT_PUBLIC_SOLANA_NETWORK as "mainnet-beta" | "devnet") || "mainnet-beta";
export const RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_RPC_ENDPOINT ||
  (SOLANA_NETWORK === "mainnet-beta"
    ? "https://api.mainnet-beta.solana.com"
    : "https://api.devnet.solana.com");

export function getConnection(): Connection {
  return new Connection(RPC_ENDPOINT, "confirmed");
}

// Bookmark format in memo: "SOLRL|v2|<url>|<title>|<tags,comma-sep>|<timestamp>|<status>"
// v2 adds status (active/deleted) and optional ar:// ref
// We keep it human-readable and parseable.
export type Bookmark = {
  url: string;
  title: string;
  tags: string[];
  timestamp: number;
  signature: string;
  status: "active" | "deleted";
  arRef?: string; // optional ar:// URI if archived to Arweave
};

export const MEMO_PREFIX = "SOLRL|v2|";
export const DELETED_PREFIX = "SOLRL|v2|DEL|";

export function buildBookmarkMemo(
  url: string,
  title: string,
  tags: string[],
  options?: { arRef?: string },
): string {
  const ts = Date.now();
  const safeTitle = title.slice(0, 120);
  const safeTags = tags
    .map((t) => t.replace(/[|,]/g, "_").trim())
    .filter(Boolean)
    .slice(0, 8)
    .join(",");
  const arPart = options?.arRef ? `|ar=${options.arRef}` : "";
  return `${MEMO_PREFIX}${url}|${safeTitle}|${safeTags}|${ts}${arPart}`;
}

export function buildDeleteMemo(url: string, originalTimestamp: number): string {
  return `${DELETED_PREFIX}${url}|${originalTimestamp}`;
}

export function parseBookmarkMemo(memo: string, signature: string): Bookmark | null {
  if (memo.startsWith(DELETED_PREFIX)) {
    // Delete marker: DELETED_PREFIX|<url>|<original_ts>
    const parts = memo.slice(DELETED_PREFIX.length).split("|");
    if (parts.length < 2) return null;
    const [url, tsStr] = parts;
    const originalTs = parseInt(tsStr, 10);
    if (!url || isNaN(originalTs)) return null;
    return {
      url,
      title: "(deleted)",
      tags: [],
      timestamp: originalTs,
      signature,
      status: "deleted",
    };
  }

  if (!memo.startsWith(MEMO_PREFIX)) return null;
  const body = memo.slice(MEMO_PREFIX.length);

  // Check for optional ar= ref at the end
  let arRef: string | undefined;
  const arMatch = body.match(/\|ar=(ar:\/\/[^\s|]+)$/);
  let stripped = body;
  if (arMatch) {
    arRef = arMatch[1];
    stripped = body.slice(0, arMatch.index);
  }

  const parts = stripped.split("|");
  if (parts.length < 4) return null;
  const [url, title, tagsStr, tsStr] = parts;
  const timestamp = parseInt(tsStr, 10);
  if (!url || isNaN(timestamp)) return null;
  return {
    url,
    title: title || url,
    tags: tagsStr ? tagsStr.split(",").filter(Boolean) : [],
    timestamp,
    signature,
    status: "active",
    arRef,
  };
}

// Apply delete markers to a list of bookmarks (newest delete wins)
export function applyDeleteMarkers(bookmarks: Bookmark[]): Bookmark[] {
  const byUrl = new Map<string, Bookmark>();
  for (const bm of bookmarks) {
    const existing = byUrl.get(bm.url);
    if (bm.status === "deleted") {
      byUrl.set(bm.url, bm);
    } else if (!existing || existing.status === "deleted" || bm.timestamp > existing.timestamp) {
      byUrl.set(bm.url, bm);
    }
  }
  return Array.from(byUrl.values()).filter((bm) => bm.status === "active");
}

// Send a memo transaction signed by user's wallet
export async function sendBookmarkMemo(
  signTransaction: (tx: Transaction) => Promise<Transaction>,
  publicKey: PublicKey,
  memoText: string,
): Promise<string> {
  const connection = getConnection();
  const tx = new Transaction();
  tx.add(
    new TransactionInstruction({
      keys: [{ pubkey: publicKey, isSigner: true, isWritable: true }],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(memoText, "utf8"),
    }),
  );
  tx.feePayer = publicKey;
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  tx.recentBlockhash = blockhash;

  const signed = await signTransaction(tx);
  const sig = await connection.sendRawTransaction(signed.serialize(), {
    skipPreflight: false,
    preflightCommitment: "confirmed",
  });
  // Wait for confirmation
  await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  return sig;
}

// Fetch user's bookmark history from on-chain transactions
export async function fetchUserBookmarks(owner: PublicKey, limit = 100): Promise<Bookmark[]> {
  const connection = getConnection();
  const signatures = await connection.getSignaturesForAddress(owner, { limit });
  const rawBookmarks: Bookmark[] = [];

  // Fetch in batches to avoid rate limits
  const batchSize = 10;
  for (let i = 0; i < signatures.length; i += batchSize) {
    const batch = signatures.slice(i, i + batchSize);
    const txs = await Promise.all(
      batch.map((s) => connection.getParsedTransaction(s.signature, { maxSupportedTransactionVersion: 0 })),
    );
    for (let j = 0; j < batch.length; j++) {
      const tx = txs[j];
      const sig = batch[j].signature;
      if (!tx || tx.meta?.err) continue;
      const memoStr = extractMemoFromTx(tx);
      if (memoStr) {
        const bm = parseBookmarkMemo(memoStr, sig);
        if (bm) rawBookmarks.push(bm);
      }
    }
  }

  // Apply delete markers
  return applyDeleteMarkers(rawBookmarks);
}

function extractMemoFromTx(tx: any): string | null {
  // Top-level instructions
  if (tx.transaction?.message?.instructions) {
    for (const ix of tx.transaction.message.instructions) {
      if (ix.programId?.toString?.() === MEMO_PROGRAM_ID.toString() || ix.program === "memo") {
        const data = ix.data || ix.parsed;
        if (typeof data === "string") return data;
        if (Buffer.isBuffer(data)) return data.toString("utf8");
      }
    }
  }
  // Inner instructions (some wallets wrap memos in inner ixs)
  if (tx.meta?.innerInstructions) {
    for (const inner of tx.meta.innerInstructions) {
      for (const ix of inner.instructions) {
        if (ix.programId?.toString?.() === MEMO_PROGRAM_ID.toString() || ix.program === "memo") {
          const data = ix.data || ix.parsed;
          if (typeof data === "string") return data;
          if (Buffer.isBuffer(data)) return data.toString("utf8");
        }
      }
    }
  }
  return null;
}

// Try to auto-detect page title from URL via our own API (avoids CORS)
export async function fetchPageTitle(url: string): Promise<string> {
  try {
    const res = await fetch(`/api/fetch-article?url=${encodeURIComponent(url)}&mode=title`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return url;
    const data = await res.json();
    return data.title || url;
  } catch {
    return url;
  }
}
