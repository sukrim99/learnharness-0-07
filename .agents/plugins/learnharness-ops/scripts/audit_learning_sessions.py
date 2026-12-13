"""Read-only audit of LearnHarness learning sessions and FSRS-6 flashcards."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any


def _detect_repo_root(explicit: str | None) -> Path:
    if explicit:
        return Path(explicit).resolve()
    script_path = Path(__file__).resolve()
    if len(script_path.parents) >= 5:
        candidate = script_path.parents[4]
        if (candidate / "app" / "core" / "phases.py").exists():
            return candidate.resolve()
    return Path.cwd().resolve()


def _safe_read_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def audit_sessions(repo_root: Path, data_dir: Path) -> dict[str, Any]:
    app_dir = repo_root / "app"
    if str(app_dir) not in sys.path:
        sys.path.insert(0, str(app_dir))

    from core.flashcards import is_card_due  # type: ignore
    from core.phases import phase_timeline  # type: ignore

    chats_dir = data_dir / "chats"
    chat_files = sorted(chats_dir.glob("*.json")) if chats_dir.exists() else []

    per_chat: list[dict[str, Any]] = []
    total_probe_turns = 0
    total_dont_know = 0
    total_conf_anomalies = 0
    total_thinking_filled = 0
    total_ux1_empty_plan = 0
    total_in_tokens = 0
    total_out_tokens = 0

    for path in chat_files:
        chat = _safe_read_json(path, None)
        if not isinstance(chat, dict):
            continue
        messages = chat.get("messages") if isinstance(chat.get("messages"), list) else []
        phases = phase_timeline(messages)

        probe_turns = 0
        dont_know_count = 0
        conf_anomalies = 0
        thinking_filled = 0
        has_probe_done = False

        for msg, ph_after in zip(messages, phases):
            if not isinstance(msg, dict):
                continue
            role = msg.get("role")
            parts = msg.get("parts") if isinstance(msg.get("parts"), list) else []
            if role == "assistant" and (ph_after == "probe" or any(p.get("type") == "tool-probe_done" for p in parts if isinstance(p, dict))):
                probe_turns += 1
            for part in parts:
                if not isinstance(part, dict):
                    continue
                ptype = part.get("type")
                if ptype == "tool-probe_done" and part.get("state") == "output-available":
                    out = part.get("output")
                    if not (isinstance(out, dict) and out.get("ok") is False):
                        has_probe_done = True
                if ptype in ("tool-quiz", "tool-ask_user_question") and part.get("state") == "output-available":
                    out = part.get("output")
                    if isinstance(out, dict):
                        is_dk = bool(out.get("dontKnow") is True or out.get("verdict") == "dont_know")
                        if is_dk:
                            dont_know_count += 1
                            conf = out.get("confidence")
                            if isinstance(conf, (int, float)) and not isinstance(conf, bool) and conf > 0:
                                conf_anomalies += 1
                        if str(out.get("thinking") or "").strip():
                            thinking_filled += 1

        plan_tree = chat.get("planTree") if isinstance(chat.get("planTree"), dict) else {}
        plan_nodes = plan_tree.get("nodes") if isinstance(plan_tree.get("nodes"), list) else []
        ux1_empty = bool(has_probe_done and len(plan_nodes) == 0)

        usage = chat.get("usage") if isinstance(chat.get("usage"), dict) else {}
        in_tok = int(usage.get("inputTokens") or 0)
        out_tok = int(usage.get("outputTokens") or 0)

        total_probe_turns += probe_turns
        total_dont_know += dont_know_count
        total_conf_anomalies += conf_anomalies
        total_thinking_filled += thinking_filled
        if ux1_empty:
            total_ux1_empty_plan += 1
        total_in_tokens += in_tok
        total_out_tokens += out_tok

        per_chat.append(
            {
                "id": str(chat.get("id") or path.stem),
                "title": str(chat.get("title") or ""),
                "probe_turns": probe_turns,
                "dont_know_count": dont_know_count,
                "confidence_on_dont_know_anomalies": conf_anomalies,
                "thinking_filled_count": thinking_filled,
                "ux1_probe_done_empty_plan": ux1_empty,
                "input_tokens": in_tok,
                "output_tokens": out_tok,
            }
        )

    cards_raw = _safe_read_json(data_dir / "flashcards" / "cards.json", [])
    if isinstance(cards_raw, dict):
        cards_list = cards_raw.get("cards", [])
    elif isinstance(cards_raw, list):
        cards_list = cards_raw
    else:
        cards_list = []

    cards = [c for c in cards_list if isinstance(c, dict) and c.get("id")]
    flashcards_due = sum(1 for c in cards if is_card_due(c))
    flashcards_lapses = sum(int(c.get("lapses") or 0) for c in cards)

    total_chats = len(per_chat)
    avg_probe = round(total_probe_turns / total_chats, 2) if total_chats else 0.0

    return {
        "ok": True,
        "data_dir": str(data_dir),
        "total_chats": total_chats,
        "avg_probe_turns": avg_probe,
        "dont_know_count": total_dont_know,
        "confidence_on_dont_know_anomalies": total_conf_anomalies,
        "thinking_filled_count": total_thinking_filled,
        "ux1_probe_done_empty_plan_count": total_ux1_empty_plan,
        "total_input_tokens": total_in_tokens,
        "total_output_tokens": total_out_tokens,
        "flashcards_total": len(cards),
        "flashcards_due": flashcards_due,
        "flashcards_total_lapses": flashcards_lapses,
        "chats": per_chat,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Read-only audit of LearnHarness learning sessions and FSRS-6 flashcards."
    )
    parser.add_argument("--data-dir", default=None, help="Path to data directory (defaults to <repo>/app/data).")
    parser.add_argument("--json", action="store_true", help="Print structured JSON output.")
    parser.add_argument("--repo-root", default=None, help="Repository root path.")
    args = parser.parse_args()

    repo_root = _detect_repo_root(args.repo_root)
    data_dir = Path(args.data_dir).resolve() if args.data_dir else (repo_root / "app" / "data").resolve()

    report = audit_sessions(repo_root, data_dir)
    if args.json:
        sys.stdout.write(json.dumps(report, indent=2) + "\n")
    else:
        sys.stdout.write(
            f"Learning Sessions Audit ({report['data_dir']}):\n"
            f"  total_chats: {report['total_chats']}\n"
            f"  avg_probe_turns: {report['avg_probe_turns']}\n"
            f"  dont_know_count: {report['dont_know_count']}\n"
            f"  confidence_on_dont_know_anomalies: {report['confidence_on_dont_know_anomalies']}\n"
            f"  thinking_filled_count: {report['thinking_filled_count']}\n"
            f"  ux1_probe_done_empty_plan_count: {report['ux1_probe_done_empty_plan_count']}\n"
            f"  tokens (in/out): {report['total_input_tokens']} / {report['total_output_tokens']}\n"
            f"  flashcards (total/due/lapses): {report['flashcards_total']} / {report['flashcards_due']} / {report['flashcards_total_lapses']}\n"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
