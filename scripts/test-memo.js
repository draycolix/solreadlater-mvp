/**
 * Integration test: actually send a memo on devnet
 * Run: node scripts/test-memo.js
 *
 * This generates a fresh keypair, requests airdrop, sends a memo, verifies it.
 * All free, uses devnet.
 */
const {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
  clusterApiUrl,
} = require("@solana/web3.js");
const fs = require("fs");
const path = require("path");

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const ENDPOINT = clusterApiUrl("devnet");

async function main() {
  console.log("🔗 Connecting to", ENDPOINT);
  const connection = new Connection(ENDPOINT, "confirmed");

  // 1. Generate test keypair (or load existing)
  const keyfile = path.join(__dirname, "..", ".test-keypair.json");
  let keypair;
  if (fs.existsSync(keyfile)) {
    const secret = JSON.parse(fs.readFileSync(keyfile, "utf8"));
    keypair = Keypair.fromSecretKey(Uint8Array.from(secret));
    console.log("📂 Loaded existing keypair:", keypair.publicKey.toString());
  } else {
    keypair = Keypair.generate();
    fs.writeFileSync(keyfile, JSON.stringify(Array.from(keypair.secretKey)));
    console.log("🔑 Generated new keypair:", keypair.publicKey.toString());
  }

  // 2. Check balance + airdrop if needed
  let balance = await connection.getBalance(keypair.publicKey);
  console.log(`💰 Balance: ${balance / 1e9} SOL`);
  if (balance < 0.01 * 1e9) {
    console.log("🚰 Requesting airdrop (2 SOL)...");
    const sig = await connection.requestAirdrop(keypair.publicKey, 2 * 1e9);
    await connection.confirmTransaction(sig, "confirmed");
    balance = await connection.getBalance(keypair.publicKey);
    console.log(`💰 New balance: ${balance / 1e9} SOL`);
  }

  // 3. Build + send memo transaction
  const memoText = `SOLRL|v1|https://example.com/test-article|Test Article Title|test,solana,devnet|${Date.now()}`;
  console.log("📝 Sending memo:", memoText);

  const tx = new Transaction();
  tx.add(
    new TransactionInstruction({
      keys: [{ pubkey: keypair.publicKey, isSigner: true, isWritable: true }],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(memoText, "utf8"),
    }),
  );

  const { blockhash } = await connection.getLatestBlockhash();
  tx.recentBlockhash = blockhash;
  tx.feePayer = keypair.publicKey;

  const sig = await connection.sendTransaction(tx, [keypair], { skipPreflight: false });
  console.log("✍️ TX sent:", sig);
  await connection.confirmTransaction(sig, "confirmed");
  console.log("✅ Confirmed!");

  // 4. Fetch + verify
  const txInfo = await connection.getParsedTransaction(sig, { maxSupportedTransactionVersion: 0 });
  if (!txInfo) throw new Error("Tx not found");

  let foundMemo = null;
  for (const ix of txInfo.transaction.message.instructions) {
    if (ix.program === "memo" || ix.programId?.toString?.() === MEMO_PROGRAM_ID.toString()) {
      foundMemo = ix.parsed || ix.data;
      break;
    }
  }

  if (!foundMemo) {
    console.log("⚠️ Memo not in top-level instructions, checking inner...");
    for (const inner of txInfo.meta?.innerInstructions || []) {
      for (const ix of inner.instructions) {
        if (ix.program === "memo" || ix.programId?.toString?.() === MEMO_PROGRAM_ID.toString()) {
          foundMemo = ix.parsed || ix.data;
          break;
        }
      }
    }
  }

  console.log("🔍 Found memo:", foundMemo);

  if (foundMemo === memoText) {
    console.log("✅ ROUNDTRIP PASS — memo sent, stored, retrieved, matches!");
  } else if (typeof foundMemo === "string" && foundMemo === memoText) {
    console.log("✅ ROUNDTRIP PASS (string match)");
  } else {
    console.log("❌ ROUNDTRIP FAIL");
    console.log("Expected:", memoText);
    console.log("Got:", foundMemo);
    process.exit(1);
  }

  console.log(`\n🔗 Explorer: https://explorer.solana.com/tx/${sig}?cluster=devnet`);
  console.log(`📂 Wallet: ${keypair.publicKey.toString()}`);
  console.log("\nYou can now paste this wallet address into the SolReadLater app to see the test bookmark.");
}

main().catch((e) => {
  console.error("❌ Error:", e);
  process.exit(1);
});