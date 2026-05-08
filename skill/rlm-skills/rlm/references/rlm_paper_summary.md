# Recursive Language Models — Paper Summary

Zhang, A. & Khattab, O. (2025). *Recursive Language Models*.
https://alexzhang13.github.io/blog/2025/rlm/
Full paper: https://arxiv.org/abs/2512.24601v1
Codebase: https://github.com/alexzhang13/rlm

## Core idea

A Recursive Language Model (RLM) is a wrapper around a language model
where the root LM never directly sees the full input context. Instead,
the context is loaded as a variable in a Python REPL, and the root LM
interacts with it programmatically — peeking, grepping, chunking, and
spawning recursive sub-LM calls over slices of the context.

From the user's perspective, an RLM call has the same interface as a
normal LM call: `rlm.completion(messages)`. From the inside, it can do
arbitrarily complex orchestration.

## Why this matters

The motivation is **context rot** — the well-known but poorly-named
phenomenon where LM performance degrades as the context grows, even
when retrieval benchmarks like RULER show 90%+ scores at long context.
The authors argue context rot is real but isn't a retrieval problem,
and isn't fully solved by training longer-context models. Their bet:
**no single LM call should ever need to handle huge context.** The
solution is structural — decompose at inference time, not in training.

## Two key design choices

1. **Treat the prompt as a Python variable** that can be processed
   programmatically in arbitrary REPL flows. The LM decides at runtime
   how to chunk, slice, and search.
2. **Allow the REPL to make calls back to the LM** (or a smaller LM),
   so semantic sub-queries can run on chunks while the root LM stays
   small.

## Key empirical results

**OOLONG benchmark (long-context reasoning):**
- RLM(GPT-5-mini) scored ~65% on the 132k-token split, vs GPT-5 at
  ~30%. More than double, at similar cost.
- Recursion contributes ~10% — without sub-LM calls, RLM(GPT-5) drops
  to ~56% on that split.

**BrowseComp-Plus (multi-hop retrieval over 100k-doc corpus):**
- RLM(GPT-5) maintained 100% accuracy at 1000 documents in context.
- Plain GPT-5 dropped from ~90% (10 docs) to ~20% (1000 docs).
- ReAct + BM25 retrieval also degraded; RLM was the only method that
  scaled cleanly to 10M+ tokens.

## Comparison to related approaches

| Approach | Who decides decomposition | Granularity | Holds at 10M+ |
|---|---|---|---|
| Long-context LM | Nobody (model eats it all) | None | No — context rot |
| RAG / BM25 | Engineer (fixed chunks + retriever) | Pre-fixed | Yes, lossy |
| ReAct + retriever | Model picks queries; retriever fixed | Per call | Mediocre |
| MemGPT | Model manages memory tiers | Tier-based | Limited |
| MemWalker | Tree structure imposed | Tree nodes | Limited |
| Agent scaffolds (ROMA, etc.) | Model decomposes problem | Subtasks | N/A |
| **RLM** | Model decides at runtime via REPL | Fully adaptive | **Yes** |

The axis the paper pushes on: **who decides how to break up context, and
at what granularity.** RAG fixes it at index time. Agent frameworks
decompose the *problem*. RLM lets the model decompose the *context*
however it wants.

## Strategies that emerged in practice

The authors observed these patterns in RLM trajectories without explicit
prompting:

1. **Peeking** — grab the first ~2000 chars to understand format.
2. **Grepping** — regex search to narrow candidate lines.
3. **Partition + map** — chunk context, ask a sub-LM the same thing of
   each chunk, aggregate.
4. **Summarization** — collapse chunks into notes for higher-level
   reasoning.
5. **Long output via programmatic generation** — for tasks where output
   should mirror input (BibTeX lists, diff replay).

## Honest limitations the authors flag

- Implementation is unoptimized — blocking, no prefix caching. Queries
  can take minutes.
- No control over total runtime or total cost per query.
- All experiments use depth=1 recursion (root → workers, not deeper).
- Benchmarks: OOLONG single benchmark; BrowseComp-Plus 20-query
  subset. Early results.
- The "trained RLM" claim (RL on recursion trajectories) is a hypothesis,
  not yet shown.

## What's genuinely novel vs. what isn't

**Novel:**
- Context-centric (not problem-centric) decomposition.
- Treating the prompt as a manipulable Python variable.
- The empirical scaling evidence to 10M+ tokens.

**Not as new as the framing suggests:**
- LMs writing code that calls LMs is CodeAct + recursion.
- The "recursion" is depth-1 in all experiments — functionally a
  map-reduce with an LM orchestrator.
- Summarization + chunking pipelines have done variants for years; RLM
  generalizes them by making the strategy model-chosen.

## How this skill differs from the paper

The paper's reference implementation has the root LM make real recursive
calls to a sub-LM via API. This skill (`rlm`) does **self-recursion**:
Claude itself plays the sub-LM role, one chunk per turn. That's slower
but requires no API keys.

`rlmx` (sibling skill) does it the paper's way — real API calls to
configurable external sub-models (Anthropic, OpenAI, Z.ai, OpenCode Zen,
MiniMax). Same primitives, different orchestrator.
