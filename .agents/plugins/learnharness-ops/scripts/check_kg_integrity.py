"""Read-only Knowledge Graph ledger integrity and Obsidian export smoke check."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import sys
from typing import Any

_NODE_ID_RE = re.compile(r"^n_[0-9a-f]{12}$")
_CHAIN_ID_RE = re.compile(r"^arg_[0-9a-f]{12}$")


def _detect_repo_root(explicit: str | None) -> Path:
    if explicit:
        return Path(explicit).resolve()
    script_path = Path(__file__).resolve()
    if len(script_path.parents) >= 5:
        candidate = script_path.parents[4]
        if (candidate / "app" / "core" / "graph.py").exists():
            return candidate.resolve()
    return Path.cwd().resolve()


def _read_jsonl_strict(path: Path, errors: list[str]) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    rows: list[dict[str, Any]] = []
    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        line = raw.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError as exc:
            errors.append(f"{path.name}:{lineno} invalid JSON: {exc}")
            continue
        if not isinstance(obj, dict):
            errors.append(f"{path.name}:{lineno} expected JSON object, got {type(obj).__name__}")
            continue
        rows.append(obj)
    return rows


def check_kg(repo_root: Path, data_dir: Path) -> dict[str, Any]:
    app_dir = repo_root / "app"
    if str(app_dir) not in sys.path:
        sys.path.insert(0, str(app_dir))

    from core.graph import chain_key, fold_chains, fold_nodes  # type: ignore
    from core.pdf_obsidian import export_graph_to_markdown  # type: ignore

    errors: list[str] = []
    nodes_path = data_dir / "graph" / "nodes.jsonl"
    chains_path = data_dir / "graph" / "chains.jsonl"

    raw_nodes = _read_jsonl_strict(nodes_path, errors)
    raw_chains = _read_jsonl_strict(chains_path, errors)

    folded_nodes = fold_nodes(raw_nodes)
    folded_chains = fold_chains(raw_chains)

    for nid in folded_nodes:
        if not _NODE_ID_RE.match(nid):
            errors.append(f"Invalid node ID format: {nid!r}")

    seen_keys: set[str] = set()
    for cid, ch in folded_chains.items():
        if not _CHAIN_ID_RE.match(cid):
            errors.append(f"Invalid chain ID format: {cid!r}")
        premises = ch.get("premises", [])
        conclusion = ch.get("conclusion", "")
        if conclusion not in folded_nodes:
            errors.append(f"Chain {cid} has dangling conclusion {conclusion!r}")
        for p in premises:
            if p not in folded_nodes:
                errors.append(f"Chain {cid} has dangling premise {p!r}")
            if p == conclusion:
                errors.append(f"Chain {cid} contains self-loop on {p!r}")
        ck = chain_key(list(premises), str(conclusion))
        if ck in seen_keys:
            errors.append(f"Duplicate chain_key detected: {ck!r}")
        seen_keys.add(ck)

    nodes_for_export = list(folded_nodes.values())
    chains_for_export = list(folded_chains.values())
    used_sample = False
    if not nodes_for_export:
        used_sample = True
        nodes_for_export = [
            {
                "id": "n_000000000001",
                "name": "Sample Premise",
                "statement": "In-memory sample premise for export smoke test.",
                "provenance": [{"chatId": "sample_chat", "messageId": "m1"}],
            },
            {
                "id": "n_000000000002",
                "name": "Sample Conclusion",
                "statement": "In-memory sample conclusion for export smoke test.",
                "provenance": [{"chatId": "sample_chat", "messageId": "m1"}],
            },
        ]
        chains_for_export = [
            {
                "id": "arg_000000000001",
                "premises": ["n_000000000001"],
                "conclusion": "n_000000000002",
            }
        ]

    bundle = export_graph_to_markdown(nodes_for_export, chains_for_export)
    moc = str(bundle.get("moc", ""))
    files = bundle.get("files", {})
    if not moc.startswith("---") or "[[" not in moc:
        errors.append("Obsidian MOC export missing YAML frontmatter or [[wikilinks]].")
    if not isinstance(files, dict) or not files:
        errors.append("Obsidian export produced zero node files.")
    else:
        for fname, content in files.items():
            if not str(content).startswith("---"):
                errors.append(f"Obsidian note '{fname}' missing YAML frontmatter.")
                break

    return {
        "ok": len(errors) == 0,
        "data_dir": str(data_dir),
        "nodes_count": len(folded_nodes),
        "chains_count": len(folded_chains),
        "export_smoke_sample": used_sample,
        "exported_files": len(files) if isinstance(files, dict) else 0,
        "errors": errors,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Read-only Knowledge Graph JSONL integrity and Obsidian export smoke checker."
    )
    parser.add_argument("--data-dir", default=None, help="Path to data directory (defaults to <repo>/app/data).")
    parser.add_argument("--json", action="store_true", help="Print structured JSON output.")
    parser.add_argument("--repo-root", default=None, help="Repository root path.")
    args = parser.parse_args()

    repo_root = _detect_repo_root(args.repo_root)
    data_dir = Path(args.data_dir).resolve() if args.data_dir else (repo_root / "app" / "data").resolve()

    result = check_kg(repo_root, data_dir)
    if args.json:
        sys.stdout.write(json.dumps(result, indent=2) + "\n")
    else:
        if result["ok"]:
            sys.stdout.write(
                f"OK: KG integrity verified (nodes={result['nodes_count']}, chains={result['chains_count']}, "
                f"exported_files={result['exported_files']}, sample_export={result['export_smoke_sample']}).\n"
            )
        else:
            sys.stdout.write(f"FAIL: {len(result['errors'])} KG integrity error(s):\n")
            for err in result["errors"]:
                sys.stdout.write(f"  - {err}\n")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
