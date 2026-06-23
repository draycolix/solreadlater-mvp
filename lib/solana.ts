import { Connection, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

// Memo program on Solana (works on devnet + mainnet)
export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

// Devnet RPC (free, no API key needed). Switch to mainnet-beta for production.
export const SOLANA_NETWORK = "devnet";
export const RPC_ENDPOINT = "https://api.devnet.solana.com";

export function getConnection(): Connection {
  return new Connection(RPC_ENDPOINT, "confirmed");
}

// Bookmark format in memo: "SOLRL|v1|<url>|<title>|<tags,comma-sep>|<timestamp>"
// We keep it human-readable and parseable.
export type Bookmark = {
  url: string;
  title: string;
  tags: string[];
  timestamp: number;
  signature: string;
};

export const MEMO_PREFIX = "SOLRL|v1|";

export function buildBookmarkMemo(url: string, title: string, tags: string[]): string {
  const ts = Date.now();
  const safeTitle = title.slice(0, 120);
  const safeTags = tags
    .map((t) => t.replace(/[|,]/g, "_").trim())
    .filter(Boolean)
    .slice(0, 8)
    .join(",");
  return `${MEMO_PREFIX}${url}|${safeTitle}|${safeTags}|${ts}`;
}

export function parseBookmarkMemo(memo: string, signature: string): Bookmark | null {
  if (!memo.startsWith(MEMO_PREFIX)) return null;
  const parts = memo.slice(MEMO_PREFIX.length).split("|");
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
  };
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
export async function fetchUserBookmarks(owner: PublicKey, limit = 50): Promise<Bookmark[]> {
  const connection = getConnection();
  const signatures = await connection.getSignaturesForAddress(owner, { limit });
  const bookmarks: Bookmark[] = [];

  // Fetch in batches
  const txs = await Promise.all(
    signatures.map((s) => connection.getParsedTransaction(s.signature, { maxSupportedTransactionVersion: 0 })),
  );

  for (let i = 0; i < signatures.length; i++) {
    const tx = txs[i];
    const sig = signatures[i].signature;
    if (!tx || tx.meta?.err) continue;

    // Look for memo instruction in inner/outer instructions
    const memoStr = extractMemoFromTx(tx);
    if (memoStr) {
      const bm = parseBookmarkMemo(memoStr, sig);
      if (bm) bookmarks.push(bm);
    }
  }
  return bookmarks;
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

// Try to auto-detect page title from URL (best-effort, may fail due to CORS)
export async function fetchPageTitle(url: string): Promise<string> {
  try {
    const res = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return url;
    const html = await res.text();
    const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (m && m[1]) return decodeHtmlEntities(m[1].trim());
  } catch {
    // ignore
  }
  return url;
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}