# SolReadLater 🔖

Decentralized read-it-later app. Your wallet = your bookmarks. No account, no server, no tracking.

Built on Solana devnet (free). Bookmarks stored as on-chain memo transactions.

## Stack
- Next.js 14 (App Router)
- TypeScript
- Tailwind CSS
- @solana/web3.js + @solana/wallet-adapter-react
- Phantom / Solflare wallet support
- AllOrigins.win for page title extraction

## Architecture

```
┌────────────────┐         ┌──────────────────┐         ┌────────────────┐
│  Browser       │ ──sign──▶│  Phantom Wallet  │ ──send──▶│  Solana RPC    │
│  (Next.js UI)  │         │  (user's wallet) │         │  (devnet)      │
└────────────────┘         └──────────────────┘         └────────────────┘
       │                                                         │
       │                                          ┌──────────────▼──────────────┐
       └──────────────read tx history────────────▶│  Memo Program               │
                                                  │  MemoSq4gqABAXKb96qnH8TysN │
                                                  │  cWxMyWCqXgDLGmfcHr        │
                                                  └─────────────────────────────┘
```

Each bookmark = one memo transaction containing URL + title + tags + timestamp.

Format: `SOLRL|v1|<url>|<title>|<tags,csv>|<timestamp>`

## Run locally

```bash
npm install
npm run dev
# open http://localhost:3000
```

## Deploy to Vercel

```bash
npm i -g vercel
vercel --prod
```

Or just push to GitHub and connect repo on vercel.com — auto-deploys.

## Get devnet SOL (free)

For testing, get free SOL:
- https://faucet.solana.com (paste your wallet address)
- Or in-app via Phantom: Settings → Developer Settings → Testnet mode → Request airdrop

## Roadmap

- [x] Save bookmark as memo tx
- [x] View own bookmarks (read tx history)
- [x] Tag system
- [x] Search/filter
- [ ] Anchor program (PDA-based registry, more efficient than tx scanning)
- [ ] Arweave integration (save article body, not just URL)
- [ ] Chrome extension (share-to-save from any page)
- [ ] Mobile app (Solana Mobile Wallet Adapter)
- [ ] Tag-based collections / folders
- [ ] Export/import bookmarks
- [ ] Premium tier: encrypted bookmarks (Lit Protocol)
- [ ] Public profile sharing (showcase wallet's public bookmarks)

## Why on-chain?

- **Censorship resistant**: No platform can ban your bookmarks
- **Self-sovereign**: Wallet = identity. Switch device = keep bookmarks
- **Composable**: Any dApp can read your bookmark stream (with your permission)
- **Cheap**: Devnet is free. Mainnet tx fee = ~0.000005 SOL (~$0.0007)
- **Public by default**: You can show your reading list to anyone (or use encrypted memo later)

## License

MIT