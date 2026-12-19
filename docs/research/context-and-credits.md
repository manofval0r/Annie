# Long-term memory, free-tier limits, startup credits
Checked 19 Dec 2026. **(U)** = unverified: not confirmed on an official page in this pass.

## 1. Memory practice
| System | Idea to borrow | Why not adopt it | Licence (U, [blog](https://evermind.ai/blogs/best-open-source-agent-memory-frameworks-2026)) |
|---|---|---|---|
| [Mem0](https://github.com/mem0ai/mem0) | extract facts, then add or update | extra model calls | Apache-2.0 |
| [Zep/Graphiti](https://github.com/getzep/graphiti) | facts point to raw episodes; old facts are invalidated, not erased | needs a graph database | Apache-2.0 |
| [Letta/MemGPT](https://github.com/letta-ai/letta) | small core memory, searchable archive | separate server | Apache-2.0 |
| [LangMem](https://github.com/langchain-ai/langmem) | background consolidation | Python/LangGraph | MIT |

Also useful: hybrid keyword + vector search merged by [reciprocal rank fusion](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf) (U), and summaries that keep their source range. All fit D1 + Vectorize with no library.

**The owner's idea (vectors plus key indicators leading back to the exact message)** is sound. Keep it.
- Good at: finding paraphrases, jumping to the original words and their date, re-reading the surrounding turns, rebuilding the index.
- Fails at: exact numbers, codes and names (embeddings blur them); "not" versus "do"; which of two conflicting values is current; vague messages ("yes, that one"); questions needing many messages ("how often did I…"); anything whose key was never extracted. So it needs keyword search, neighbouring turns and dated facts beside it.

## 2. Recommended design
**Written per message**
1. Raw row in `chat_messages`, append-only.
2. FTS5 row, by trigger.
3. `message_keys(user_id, key, message_id)`: names, numbers, dates, found by code, no model call.
4. One vector per non-trivial exchange, in the user's namespace, with the message id. Keep chunks under about 400 tokens.
5. Every 20 messages in a topic: one model call writes a summary (with first and last message id) and dated facts (with source id; newer supersedes older).

**Retrieved:** top 20 each from FTS5 (BM25), Vectorize and keys; merge by RRF (k = 60) with a small recency boost; load the best hits with one turn either side.

**Assembled (~3000 tokens):** system 200, rules 400, current facts 200, topic summaries 500, old excerpts with dates 900, recent turns 900. Unused space goes to excerpts. Put stable text first: Groq does [not count cached tokens](https://console.groq.com/docs/rate-limits).

**Never forget** means never lose, not always find:
- Raw messages are never deleted or edited by the system. A user's own deletion request should be the one exception.
- FTS, keys, vectors, summaries and facts are all derived; a batched reindex job rebuilds them.
- Export D1 regularly.
- `/recall` searches everything; if nothing matches, say so.
- Test: plant facts early in 300 messages (including a number and a changed value) and check they come back.

## 3. Free limits
| Service | Limit | Source |
|---|---|---|
| Groq gpt-oss-20b | 10 RPM, 100 requests/day, 8K tokens/min, 200K tokens/day, per organisation | [Groq](https://console.groq.com/docs/rate-limits) |
| Gemini 3.1 flash-lite | **(U)** no public figure; read it in AI Studio. Per project; daily reset at midnight Pacific | [Google](https://ai.google.dev/gemini-api/docs/rate-limits), [AI Studio](https://aistudio.google.com/rate-limit) |
| Workers AI | 10,000 neurons/day; bge-small costs 1,841 per M tokens (~5.4M tokens/day) | [pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) |
| Vectorize | 5M stored dimensions (~13,000 vectors at 384), 30M queried/month | [pricing](https://developers.cloudflare.com/vectorize/platform/pricing/) |
| D1 | 5M rows read/day, 100K written/day, 5 GB; 500 MB per database (U) | [pricing](https://developers.cloudflare.com/d1/platform/pricing/) |
| Workers | 100K requests/day, 10 ms CPU, 50 subrequests | [limits](https://developers.cloudflare.com/workers/platform/limits/) |

**Groq warning:** older listings say 30 RPM and 1,000/day. One [blog](https://www.activepieces.com/blog/groq-free-tier-daily-request-limits-2026-guide) reports a cut to 100/day on 14 Dec. The official page showed 10/100 today, though labelled "Developer plan" in the extract. Confirm in the console.

**Vectorize is the first ceiling:** 13,000 vectors is shared by everyone and includes saved memories. Skip small talk; FTS5 remains the complete index.

### Proposed plans
At ~4,000 tokens per reply, Groq alone carries about 50 replies a day in total.

| Plan | Replies/day | Replies/week | Tokens/day | Tokens/week |
|---|---|---|---|---|
| base | 10 | 40 | 40K | 160K |
| pro | 20 | 100 | 80K | 400K |
| max | 40 | 200 | 160K | 800K |

One max plus one base user fills Groq's day; more users depend on Gemini. These are ceilings, not reservations: also track a global provider budget and fail over on HTTP 429. Summary calls spend from the same pool. Keep the numbers in config. Dials show the higher of reply % and token %; reset weekly Monday 00:00 UTC.

**Privacy:** Google's [free-tier terms](https://ai.google.dev/gemini-api/terms) (U) allow using content to improve products. Tell users, or keep private chat off it.

## 4. Startup credits
| Programme | Gives | Eligibility and caveats |
|---|---|---|
| [Cloudflare](https://www.cloudflare.com/startups/) | $10K (bootstrapped), $100K, $350K | incorporated, live website, matching business email, under $1M raised for $10K. The page also asks for funding in the last 12 months: ask if bootstrapped counts. Covers D1, Vectorize, Workers; **not Workers AI** |
| [Google Cloud Start](https://cloud.google.com/startup/benefits) | up to $2K, 1 year | working MVP, plans to raise, founded within 24 months. Use for Gemini API (U) |
| [AWS Activate Founders](https://aws.amazon.com/startups/credits) | up to $5K (U, [fin.ai](https://fin.ai/learn/startup-credit-programs)) | bootstrapped; check terms |
| [Microsoft for Startups](https://www.microsoft.com/en-us/startups) | (U) $200 to $5K to start, up to $150K; [roundups](https://www.tinyfish.ai/blog/ai-credits-for-startups) disagree | check |
| [Groq](https://groq.com/groq-for-startups) | $10K, expires in 90 days | hand-selected; third parties say it may be closed (U) |
| [Anthropic](https://www.anthropic.com/startups) | up to $100K (U, [roundup](https://thegrantindex.com/guides/free-ai-credits-for-startups/)) | via partner investors; cohort reported full |
| [OpenAI](https://openai.com/startups) | amount unpublished (U) | partner-investor referral |

**Apply first:** Google (self-serve), then AWS; Cloudflare once the company, domain and website exist.
