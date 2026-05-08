"""
rlm_core.py — primitives for Recursive Language Model strategies.

Pure-Python utilities the orchestrator and the LM use to interact with
context. No LM calls happen here. Sub-LM call orchestration lives in
each skill's orchestrator (rlm = self-recursion, rlmx = external API).

Inspired by Zhang & Khattab, "Recursive Language Models" (2025):
https://alexzhang13.github.io/blog/2025/rlm/

Design notes:
- Context is *the prompt's data payload*, treated as a Python variable
  in a REPL the LM drives. The LM never directly sees it all.
- Primitives are intentionally small and composable. The LM picks the
  strategy (peek / grep / chunk / partition+map / summarize) at runtime.
- Token-aware chunking via tiktoken when available; falls back to a
  rough char-based estimate (~4 chars/token) otherwise.
- ContextZip is detected at import time and used as a quieter `grep`
  when present. Falls back to vanilla `grep` / Python regex.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable

# ---------------------------------------------------------------------------
# Tokenizer (tiktoken if available, else char-based estimate)
# ---------------------------------------------------------------------------

_ENC = None
TOKENIZER = "char-estimate"
try:
    import tiktoken  # type: ignore
    try:
        _ENC = tiktoken.get_encoding("cl100k_base")
        TOKENIZER = "tiktoken/cl100k_base"
    except Exception:
        # Download/load failure (offline, blocked egress, corrupt cache).
        # Fall through to char-estimate.
        _ENC = None
except ImportError:
    pass


def count_tokens(text: str) -> int:
    if _ENC is not None:
        return len(_ENC.encode(text, disallowed_special=()))
    # ~4 chars/token is a reasonable default for English-ish text.
    return max(1, len(text) // 4)


def truncate_to_tokens(text: str, max_tokens: int) -> str:
    if _ENC is not None:
        ids = _ENC.encode(text, disallowed_special=())
        if len(ids) <= max_tokens:
            return text
        return _ENC.decode(ids[:max_tokens])
    return text[: max_tokens * 4]


# ---------------------------------------------------------------------------
# ContextZip detection
# ---------------------------------------------------------------------------

CONTEXTZIP = shutil.which("contextzip")
HAS_CONTEXTZIP = CONTEXTZIP is not None


# ---------------------------------------------------------------------------
# Context container
# ---------------------------------------------------------------------------

@dataclass
class Context:
    """A blob of text the root LM operates on without ever reading whole."""
    text: str
    source: str = "<inline>"
    _token_count: int | None = field(default=None, repr=False)

    def __len__(self) -> int:
        return len(self.text)

    @property
    def token_count(self) -> int:
        if self._token_count is None:
            self._token_count = count_tokens(self.text)
        return self._token_count

    def shape(self) -> dict:
        """Cheap structural summary the LM can ask for first."""
        lines = self.text.count("\n") + 1
        return {
            "source": self.source,
            "chars": len(self.text),
            "lines": lines,
            "tokens_approx": self.token_count,
            "tokenizer": TOKENIZER,
        }


def load_context(source: str | Path) -> Context:
    """Load context from a file path, glob, or raw string.

    Strings starting with '/' or './' or containing no newlines and ending
    in a known file extension are treated as paths. Otherwise raw text.
    """
    if isinstance(source, Path) or (
        isinstance(source, str)
        and "\n" not in source
        and len(source) < 1024
        and Path(source).expanduser().exists()
    ):
        p = Path(source).expanduser().resolve()
        return Context(text=p.read_text(encoding="utf-8", errors="replace"),
                       source=str(p))
    return Context(text=str(source), source="<inline>")


# ---------------------------------------------------------------------------
# Peek / grep / chunk / partition primitives
# ---------------------------------------------------------------------------

def peek(ctx: Context, n_chars: int = 2000, where: str = "start") -> str:
    """Look at the first / last / middle slice of the context.

    `where` is one of: 'start', 'end', 'middle'. Cheap orientation step
    before the LM commits to a strategy.
    """
    t = ctx.text
    if where == "start":
        return t[:n_chars]
    if where == "end":
        return t[-n_chars:]
    if where == "middle":
        mid = len(t) // 2
        half = n_chars // 2
        return t[mid - half: mid + half]
    raise ValueError(f"where must be start|end|middle, got {where!r}")


def grep(
    ctx: Context,
    pattern: str,
    *,
    flags: int = re.IGNORECASE,
    max_matches: int = 200,
    context_lines: int = 0,
) -> list[str]:
    """Return matching lines (with optional surrounding lines).

    Uses `contextzip grep` if available — gives a more compact result.
    Otherwise pure Python regex over lines.
    """
    if HAS_CONTEXTZIP and ctx.source != "<inline>":
        try:
            cmd = [CONTEXTZIP, "grep", "-n"]
            if flags & re.IGNORECASE:
                cmd.append("-i")
            if context_lines:
                cmd += ["-C", str(context_lines)]
            cmd += ["-E", pattern, ctx.source]
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
            if r.returncode in (0, 1):
                lines = r.stdout.splitlines()[:max_matches]
                if lines:
                    return lines
        except (FileNotFoundError, subprocess.TimeoutExpired):
            pass  # fall through to pure-Python

    # Pure-Python path
    rx = re.compile(pattern, flags)
    lines = ctx.text.splitlines()
    out: list[str] = []
    for i, line in enumerate(lines):
        if rx.search(line):
            if context_lines:
                lo = max(0, i - context_lines)
                hi = min(len(lines), i + context_lines + 1)
                for j in range(lo, hi):
                    marker = ":" if j == i else "-"
                    out.append(f"{j+1}{marker}{lines[j]}")
                out.append("--")
            else:
                out.append(f"{i+1}:{line}")
            if len(out) >= max_matches:
                break
    return out


def chunk(
    ctx: Context,
    *,
    size: int = 8000,
    by: str = "tokens",
    overlap: int = 0,
    boundary: str = "line",
) -> list[str]:
    """Split context into chunks for partition+map.

    Args:
        size: target chunk size (tokens or chars depending on `by`)
        by: 'tokens' | 'chars'
        overlap: overlap between chunks (same units as `size`)
        boundary: 'line' | 'none' — try to break on line boundaries
    """
    if by not in ("tokens", "chars"):
        raise ValueError("by must be 'tokens' or 'chars'")
    if overlap >= size:
        raise ValueError("overlap must be < size")

    if by == "chars":
        return _chunk_chars(ctx.text, size, overlap, boundary)
    return _chunk_tokens(ctx.text, size, overlap, boundary)


def _chunk_chars(text: str, size: int, overlap: int, boundary: str) -> list[str]:
    chunks: list[str] = []
    i = 0
    n = len(text)
    while i < n:
        end = min(i + size, n)
        if boundary == "line" and end < n:
            nl = text.rfind("\n", i, end)
            if nl > i + size // 2:
                end = nl + 1
        chunks.append(text[i:end])
        if end >= n:
            break
        i = end - overlap if overlap else end
    return chunks


def _chunk_tokens(text: str, size: int, overlap: int, boundary: str) -> list[str]:
    if TOKENIZER == "char-estimate":
        return _chunk_chars(text, size * 4, overlap * 4, boundary)
    ids = _ENC.encode(text, disallowed_special=())
    chunks: list[str] = []
    i = 0
    while i < len(ids):
        end = min(i + size, len(ids))
        piece = _ENC.decode(ids[i:end])
        if boundary == "line" and end < len(ids):
            nl = piece.rfind("\n")
            if nl > len(piece) // 2:
                piece = piece[: nl + 1]
        chunks.append(piece)
        if end >= len(ids):
            break
        i = end - overlap if overlap else end
    return chunks


# ---------------------------------------------------------------------------
# Session state (multi-turn coordination for `rlm` self-recursion)
# ---------------------------------------------------------------------------

@dataclass
class SubQuery:
    id: str
    prompt: str            # what to ask about this chunk
    chunk_path: str        # file holding the chunk
    answer: str | None = None
    status: str = "pending"  # pending | answered | failed


@dataclass
class Session:
    """Multi-turn state. Persisted to /tmp/rlm_session_<id>/state.json."""
    id: str
    workdir: str
    query: str
    context_source: str
    context_tokens: int
    strategy: str = "exploring"   # exploring | peeking | grepping | mapping | aggregating | done
    notes: list[str] = field(default_factory=list)
    sub_queries: list[SubQuery] = field(default_factory=list)
    final_answer: str | None = None

    def save(self) -> None:
        path = Path(self.workdir) / "state.json"
        data = {
            "id": self.id,
            "workdir": self.workdir,
            "query": self.query,
            "context_source": self.context_source,
            "context_tokens": self.context_tokens,
            "strategy": self.strategy,
            "notes": self.notes,
            "sub_queries": [sq.__dict__ for sq in self.sub_queries],
            "final_answer": self.final_answer,
        }
        path.write_text(json.dumps(data, indent=2))

    @classmethod
    def load(cls, workdir: str | Path) -> "Session":
        path = Path(workdir) / "state.json"
        data = json.loads(path.read_text())
        sqs = [SubQuery(**sq) for sq in data.pop("sub_queries", [])]
        s = cls(**data)
        s.sub_queries = sqs
        return s

    def pending(self) -> list[SubQuery]:
        return [sq for sq in self.sub_queries if sq.status == "pending"]

    def status_summary(self) -> dict:
        counts = {"pending": 0, "answered": 0, "failed": 0}
        for sq in self.sub_queries:
            counts[sq.status] = counts.get(sq.status, 0) + 1
        return {
            "session_id": self.id,
            "strategy": self.strategy,
            "sub_queries": counts,
            "complete": self.final_answer is not None,
        }


def new_session(query: str, ctx: Context, root: str = "/tmp") -> Session:
    sid = uuid.uuid4().hex[:8]
    workdir = Path(root) / f"rlm_session_{sid}"
    (workdir / "chunks").mkdir(parents=True, exist_ok=True)
    (workdir / "answers").mkdir(parents=True, exist_ok=True)
    s = Session(
        id=sid,
        workdir=str(workdir),
        query=query,
        context_source=ctx.source,
        context_tokens=ctx.token_count,
    )
    s.save()
    return s


def write_chunks(session: Session, chunks_text: Iterable[str], prompt_template: str) -> list[SubQuery]:
    """Materialize chunks to disk and create pending SubQueries.

    `prompt_template` should contain the literal string '{chunk}' which will
    NOT be substituted here — the orchestrator decides whether to inline the
    chunk or reference its path. We store the template verbatim.
    """
    sqs: list[SubQuery] = []
    chunks_dir = Path(session.workdir) / "chunks"
    for i, c in enumerate(chunks_text):
        cid = f"chunk_{i:04d}"
        cpath = chunks_dir / f"{cid}.txt"
        cpath.write_text(c)
        sq = SubQuery(id=cid, prompt=prompt_template, chunk_path=str(cpath))
        sqs.append(sq)
    session.sub_queries.extend(sqs)
    session.save()
    return sqs


def record_answer(session: Session, sub_query_id: str, answer: str) -> None:
    for sq in session.sub_queries:
        if sq.id == sub_query_id:
            sq.answer = answer
            sq.status = "answered"
            apath = Path(session.workdir) / "answers" / f"{sub_query_id}.txt"
            apath.write_text(answer)
            session.save()
            return
    raise KeyError(f"unknown sub_query_id: {sub_query_id}")


# ---------------------------------------------------------------------------
# Quick debug entrypoint
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import sys
    if len(sys.argv) < 2:
        print("usage: rlm_core.py <file>")
        sys.exit(1)
    c = load_context(sys.argv[1])
    print(json.dumps(c.shape(), indent=2))
    print(f"contextzip: {'yes' if HAS_CONTEXTZIP else 'no'}")
