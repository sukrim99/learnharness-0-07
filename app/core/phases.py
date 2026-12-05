"""Strict sequential phase derivation: probe -> plan -> teach."""

from __future__ import annotations

from typing import Any


def _tagged_node_id(inp: Any) -> bool:
    return isinstance(inp, dict) and isinstance(inp.get("nodeId"), str) and len(inp["nodeId"]) > 0


def _advance_phase(phase: str, parts: list[dict[str, Any]] | None) -> str:
    if not parts:
        return phase
    for part in parts:
        ptype = part.get("type")
        if phase == "probe" and ptype == "tool-probe_done" and part.get("state") == "output-available":
            out = part.get("output")
            if not (isinstance(out, dict) and out.get("ok") is False):
                phase = "plan"
        if phase == "plan" and ptype in ("tool-quiz", "tool-explain") and _tagged_node_id(part.get("input")):
            phase = "teach"
    return phase


def phase_at3(messages: list[dict[str, Any]], up_to_index: int | None = None) -> str:
    """Return 'probe' | 'plan' | 'teach' up to `up_to_index` inclusive."""
    phase = "probe"
    if not messages:
        return phase
    last = len(messages) - 1 if up_to_index is None else min(up_to_index, len(messages) - 1)
    for i in range(last + 1):
        phase = _advance_phase(phase, messages[i].get("parts"))
    return phase


def phase_timeline(messages: list[dict[str, Any]]) -> list[str]:
    """Linear fold emitting phase after each message."""
    out: list[str] = []
    phase = "probe"
    for msg in messages:
        phase = _advance_phase(phase, msg.get("parts"))
        out.append(phase)
    return out
