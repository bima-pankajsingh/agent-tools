# skills

A collection of custom skills for Claude (and other agentic harnesses where the format applies). Each subdirectory is a self-contained skill or skill-bundle that can be installed independently.

> Maintained by **\<YOUR NAME / ORG\>**. Contributions from the team welcome — see [Contributing](#contributing).

## What's in here

| Skill | What it does | Status | Harnesses |
|---|---|---|---|
| [`rlm-skills`](./rlm-skills) | Recursive Language Models — handle long context (>50k tokens) without context rot. Two variants: `rlm` (self-recursion, no API keys) and `rlmx` (external sub-LM via API). | `rlm` ✅ shipped · `rlmx` 🚧 in progress | Claude Code, claude.ai (via `.skill` upload) |
| _\<add next skill here\>_ | _\<one-line description\>_ | _\<status\>_ | _\<harnesses\>_ |

Each row links to the skill's own README/SKILL.md for full details.

## Why this exists

Skills are the cleanest way to teach Claude (and similar agents) a repeatable workflow without re-prompting from scratch every session. This repo is where I (we) keep the ones that have proven useful enough to formalize.

A few principles I (we) try to hold to across skills here:

- **Each skill stands alone.** No cross-skill dependencies. Clone any one folder and it works.
- **Honest about scope.** SKILL.md says when *not* to trigger, not just when to trigger. Skills that overtrigger are worse than no skill at all.
- **Verified, not aspirational.** Each skill ships with at least one working test case I've actually run.
- **Minimum viable formatting.** Plain Python and shell where possible; no heavy frameworks unless the skill genuinely needs them.

## Repo layout

```
skills/
├── README.md                     # this file — index of everything
├── LICENSE                       # MIT (see individual skills for exceptions)
├── rlm-skills/                   # self-contained skill repo
│   ├── README.md
│   ├── package.json              # for `npx <skill> install`
│   ├── rlm/SKILL.md
│   └── ...
└── <next-skill>/
```

Each child directory is its own publishable unit. Some have npm packages, some don't — see the skill's own README for install instructions.

## Installing skills

Most skills here support one or both of these install paths:

### Via npx (where supported)

```bash
npx rlm-skills install rlm        # example
```

Check the individual skill's README — not every skill ships an npm installer.

### Manual install

```bash
git clone https://github.com/<USER>/skills.git
cd skills/<skill-name>
# follow that skill's README for the rest
```

### As a `.skill` file for claude.ai

Some skills ship a packaging step that produces a `.skill` zip you can upload through the claude.ai web UI:

```bash
cd <skill-name>
# whatever the skill documents — usually one of:
npx <skill-name> package
python -m scripts.package_skill .
```

## Adding a new skill

When I (we) add a skill to this repo:

1. **Create a top-level folder** — kebab-case, descriptive (`rlm-skills`, not `helpers`).
2. **Write a real SKILL.md** before writing scripts. The description matters more than the code; it's what determines whether Claude actually uses the skill.
3. **Include at least one eval** — concrete prompt + expected behavior. Without this, drift is inevitable.
4. **Document the no-trigger cases** — what the skill is *not* for, with examples.
5. **Add a row to the table at the top** of this README.
6. **Self-contain it.** No reaching into sibling skills' folders. If two skills share code, factor it into a `shared/` subfolder *inside one of them* and copy at install time, the way `rlm-skills` does.

A skill is "shipped" when:
- SKILL.md describes triggers honestly
- At least one eval passes when run by hand
- Install path is documented and tested
- No `TODO`s in the public surface

## Tested harnesses

Most skills here are developed and verified against:

- **Claude Code** — primary target. Skills install to `~/.claude/skills/`.
- **claude.ai (web/mobile/desktop)** — via `.skill` file upload.
- **Claude Cowork** — generally works without changes; may need adjustments for skills that assume long-running shell access.

If a skill works (or specifically doesn't work) somewhere else — Cursor, OpenCode, Cline, Continue, Aider, etc. — the skill's own README should say so.

## Contributing

If you're on the team:

- One PR per skill addition or material change.
- Update this README's table in the same PR.
- Run the skill's eval(s) before requesting review and paste the output in the PR description.
- Keep SKILL.md prose tight. Reviewers should be able to read the whole thing in under five minutes.

If you're external: open an issue first to discuss before sending a PR.

## License

MIT for the repo as a whole — see [LICENSE](./LICENSE). Individual skills may carry their own license file if they need to differ; check the skill's folder.

## Citation

If a specific skill in this repo ends up in published or commercial work, cite the underlying paper or source the skill is based on (each skill's `references/` folder lists what it builds on). The skills themselves don't need to be cited.
