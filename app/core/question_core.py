"""Quiz contract validation, deterministic seeded shuffling, and grading."""

from __future__ import annotations

import hashlib
import json
from typing import Any, Sequence


def seeded_shuffle(items: Sequence[Any], seed_str: str) -> list[Any]:
    """Deterministic Fisher-Yates shuffle keyed by toolCallId."""
    result = list(items)
    if len(result) <= 1:
        return result
    digest = hashlib.sha256(seed_str.encode("utf-8")).digest()
    state = int.from_bytes(digest[:8], "little")
    for i in range(len(result) - 1, 0, -1):
        state = (state * 6364136223846793005 + 1442695040888963407) & ((1 << 64) - 1)
        j = (state >> 16) % (i + 1)
        result[i], result[j] = result[j], result[i]
    return result


def normalize_options(raw_options: Any) -> list[dict[str, str]]:
    if isinstance(raw_options, str):
        try:
            parsed = json.loads(raw_options)
            if isinstance(parsed, list):
                raw_options = parsed
        except Exception:
            return []
    if not isinstance(raw_options, list):
        return []
    out: list[dict[str, str]] = []
    for opt in raw_options:
        if not isinstance(opt, dict):
            continue
        label = str(opt.get("label", "")).strip()
        if not label:
            continue
        val = str(opt.get("value", "")).strip() or label
        item = {"label": label, "value": val}
        if isinstance(opt.get("description"), str) and opt["description"].strip():
            item["description"] = opt["description"].strip()
        out.append(item)
    return out


def coerce_correct_answer(correct_answer: Any, option_keys: Sequence[str]) -> list[str]:
    if isinstance(correct_answer, list):
        raw_list = [str(v).strip() for v in correct_answer if str(v).strip()]
    elif isinstance(correct_answer, str):
        s = correct_answer.strip()
        if s in option_keys:
            raw_list = [s]
        elif s.startswith("["):
            try:
                parsed = json.loads(s)
                raw_list = [str(v).strip() for v in parsed if str(v).strip()] if isinstance(parsed, list) else [s]
            except Exception:
                raw_list = [s]
        else:
            raw_list = [s] if s else []
    else:
        raw_list = []
    return raw_list


def quiz_input_problems(quiz_input: dict[str, Any]) -> list[str]:
    """Validate quiz authoring contract before showing to learner."""
    problems: list[str] = []
    raw_opts = quiz_input.get("options")
    if isinstance(raw_opts, str):
        try:
            raw_opts = json.loads(raw_opts)
        except Exception:
            return ["options must be an array of {label, value?} objects."]
    if not isinstance(raw_opts, list) or len(raw_opts) < 2:
        return ["quiz requires at least 2 options."]

    keys: list[str] = []
    for i, opt in enumerate(raw_opts):
        if not isinstance(opt, dict):
            problems.append(f"options[{i}] must be an object.")
            continue
        label = str(opt.get("label", "")).strip()
        if not label:
            problems.append(f"options[{i}].label is empty — every option needs a label.")
            continue
        key = str(opt.get("value", "")).strip() or label
        if key in keys:
            problems.append(f'Two options resolve to the same value "{key}" — options must be distinct.')
        keys.append(key)

    entries = coerce_correct_answer(quiz_input.get("correctAnswer"), keys)
    unique = list(dict.fromkeys(entries))
    if not unique or any(not v for v in unique):
        problems.append("correctAnswer is required — provide the value (or label) of the correct option(s).")
        return problems

    for v in unique:
        if v not in keys:
            problems.append(
                f'correctAnswer "{v}" does not match any option value. Valid values: {", ".join(keys)}.'
            )

    if len(unique) > 1 and quiz_input.get("multiSelect") is not True:
        problems.append(
            f"correctAnswer lists {len(unique)} values but multiSelect is not true."
        )
    return problems


def grade_quiz(
    quiz_input: dict[str, Any],
    selected_values: Sequence[str],
    dont_know: bool = False,
    confidence: int | float = 50,
    thinking: str = "",
) -> dict[str, Any]:
    """Grade learner answer deterministically and return tool-output verdict."""
    conf = max(0, min(100, int(round(float(confidence)))))
    note = thinking.strip()

    if dont_know:
        return {
            "verdict": "dont_know",
            "correct": False,
            "dontKnow": True,
            "selected": [],
            "confidence": conf,
            "thinking": note,
        }

    opts = normalize_options(quiz_input.get("options"))
    keys = [o["value"] for o in opts]
    expected = set(coerce_correct_answer(quiz_input.get("correctAnswer"), keys))
    chosen = set(str(v).strip() for v in selected_values if str(v).strip())
    is_correct = bool(expected) and chosen == expected

    return {
        "verdict": "correct" if is_correct else "incorrect",
        "correct": is_correct,
        "dontKnow": False,
        "selected": [str(v) for v in selected_values],
        "confidence": conf,
        "thinking": note,
    }
