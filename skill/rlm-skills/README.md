# rlm-skills

Recursive Language Model skills for Claude — handle long context without context rot.

Two skills live here:

- **`rlm`** — self-recursion. Claude itself plays the recursive sub-LM role across multiple turns. No API keys needed. Slower but universal.
- **`rlmx`** — external sub-LM via API. Faster, parallelizable. Supports Anthropic, OpenAI, Z.ai, OpenCode Zen, MiniMax. *(Coming next — `rlm` ships first.)*

Based on Zhang & Khattab, [*Recursive Language Models*](https://alexzhang13.github.io/blog/2025/rlm/) (2025).

## What problem these solve

When you stuff a 200k-token document into one prompt and ask a non-trivial question, model accuracy degrades — the "context rot" failure mode. RLM sidesteps this: the root LM never reads the full context. It loads it as a Python variable in a REPL and decides at runtime how to peek, grep, chunk, and dispatch sub-queries. No single LM call sees too much.

| | Long context (just stuff it in) | RAG / BM25 | RLM |
|---|---|---|---|
| Who decides decomposition | Nobody | Engineer (fixed) | Model (runtime) |
| Holds at 10M+ tokens | No | Lossy | Yes |
| Multi-hop semantic queries | Degrades | Bad | Good |

See `rlm/references/rlm_paper_summary.md` for the full comparison.

## Install

### Via npx (recommended)

```bash
# Interactive
npx rlm-skills install

# Specific skill
npx rlm-skills install rlm
npx rlm-skills install rlmx
npx rlm-skills install all
```

If `~/.claude/skills/` exists (Claude Code), the skill installs there. Otherwise the installer drops a `.skill` file in the current directory you can upload to claude.ai.

### Manual

```bash
git clone https://github.com/YOUR_ORG/rlm-skills.git
cd rlm-skills
node installer/bin/rlm-skills.js install rlm
```

### Producing `.skill` files for upload

```bash
npx rlm-skills package rlm --out ./dist
npx rlm-skills package all --out ./dist
```

### Uninstall

```bash
npx rlm-skills uninstall rlm
```

## Requirements

- **Python 3.9+** for the skill scripts.
- **Node 16+** for the installer (npx ships with Node).
- Optional: [`tiktoken`](https://github.com/openai/tiktoken) for accurate token counts. Falls back to a 4-chars-per-token estimate if not installed.
- Optional: [`contextzip`](https://github.com/somelink/contextzip) for compact `grep` output. Falls back to Python regex.

## Usage

After installing, the skill triggers automatically when you give Claude a large file or corpus and ask a non-trivial question about it. You can also invoke it explicitly: *"use the rlm skill on this"*.

See `rlm/SKILL.md` for the full strategy guide and `rlm/references/strategies.md` for pattern details.

## Repo layout

```
rlm-skills/
├── rlm/                    # the self-recursion skill
│   ├── SKILL.md
│   ├── scripts/
│   │   └── orchestrator.py
│   ├── references/
│   └── evals/
├── rlmx/                   # the external-API skill (in progress)
├── shared/                 # rlm_core.py — primitives both skills use
├── installer/              # node CLI for npx install
└── package.json
```

The installer copies `shared/rlm_core.py` next to `scripts/orchestrator.py` at install time, so each installed skill is self-contained.

## License

MIT — see [LICENSE](./LICENSE).

## Citation

If this skill ends up in published work, please cite the original paper:

```bibtex
@article{zhang2025rlm,
  title  = "Recursive Language Models",
  author = "Zhang, Alex and Khattab, Omar",
  year   = "2025",
  url    = "https://alexzhang13.github.io/blog/2025/rlm/"
}
```
