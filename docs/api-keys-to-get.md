# API keys Annie can use without paying

Never paste a key into chat or commit it. Keys go in as Worker secrets (`wrangler secret put NAME`), and I can do that step when you tell me the key is ready. Status as of 17 December 2026. "Unverified" means the research could not confirm it from the provider's own page.

| Key | What it unlocks | Cost to you | Status | Notes |
|-----|-----------------|-------------|--------|-------|
| `TAVILY_API_KEY` | Better web search with source links | Free tier | Done. Key is a Worker secret and tested | Check the commercial and caching terms |
| `EXA_API_KEY` | Backup search | Free monthly credit | Done. Third search tier, key is a Worker secret and tested | None |
| `BRAVE_API_KEY` | Search | Free tier | Done. Second search tier, key is a Worker secret and tested | None |
| `FIREBASE_SERVICE_ACCOUNT` | Push to the phone | Free | Done | |
| Meta WhatsApp keys | WhatsApp messages | Free test number | Blocked by the Meta error you saw | Retry later |
| 17TRACK or AfterShip key | Package tracking | Free tier, terms unverified | Not built | Ask me when you want tracking |
| Duffel key | Flight search | Test mode is free, live use is not | Not built. Unverified | Later |
| TMDB key | Film details | Free tier is non-commercial only | Not eligible | Skip |

Not keys, but paid, so they wait for your decision: Cloudflare Workers Paid ($5 a month), a postal provider for letters, a telephony provider for calls.

Nothing is needed from you for search. 17TRACK and Duffel are not built; the names are in `.env` for later.
