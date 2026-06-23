# SolReadLater 🔖

Decentralized read-it-later app. Your wallet = your bookmarks. No account, no server, no tracking.

Built on **Solana mainnet** (configurable to devnet). Bookmarks stored as on-chain memo transactions. Optional **Arweave** archive (roadmap M1).

## Features

- 🔐 **Wallet = account** — no signup, no email, no password
- ⛓️ **On-chain bookmarks** — every save is a Solana memo transaction
- 🏷️ **Tag system** — multi-tag with inline filter
- 🔍 **Search + sort** — by title, URL, tag, or saved date
- 📊 **Stats dashboard** — count, tags, total size
- 📤 **Export JSON** — portable format
- 🗑️ **Soft delete** — creates on-chain delete marker (preserves audit trail)
- 🌐 **Auto-title fetch** — server-side extraction bypasses CORS
- 🎨 **Mainnet-ready** — switch to devnet via env var

## Quick start

```bash
npm install
npm run dev
# Open http://localhost:3000
```

## Configuration

Copy `.env.example` to `.env.local` to switch networks:

```bash
# .env.local
NEXT_PUBLIC_SOLANA_NETWORK=mainnet-beta  # or "devnet" for free testing
# NEXT_PUBLIC_RPC_ENDPOINT=https://mainnet.helius-rpc.com/?api-key=YOUR_KEY
```

## How it works

1. **Connect wallet** (Phantom, Solflare, Backpack, etc.)
2. **Paste URL** + optional title + tags
3. **Sign transaction** in wallet popup
4. **Bookmark saved** as Solana memo tx (~0.0007 SOL on mainnet, free on devnet)
5. **View anytime** — bookmarks are scanned from your wallet's tx history

## Architecture

```
User Browser
    ↓
Phantom/Solflare wallet (signs tx)
    ↓
Solana RPC (Helius / public)
    ↓
Memo program (data: "SOLRL|v2|url|title|tags|timestamp[|ar=ref]")
    ↓
Stored on-chain (immutable, queryable)
```

## Cost

| Action | Cost |
|---|---|
| Save bookmark | ~$0.0007 (mainnet) / free (devnet) |
| Delete bookmark | ~$0.0007 (mainnet) / free (devnet) |
| Fetch bookmarks | free (RPC read) |
| Arweave archive (roadmap) | ~$0.01/MB |

## Roadmap

- [x] Memo-based bookmark storage
- [x] Wallet adapter (Phantom, Solflare, Backpack)
- [x] Tag system with inline filter
- [x] Search + sort
- [x] Stats dashboard
- [x] JSON export
- [x] Soft delete
- [x] Mainnet support
- [x] Server-side title fetch (CORS bypass)
- [ ] Arweave Turbo integration (article body archive)
- [ ] Anchor program (PDA registry for efficient queries)
- [ ] Chrome extension (share-to-save)
- [ ] Solana Mobile dApp Store submission
- [ ] Token launch (optional community ownership)

## Development

```bash
npm install          # install deps
npm run dev          # dev server on localhost:3000
npm run build        # production build
npm start            # serve production build
node scripts/test-memo.js  # test devnet memo (needs SOL)
```

## Open source

MIT licensed. Contributions welcome at https://github.com/draycolix/solreadlater-mvp

Built by Riz (draycolix) — https://github.com/draycolix
