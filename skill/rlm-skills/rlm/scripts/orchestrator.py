#!/usr/bin/env python3
"""
orchestrator.py — multi-turn driver for `rlm` (self-recursion).

Workflow:

  1. `rlm-start <context-source> <query>`
       Loads context, creates session, picks initial strategy hint,
       writes /tmp/rlm_session_<id>/state.json, prints session id +
       a recommended first move.

  2. Claude (in the chat) reads state, runs primitives via the REPL,
     and when it wants sub-queries answered, calls:
       `rlm-plan <session-id> --strategy partition_map --chunk-tokens 8000 \
                              --prompt "Label each row with one of: ..."`
     This materializes chunks to disk and records pending SubQueries.

  3. For each pending SubQuery, Claude itself reads the chunk file in
     the next turn and writes the answer with:
       `rlm-answer <session-id> <chunk-id> --from-file /path/to/answer.txt`
     (or via the Python API in code).

  4. When all sub-queries are answered, Claude calls:
       `rlm-aggregate <session-id> [--mode concat|json]`
     which assembles answers and lets Claude formulate FINAL().

  5. `rlm-final <session-id> --answer "..."` records the final answer
     and marks the session complete.

The orchestrator never calls a sub-LM itself. That's the whole point of
the self-recursion variant — Claude is the sub-LM, one chunk per turn.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

# Allow running both as installed module and from repo
_HERE = Path(__file__).resolve().parent
_SHARED = _HERE.parent.parent / "shared"
if _SHARED.exists():
    sys.path.insert(0, str(_SHARED))
sys.path.insert(0, str(_HERE))  # for installed layout where core sits next to it

import rlm_core as rc  # noqa: E402


def cmd_start(args: argparse.Namespace) -> int:
    ctx = rc.load_context(args.context)
    session = rc.new_session(args.query, ctx, root=args.root)
    session.notes.append(f"context_shape: {ctx.shape()}")
    session.save()
    print(json.dumps({
        "session_id": session.id,
        "workdir": session.workdir,
        "context_shape": ctx.shape(),
        "tokenizer": rc.TOKENIZER,
        "contextzip": rc.HAS_CONTEXTZIP,
        "next_steps": [
            "peek the context to see its structure",
            "grep for keywords if the query mentions specific tokens",
            "if the query is semantic across many items, use rlm-plan with strategy=partition_map",
        ],
    }, indent=2))
    return 0


def cmd_peek(args: argparse.Namespace) -> int:
    session = rc.Session.load(args.workdir)
    ctx = rc.load_context(session.context_source) if session.context_source != "<inline>" else None
    if ctx is None:
        print("ERROR: session was created from inline text; pass --context to peek again",
              file=sys.stderr)
        return 2
    out = rc.peek(ctx, n_chars=args.n, where=args.where)
    print(out)
    return 0


def cmd_grep(args: argparse.Namespace) -> int:
    session = rc.Session.load(args.workdir)
    ctx = rc.load_context(session.context_source) if session.context_source != "<inline>" else None
    if ctx is None:
        print("ERROR: session was created from inline text; pass --context to grep", file=sys.stderr)
        return 2
    hits = rc.grep(ctx, args.pattern, max_matches=args.max,
                   context_lines=args.context_lines)
    for h in hits:
        print(h)
    return 0


def cmd_plan(args: argparse.Namespace) -> int:
    """Materialize a partition_map plan: chunk the context + queue sub-queries."""
    session = rc.Session.load(args.workdir)
    ctx = rc.load_context(session.context_source) if session.context_source != "<inline>" else None
    if ctx is None:
        print("ERROR: session was created from inline text; cannot re-chunk", file=sys.stderr)
        return 2

    chunks = rc.chunk(ctx, size=args.chunk_size, by=args.by, overlap=args.overlap)
    sqs = rc.write_chunks(session, chunks, args.prompt)
    session.strategy = "mapping"
    session.notes.append(f"planned {len(sqs)} sub-queries (chunk_size={args.chunk_size} {args.by})")
    session.save()
    print(json.dumps({
        "session_id": session.id,
        "planned_sub_queries": len(sqs),
        "first_chunk_path": sqs[0].chunk_path if sqs else None,
        "next": "for each pending sub-query, read its chunk file, "
                "answer it in your head, then call rlm-answer",
    }, indent=2))
    return 0


def cmd_pending(args: argparse.Namespace) -> int:
    session = rc.Session.load(args.workdir)
    pending = session.pending()
    if args.limit:
        pending = pending[: args.limit]
    print(json.dumps([
        {"id": sq.id, "chunk_path": sq.chunk_path, "prompt": sq.prompt}
        for sq in pending
    ], indent=2))
    return 0


def cmd_answer(args: argparse.Namespace) -> int:
    session = rc.Session.load(args.workdir)
    if args.from_file:
        answer = Path(args.from_file).read_text()
    else:
        answer = args.answer or sys.stdin.read()
    rc.record_answer(session, args.sub_query_id, answer)
    print(json.dumps(session.status_summary(), indent=2))
    return 0


def cmd_aggregate(args: argparse.Namespace) -> int:
    session = rc.Session.load(args.workdir)
    answered = [sq for sq in session.sub_queries if sq.status == "answered"]
    if args.mode == "json":
        out = [{"id": sq.id, "answer": sq.answer} for sq in answered]
        print(json.dumps(out, indent=2))
    else:  # concat
        for sq in answered:
            print(f"--- {sq.id} ---")
            print(sq.answer or "")
            print()
    session.strategy = "aggregating"
    session.save()
    return 0


def cmd_final(args: argparse.Namespace) -> int:
    session = rc.Session.load(args.workdir)
    session.final_answer = args.answer
    session.strategy = "done"
    session.save()
    print(json.dumps(session.status_summary(), indent=2))
    return 0


def cmd_status(args: argparse.Namespace) -> int:
    session = rc.Session.load(args.workdir)
    print(json.dumps(session.status_summary(), indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="rlm", description="Recursive LM (self-recursion) orchestrator")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("start", help="Start a session")
    s.add_argument("context", help="Path to context file or inline text")
    s.add_argument("query", help="The user's query over the context")
    s.add_argument("--root", default="/tmp", help="Where to put the session dir")
    s.set_defaults(func=cmd_start)

    s = sub.add_parser("peek", help="Peek at the context")
    s.add_argument("workdir")
    s.add_argument("-n", type=int, default=2000)
    s.add_argument("--where", default="start", choices=["start", "end", "middle"])
    s.set_defaults(func=cmd_peek)

    s = sub.add_parser("grep", help="Grep the context")
    s.add_argument("workdir")
    s.add_argument("pattern")
    s.add_argument("--max", type=int, default=200)
    s.add_argument("--context-lines", "-C", type=int, default=0)
    s.set_defaults(func=cmd_grep)

    s = sub.add_parser("plan", help="Plan partition_map sub-queries")
    s.add_argument("workdir")
    s.add_argument("--prompt", required=True, help="Sub-query prompt template (mention {chunk} for clarity)")
    s.add_argument("--chunk-size", type=int, default=8000, dest="chunk_size")
    s.add_argument("--by", default="tokens", choices=["tokens", "chars"])
    s.add_argument("--overlap", type=int, default=0)
    s.set_defaults(func=cmd_plan)

    s = sub.add_parser("pending", help="List pending sub-queries")
    s.add_argument("workdir")
    s.add_argument("--limit", type=int, default=0)
    s.set_defaults(func=cmd_pending)

    s = sub.add_parser("answer", help="Record an answer to a sub-query")
    s.add_argument("workdir")
    s.add_argument("sub_query_id")
    g = s.add_mutually_exclusive_group()
    g.add_argument("--answer")
    g.add_argument("--from-file")
    s.set_defaults(func=cmd_answer)

    s = sub.add_parser("aggregate", help="Show all answers")
    s.add_argument("workdir")
    s.add_argument("--mode", default="concat", choices=["concat", "json"])
    s.set_defaults(func=cmd_aggregate)

    s = sub.add_parser("final", help="Record final answer + close session")
    s.add_argument("workdir")
    s.add_argument("--answer", required=True)
    s.set_defaults(func=cmd_final)

    s = sub.add_parser("status", help="Show session status")
    s.add_argument("workdir")
    s.set_defaults(func=cmd_status)

    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
