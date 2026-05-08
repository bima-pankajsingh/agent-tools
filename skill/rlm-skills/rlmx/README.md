# rlmx — coming next

The `rlmx` skill (external sub-LM via API) is the next phase of this repo.

It will reuse `shared/rlm_core.py` and add:

- `rlmx/scripts/providers/` — adapters for Anthropic, OpenAI-compatible
  endpoints (OpenAI, Z.ai, OpenCode Zen, MiniMax)
- `rlmx/scripts/orchestrator.py` — single-turn driver that makes real
  HTTP calls to a sub-model instead of multi-turn self-recursion

The npx installer (`npx rlm-skills install rlmx`) is already wired
to install this skill once the files land.

For now, use `rlm` (self-recursion) — same primitives, no API keys.
