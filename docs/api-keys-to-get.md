# API keys Annie can use without paying

Never paste a key into chat or commit it. Keys go in as Worker secrets (`wrangler secret put NAME`), and I can do that step when you tell me the key is ready. Status as of 17 December 2026. "Unverified" means the research could not confirm it from the provider's own page.

| Key | What it unlocks | Cost to you | Status | Notes |
|-----|-----------------|-------------|--------|-------|
| `TAVILY_API_KEY` | Better web search with source links | Free: about 1,000 credits a month, no card (per Tavily's docs page) | Code is in. Waiting for the key | Check the commercial and caching terms when you sign up |
| Exa key | Backup search | Free monthly credit, card may be needed | Not built. Unverified | Skip for now |
| Brave Search key | Search | The free tier appears to be gone and a card is needed | Not eligible | Skip |
| `FIREBASE_SERVICE_ACCOUNT` | Push to the phone | Free | Done | |
| Meta WhatsApp keys | WhatsApp messages | Free test number | Blocked by the Meta error you saw | Retry later |
| 17TRACK or AfterShip key | Package tracking | Free tier, terms unverified | Not built | Ask me when you want tracking |
| Duffel key | Flight search | Test mode is free, live use is not | Not built. Unverified | Later |
| TMDB key | Film details | Free tier is non-commercial only | Not eligible | Skip |

Not keys, but paid, so they wait for your decision: Cloudflare Workers Paid ($5 a month), a postal provider for letters, a telephony provider for calls.

What I need from you now: the Tavily key (sign up at tavily.com, no card). When you have it, tell me and I'll add it as a Worker secret.
