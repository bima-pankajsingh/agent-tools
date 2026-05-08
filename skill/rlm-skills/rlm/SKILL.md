---
name: rlm
description: Recursive Language Model strategy for handling long context (>50k tokens) without context rot. Use this skill whenever the user gives Claude a large file, dataset, or document corpus and asks a non-trivial question about it — including "summarize this big log", "find X across all these files", "label every row by Y", "count items matching Z across this corpus", "compare these N documents". Also use on demand when the user explicitly says "use rlm" or mentions long-context handling. The skill loads context as a Python variable, lets Claude peek/grep/chunk it through a REPL, and answers sub-queries across multiple turns instead of stuffing everything into one prompt. Self-contained — no API keys required.
---

# rlm — Recursive Language Models (self-recursion)

A skill for handling long context the way Zhang & Khattab propose in
[Recursive Language Models (2025)](https://alexzhang13.github.io/blog/2025/rlm/):
the root LM never reads the full context directly, only interacts with it
through code. This variant uses **self-recursion** — Claude itself plays
the role of the recursive sub-LM, answering one chunk at a time across
multiple turns. No API keys, no external models.

For the variant that uses real external sub-model API calls (faster,
parallelizable), use `rlmx` instead.

## When this skill applies

Trigger this skill (proactively, even without being asked) when **both**
of these are true:

1. The context is large — roughly >50k tokens, or a file/corpus that
   visibly won't comfortably fit in a single prompt.
2. The query is non-trivial — i.e. it can't be resolved by a single
   `grep` for a literal string. Examples:
   - "Summarize what changed across these 200 commit logs"
   - "Find every row where the user is asking a geography question"
     (semantic, not lexical)
   - "Across this 1M-token document dump, count multi-hop facts"
   - "Generate BibTeX entries for every paper mentioned"

Also trigger on explicit invocation: "use rlm", "treat this as an RLM
task", "context is too large".

**Don't** use this skill when:
- The whole context fits comfortably in one response and a single read
  would answer the question.
- The user asks something purely lexical that one `grep` solves.
- The task is short-output and short-input — just answer normally.

## The mental model

You (Claude) are the **root LM**. The context is a Python variable in a
REPL you control. You don't read it all. You interact with it:

- **Peek** — see a slice to understand structure.
- **Grep** — narrow with regex when there are obvious lexical cues.
- **Chunk + partition + map** — when the query needs a semantic pass over
  many items, slice the context into chunks and answer one chunk at a
  time, then aggregate.
- **Summarize** — collapse a chunk into a short note before moving on.

These are the strategies Zhang's paper describes empirically emerging.
You pick which to use, and you can mix them.

## How the multi-turn dance works

This skill is **multi-turn**. A single user question becomes several
turns of work, with state persisted to disk between turns.

```
turn 1:  user asks question
         → you call rlm-start, get session_id
         → you peek/grep, decide a strategy
         → you call rlm-plan to queue sub-queries
         → you tell the user roughly what's happening
         → you read the first chunk file and answer it
         → call rlm-answer to record it

turn 2+: continue answering pending chunks
         (each chunk is one turn — you read the chunk file in this
          turn's context, formulate an answer, record it)

final turn: when no pending sub-queries remain
         → call rlm-aggregate to see everything
         → synthesize the final answer
         → call rlm-final --answer "..."
         → present to user
```

The key insight: **each chunk only enters your context for the turn
that processes it.** Your context window stays small no matter how
big the original input is.

## Commands (run via bash / code execution)

The orchestrator lives at `scripts/orchestrator.py` inside this skill.
Invoke it via Python — it has no third-party dependencies. For brevity
in this doc, set:

```bash
RLM=python3 ~/.claude/skills/rlm/scripts/orchestrator.py
# or wherever the skill is installed; check with:
#   find ~ /opt /usr -name orchestrator.py -path "*rlm/scripts*" 2>/dev/null
```

Then `$RLM start ...` etc. (Examples below use `rlm` as shorthand.)

### Starting a session

```bash
rlm start <context-path-or-text> "<user query>"
```

Returns JSON with `session_id`, `workdir`, `context_shape`. Save the
`workdir` — every other command needs it.

### Peeking and grepping (cheap orientation)

```bash
rlm peek  <workdir> -n 2000 --where start
rlm grep  <workdir> "regex pattern" -C 1 --max 50
```

Always peek first. Then grep if there are obvious cues in the query.

### Planning a partition+map

When the query is semantic and needs every chunk processed:

```bash
rlm plan <workdir> \
   --prompt "Label each question with one of [geography, art, science, history]: {chunk}" \
   --chunk-size 8000 --by tokens
```

This materializes chunks to `<workdir>/chunks/chunk_NNNN.txt` and queues
a `SubQuery` for each.

### Answering chunks (one per turn)

```bash
rlm pending <workdir> --limit 1     # see what's next
# now read the chunk file:
cat <workdir>/chunks/chunk_0000.txt
# formulate your answer in this turn's context, then:
rlm answer <workdir> chunk_0000 --from-file /tmp/my_answer.txt
# or:  rlm answer <workdir> chunk_0000 --answer "..."
```

**Important:** answer one chunk per turn. Don't try to hold all chunks
in your context at once — that defeats the purpose. The whole point is
that each chunk is processed in isolation.

### Aggregating and finalizing

```bash
rlm aggregate <workdir> --mode concat   # see all answers
# synthesize a final answer in your head, then:
rlm final <workdir> --answer "Final answer: ..."
```

### Status

```bash
rlm status <workdir>
```

Shows pending/answered counts and whether the session is complete.

## Strategies — when to use which

| Query type | Strategy | Example |
|---|---|---|
| "Find rows containing X" (literal) | `grep` only, no chunking | "find lines with TODO" |
| "Find rows about X" (semantic) | `plan` → answer chunks → aggregate | "find questions about geography" |
| "Count things matching X across all rows" | `plan` with prompt asking for counts → aggregate sum | "how many entity-type rows" |
| "Summarize this whole thing" | chunk → summarize each → final synthesis | "summarize this doc dump" |
| "Generate output of length comparable to input" (e.g. BibTeX list) | chunk → produce output per chunk → concat | "BibTeX for all these papers" |
| "Multi-hop: find X, then check Y about it" | grep + plan in sequence | retrieval-style queries |

## Limits and honest caveats

- **It's slow.** Multi-turn means each chunk is a separate Claude
  response. A 100-chunk task is 100+ turns. For most questions where
  context fits comfortably, just answer normally — don't reach for this
  skill.
- **No parallelism.** Each turn is sequential. `rlmx` is faster because
  external sub-LM calls can be parallel.
- **Aggregation is your job.** The orchestrator concatenates answers
  but doesn't synthesize them — you do that in the final turn.
- **Token counting** uses tiktoken if available, else a 4-chars-per-token
  estimate. The estimate is fine for chunking decisions.
- **ContextZip** (token-optimized shell tools) is used for `grep` if
  installed. Falls back to Python regex otherwise. No required setup.

## A worked example

User: "I uploaded this 200k-line server log. How many distinct error
types appear and which ones spike on Tuesdays?"

```bash
# turn 1
rlm start /uploads/server.log "count distinct error types and find Tuesday spikes"
# → session_id abc123, workdir /tmp/rlm_session_abc123

rlm peek /tmp/rlm_session_abc123 -n 500
# → see log format: [TIMESTAMP] LEVEL message

rlm grep /tmp/rlm_session_abc123 "ERROR" --max 5
# → confirm error lines exist, see structure

rlm plan /tmp/rlm_session_abc123 \
   --prompt "From this log chunk, output JSON: {error_type: count_by_weekday}. Chunk: {chunk}" \
   --chunk-size 6000 --by tokens
# → 50 chunks queued

# read first chunk, answer it, record:
cat /tmp/rlm_session_abc123/chunks/chunk_0000.txt | head -100
# (formulate answer in this turn's reasoning)
rlm answer /tmp/rlm_session_abc123 chunk_0000 --answer '{"DBTimeout": {"Mon":3,"Tue":12,...}}'
```

Continue across turns until pending=0, then:

```bash
rlm aggregate /tmp/rlm_session_abc123 --mode json
# (synthesize across all per-chunk JSON in your final turn)
rlm final /tmp/rlm_session_abc123 --answer "13 distinct error types. DBTimeout spikes on Tuesdays (4x baseline). ..."
```

Tell the user the final synthesis. Don't expose the chunk-by-chunk
mechanics unless they ask.

## Reading next

- `references/strategies.md` — deeper strategy patterns from the paper
- `references/rlm_paper_summary.md` — the full Zhang/Khattab summary
