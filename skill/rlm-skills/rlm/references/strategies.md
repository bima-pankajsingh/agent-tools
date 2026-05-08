# RLM Strategy Patterns

Patterns Zhang & Khattab observed emerging in RLM trajectories. Each is
implementable with the primitives this skill provides. The right pattern
depends on the query — pick deliberately.

## 1. Peek

The cheapest first step. The root LM doesn't see the context, only its
size. Peek a small slice (start, end, or middle) to learn the format.

When to use:
- Always, as the first action in any session.
- Especially when the format is unclear (CSV? JSONL? prose? log lines?).

```bash
rlm peek <workdir> -n 2000 --where start
```

What to look for: delimiters, header rows, line structure, any obvious
keys/IDs you can grep on later.

## 2. Grep

Narrow the search space using regex. Cheaper than chunking when there
are obvious lexical cues. Useful even as a precursor to chunking — grep
to find candidate lines, then chunk only those.

When to use:
- Query mentions specific tokens ("user 100", "ERROR", "TODO").
- You spotted a delimiter pattern during peek.
- You need to confirm something exists before deciding strategy.

```bash
rlm grep <workdir> "User: 100" --max 50 -C 1
```

Limits: pure-lexical. If the query is "find geography questions" and the
text says "What is the capital of France" without the word "geography",
grep won't find it. Use chunked sub-queries for that.

## 3. Partition + Map (the workhorse)

Split context into chunks, ask the same sub-query of each chunk,
aggregate. This is what most non-trivial RLM sessions look like.

When to use:
- Query needs semantic processing of every item (label, classify, count
  by type, extract by description).
- "For each X in the context, do Y."
- Counting tasks where each chunk contributes a partial count.

```bash
rlm plan <workdir> \
  --prompt "Classify each row in this chunk as [bug|feature|docs]: {chunk}" \
  --chunk-size 6000 --by tokens
```

Tips:
- Choose chunk size based on per-chunk reasoning depth, not file size.
  Small chunks (2-4k tokens) for dense classification; larger (8-12k)
  for summarization.
- Make the sub-query prompt fully self-contained — each chunk's answer
  shouldn't depend on context the chunk doesn't have.
- Ask for structured output (JSON, list) when you'll aggregate.

## 4. Summarize

Reduce a chunk to a short note. Useful as a stage in a multi-stage
pipeline (summarize → reason over summaries).

When to use:
- "Summarize this whole document" with a doc that doesn't fit.
- Pre-stage when the final question needs cross-chunk reasoning that
  full chunks would crowd out.

Pattern: same as partition+map, but the sub-query prompt is
"Summarize this chunk in N sentences focusing on X."

## 5. Long output via programmatic generation

For long-input → long-output tasks (BibTeX from paper list, diff
application, etc.), each chunk produces a structured output piece, and
aggregation is concatenation rather than synthesis.

When to use:
- "Generate a BibTeX entry for every paper mentioned."
- "Apply this diff history to reconstruct the final file."
- Anything where the output should mirror the input one-to-one.

Pattern:
```bash
rlm plan <workdir> \
  --prompt "Output a BibTeX entry for every paper mentioned in this chunk: {chunk}" \
  --chunk-size 4000 --by tokens

# answer each chunk, then:
rlm aggregate <workdir> --mode concat
# the concatenated output IS the final answer
```

## Combining strategies

Real sessions often combine these:

- **Grep then plan**: grep to narrow to N candidate lines, plan a
  partition+map only over those, skipping irrelevant chunks.
- **Plan then plan**: first pass labels each chunk; second pass takes
  the labels and asks a higher-level question.
- **Peek, decide, branch**: if peek reveals JSON, treat each top-level
  array element as a chunk; if peek reveals prose, chunk by token count.

## Anti-patterns

Things that look like RLM but aren't (and won't help):

- **Calling rlm-plan with chunks the size of the whole context.**
  That's just one big sub-query — you're back to the original problem.
- **Trying to answer many chunks in one Claude turn.** Defeats the
  whole point — your context fills up with chunks. Strict rule: one
  chunk per turn.
- **Skipping aggregation.** Each per-chunk answer is partial. The user
  wanted a single final answer.
- **Using rlm for tasks that fit in one prompt.** Adds latency for
  no benefit.
