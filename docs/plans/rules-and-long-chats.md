# Plan: standing rules, and remembering in long chats

## What exists today
- The model sees the last 12 messages, nothing older.
- `memories`: notes saved by the person, searched by keywords (`memories_fts`) and by meaning (Vectorize).
- `chat_messages` already carries a topic (`group_id`, `group_name`) and marks small talk.

So older chat is stored but never searched, and there is no place for a lasting instruction.

## Rules ("keep this in mind from now on")
- A rule is a memory with category `rule`. No new table.
- Added by `/rule ...`, or by saying "always ...", "never ...", "from now on ..." (Annie reads it back and asks to save).
- Every model call gets the active rules first. Cap: 20 rules, 600 tokens; past that, say so rather than drop one.
- A screen lists them with delete. Rules never override safety checks or approvals.

## Long chats: a fixed budget, filled by relevance
Free models have small windows and tight per-minute limits, so the context is assembled to a budget
(about 3,000 tokens), in this order:

1. Rules (600).
2. A running summary of each topic the message touches (600). Written by the model only when a topic
   has gained 20 messages since its last summary, so it costs one call now and then, not one per message.
3. Older messages that match this one (800): keyword search over `chat_messages` (new FTS table) plus
   meaning search (the Vectorize index already in use), merged by rank, newest preferred.
4. The last messages, newest first, until the budget is full (1,000). Small talk is skipped.

"What did I say about ...?" (`/recall`) searches everything and quotes what it found with its date.
If nothing matches, Annie says she cannot find it. She does not guess.

## Order of work (MoSCoW)
| Item | Priority | Size |
|---|---|---|
| Fill the context by token budget, skipping small talk | Must | small |
| Keyword search over old messages | Must | small |
| Rules: store, inject, `/rule`, list and delete | Must | medium |
| Topic summaries | Should | medium |
| Meaning search over messages | Could | small |
| Rules suggested from ordinary sentences | Could | small |
| Sharing rules between friends' agents | Won't, for now | |

## How we will know it works
A test with 300 stored messages: a fact from message 5 is found when asked for, the assembled context
stays under budget, and a rule given once is still in the context a week of messages later.
