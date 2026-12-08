"""Cross-session adaptive learner profile and zero-LLM signal extraction (AT1-AT6)."""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import math
import re
from typing import Any

from core.prompts import detect_language_and_tone_brief

PROFILE_VERSION = 1
MAX_PROFILE_CONFIDENCE = 0.92

VALID_LANGUAGES = ("auto", "id", "en", "mixed")
VALID_LEARNING_STYLES = (
    "balanced",
    "intuitive-analogy",
    "example-first",
    "first-principles",
    "code-first",
)
VALID_PACING = ("slow", "balanced", "fast")
VALID_VERBOSITY = ("concise", "balanced", "detailed")
VALID_FEEDBACK_STYLES = ("encouraging", "direct", "socratic")
VALID_MOMENTUM = ("struggling", "neutral", "flowing", "accelerating")
VALID_PRESETS = ("auto", "casual", "formal", "concise", "slow", "technical", "balanced")
VALID_MICRO_FEEDBACK = ("just_right", "too_complex", "too_long", "faster")

_FLOAT_DIMENSIONS = ("formality", "masteryLevel", "jargonDensity")
_ENUM_DIMENSIONS: dict[str, tuple[str, ...]] = {
    "language": VALID_LANGUAGES,
    "learningStyle": VALID_LEARNING_STYLES,
    "pacing": VALID_PACING,
    "verbosity": VALID_VERBOSITY,
    "feedbackStyle": VALID_FEEDBACK_STYLES,
}
_DEFAULT_DIMENSIONS: dict[str, Any] = {
    "language": "auto",
    "formality": 0.45,
    "masteryLevel": 0.45,
    "jargonDensity": 0.45,
    "learningStyle": "balanced",
    "pacing": "balanced",
    "verbosity": "balanced",
    "feedbackStyle": "encouraging",
}

_CASUAL_ID_MARKERS = frozenset({
    "aku", "kamu", "gue", "lo", "gak", "nggak", "gimana", "dong",
    "nih", "banget", "sih", "yuk", "aja", "santuy", "bro", "kak",
})
_FORMAL_ID_MARKERS = frozenset({
    "anda", "bagaimana", "mohon", "terdapat", "merupakan", "sebagaimana", "berikutnya",
})
_ID_WORDS = _CASUAL_ID_MARKERS | _FORMAL_ID_MARKERS | frozenset({
    "saya", "yang", "dan", "atau", "tidak", "bisa", "mau", "belajar",
    "jelaskan", "tolong", "apa", "kenapa", "dengan", "untuk", "dari", "pada",
    "ini", "itu", "ya", "coba", "lebih", "pelan", "cepat", "sederhana",
    "ringkas", "teknis", "santai", "contoh", "kode", "sudah", "paham",
    "dasar", "langsung", "lanjut", "pakai", "kasih", "analogi", "singkat",
    "saja", "awam", "mendalam", "baku", "intinya", "kalau", "kalo", "biar",
})

_CASUAL_EN_MARKERS = frozenset({
    "hey", "hi", "yeah", "yep", "nope", "gonna", "wanna", "kinda",
    "bro", "dude", "tbh", "btw", "lol", "eli5", "tldr",
})
_FORMAL_EN_MARKERS = frozenset({
    "furthermore", "therefore", "moreover", "regarding", "kindly",
    "rigorous", "formally", "precisely", "consequently",
})
_EN_WORDS = _CASUAL_EN_MARKERS | _FORMAL_EN_MARKERS | frozenset({
    "the", "is", "are", "was", "were", "can", "could", "would", "should",
    "what", "why", "how", "when", "where", "explain", "learn", "please",
    "understand", "with", "for", "from", "that", "this", "about", "more",
    "simpler", "faster", "shorter", "concise", "technical", "casual",
    "formal", "slower", "code", "example", "basics", "skip", "show",
    "analogy", "direct", "details", "thanks", "hello", "need", "want",
    "help", "make", "use", "into",
})

_OVERRIDE_RULES: tuple[tuple[re.Pattern[str], dict[str, Any]], ...] = (
    (
        re.compile(r"\b(?:lebih\s+sederhana|simpler|eli5|awam)\b", re.IGNORECASE),
        {"jargonDensity": 0.2, "learningStyle": "intuitive-analogy", "pacing": "slow"},
    ),
    (
        re.compile(r"\b(?:pakai\s+analogi|pake\s+analogi|analogy|use\s+analogies)\b", re.IGNORECASE),
        {"jargonDensity": 0.25, "learningStyle": "intuitive-analogy"},
    ),
    (
        re.compile(r"\b(?:lebih\s+cepat|faster|skip\s+basics|skip\s+the\s+basics|langsung\s+lanjut|sudah\s+paham\s+dasar)\b", re.IGNORECASE),
        {"pacing": "fast", "masteryLevel": 0.75},
    ),
    (
        re.compile(r"(?:\btl;dr\b|\btldr\b|\b(?:lebih\s+ringkas|shorter|concise|langsung\s+ke\s+intinya|singkat\s+saja)\b)", re.IGNORECASE),
        {"verbosity": "concise"},
    ),
    (
        re.compile(r"\b(?:lebih\s+teknis|technical|rigorous|detail\s+teknis|mendalam)\b", re.IGNORECASE),
        {"jargonDensity": 0.82, "learningStyle": "first-principles", "verbosity": "detailed"},
    ),
    (
        re.compile(r"\b(?:lebih\s+santai|casual|santai\s+aja)\b", re.IGNORECASE),
        {"formality": 0.2},
    ),
    (
        re.compile(r"\b(?:lebih\s+formal|formal|baku)\b", re.IGNORECASE),
        {"formality": 0.82},
    ),
    (
        re.compile(r"\b(?:lebih\s+pelan|slower|pelan-pelan)\b", re.IGNORECASE),
        {"pacing": "slow"},
    ),
    (
        re.compile(r"\b(?:contoh\s+kode|code\s+example|show\s+code)\b", re.IGNORECASE),
        {"learningStyle": "code-first"},
    ),
    (
        re.compile(r"\bkasih\s+contoh\b", re.IGNORECASE),
        {"learningStyle": "example-first"},
    ),
)

_PRESET_MAP: dict[str, dict[str, Any]] = {
    "casual": {"formality": 0.2},
    "formal": {"formality": 0.8},
    "concise": {"verbosity": "concise"},
    "slow": {"pacing": "slow"},
    "technical": {"jargonDensity": 0.8, "learningStyle": "first-principles"},
    "balanced": {
        "formality": 0.45,
        "pacing": "balanced",
        "verbosity": "balanced",
        "learningStyle": "balanced",
    },
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _clamp_float(value: Any, default: float, low: float = 0.0, high: float = 1.0) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return default
    num = float(value)
    if not math.isfinite(num):
        return default
    return round(max(low, min(high, num)), 4)


def _non_neg_int(value: Any, default: int = 0) -> int:
    if isinstance(value, bool):
        return default
    if isinstance(value, int):
        return max(0, value)
    if isinstance(value, float) and math.isfinite(value):
        return max(0, int(value))
    return default


def _ema(current: float, target: float, alpha: float) -> float:
    return _clamp_float(current + alpha * (target - current), current)


def _bump_confidence(current: float, rate: float = 0.08) -> float:
    updated = current + (MAX_PROFILE_CONFIDENCE - current) * rate
    return _clamp_float(updated, current, 0.0, MAX_PROFILE_CONFIDENCE)


def _sanitize_dimension_value(key: str, val: Any, fallback: Any = None) -> Any:
    if key in _FLOAT_DIMENSIONS:
        base = fallback if isinstance(fallback, float) else _DEFAULT_DIMENSIONS[key]
        return _clamp_float(val, base)
    valid = _ENUM_DIMENSIONS.get(key)
    if valid is not None:
        if isinstance(val, str) and val in valid:
            return val
        return fallback if fallback is not None else _DEFAULT_DIMENSIONS[key]
    return fallback


def _sanitize_overrides(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        return {}
    out: dict[str, Any] = {}
    for key, val in raw.items():
        if key in _FLOAT_DIMENSIONS:
            if not isinstance(val, bool) and isinstance(val, (int, float)) and math.isfinite(float(val)):
                out[key] = _clamp_float(val, _DEFAULT_DIMENSIONS[key])
        elif key in _ENUM_DIMENSIONS:
            if isinstance(val, str) and val in _ENUM_DIMENSIONS[key]:
                out[key] = val
    return out


def default_global_profile() -> dict[str, Any]:
    """Return a fresh default cross-session learner profile."""
    return {
        "version": PROFILE_VERSION,
        "updatedAt": _now_iso(),
        "autoAdapt": True,
        "dimensions": dict(_DEFAULT_DIMENSIONS),
        "confidenceScore": 0.2,
        "sessionsObserved": 0,
        "signalsCount": 0,
        "explicitOverrides": {},
        "weakNodeIds": [],
        "misconceptions": [],
    }


def default_session_learner_state() -> dict[str, Any]:
    """Return a fresh default per-session learner runtime state."""
    return {
        "momentum": "neutral",
        "dontKnowStreak": 0,
        "correctStreak": 0,
        "highConfWrongCount": 0,
        "sideQuestionsCount": 0,
        "abortCount": 0,
        "lastMicroFeedback": "",
        "sessionOverrides": {},
        "lastBriefFingerprint": "",
        "detectedLabel": "Auto · Balanced",
    }


def sanitize_global_profile(raw: Any) -> dict[str, Any]:
    """Normalize arbitrary profile data against defaults and invariants."""
    base = default_global_profile()
    if not isinstance(raw, dict):
        return base

    version = _non_neg_int(raw.get("version"), PROFILE_VERSION)
    base["version"] = version if version >= 1 else PROFILE_VERSION

    updated_at = raw.get("updatedAt")
    if isinstance(updated_at, str) and updated_at.strip():
        base["updatedAt"] = updated_at.strip()[:40]

    auto_adapt = raw.get("autoAdapt")
    if isinstance(auto_adapt, bool):
        base["autoAdapt"] = auto_adapt

    raw_dims = raw.get("dimensions")
    if isinstance(raw_dims, dict):
        for key in _DEFAULT_DIMENSIONS:
            if key in raw_dims:
                base["dimensions"][key] = _sanitize_dimension_value(
                    key, raw_dims[key], base["dimensions"][key]
                )

    base["confidenceScore"] = _clamp_float(
        raw.get("confidenceScore"), 0.2, 0.0, MAX_PROFILE_CONFIDENCE
    )
    base["sessionsObserved"] = _non_neg_int(raw.get("sessionsObserved"), 0)
    base["signalsCount"] = _non_neg_int(raw.get("signalsCount"), 0)
    base["explicitOverrides"] = _sanitize_overrides(raw.get("explicitOverrides"))

    raw_weak = raw.get("weakNodeIds")
    if isinstance(raw_weak, list):
        seen: set[str] = set()
        weak_clean: list[str] = []
        for item in raw_weak:
            if isinstance(item, str):
                node_id = item.strip()
                if node_id and node_id not in seen:
                    seen.add(node_id)
                    weak_clean.append(node_id[:80])
        base["weakNodeIds"] = weak_clean[-30:]

    raw_misc = raw.get("misconceptions")
    if isinstance(raw_misc, list):
        misc_clean: list[dict[str, str]] = []
        for item in raw_misc:
            if not isinstance(item, dict):
                continue
            topic = str(item.get("topic", "")).strip()[:80]
            note = str(item.get("note", "")).strip()[:160]
            if not topic and not note:
                continue
            ts = str(item.get("updatedAt", "")).strip()[:40] or _now_iso()
            misc_clean.append({"topic": topic or "Concept", "note": note, "updatedAt": ts})
        base["misconceptions"] = misc_clean[-20:]

    return base


def sanitize_session_state(raw: Any) -> dict[str, Any]:
    """Normalize arbitrary per-session learner state against defaults."""
    base = default_session_learner_state()
    if not isinstance(raw, dict):
        return base

    mom = raw.get("momentum")
    if isinstance(mom, str) and mom in VALID_MOMENTUM:
        base["momentum"] = mom

    for key in (
        "dontKnowStreak",
        "correctStreak",
        "highConfWrongCount",
        "sideQuestionsCount",
        "abortCount",
    ):
        base[key] = _non_neg_int(raw.get(key), 0)

    fb = raw.get("lastMicroFeedback")
    if isinstance(fb, str) and fb in VALID_MICRO_FEEDBACK:
        base["lastMicroFeedback"] = fb

    base["sessionOverrides"] = _sanitize_overrides(raw.get("sessionOverrides"))

    fp = raw.get("lastBriefFingerprint")
    if isinstance(fp, str):
        base["lastBriefFingerprint"] = fp.strip()[:64]

    label = raw.get("detectedLabel")
    if isinstance(label, str) and label.strip():
        base["detectedLabel"] = label.strip()[:64]

    return base


def extract_text_signals(text: str) -> dict[str, Any]:
    """Detect language, register, and explicit adaptation overrides without LLM calls."""
    sample = text.lower() if isinstance(text, str) else ""
    words = [w.strip(".,!?;:\"'()[]{}") for w in sample.split()]
    words = [w for w in words if w]

    id_hits = sum(1 for w in words if w in _ID_WORDS)
    en_hits = sum(1 for w in words if w in _EN_WORDS)

    detected_lang: str | None = None
    if id_hits >= 2 and en_hits >= 2:
        if id_hits >= en_hits * 3:
            detected_lang = "id"
        elif en_hits >= id_hits * 3:
            detected_lang = "en"
        else:
            detected_lang = "mixed"
    elif id_hits >= 1 and id_hits > en_hits:
        detected_lang = "id"
    elif en_hits >= 1 and en_hits > id_hits:
        detected_lang = "en"

    casual_hits = sum(1 for w in words if w in _CASUAL_ID_MARKERS or w in _CASUAL_EN_MARKERS)
    formal_hits = sum(1 for w in words if w in _FORMAL_ID_MARKERS or w in _FORMAL_EN_MARKERS)

    formality_target: float | None = None
    if casual_hits > formal_hits:
        formality_target = 0.2
    elif formal_hits > casual_hits:
        formality_target = 0.8

    explicit_overrides: dict[str, Any] = {}
    for pattern, updates in _OVERRIDE_RULES:
        if pattern.search(sample):
            explicit_overrides.update(updates)

    if "formality" in explicit_overrides:
        formality_target = float(explicit_overrides["formality"])

    return {
        "language": detected_lang,
        "formalityTarget": formality_target,
        "casualHits": casual_hits,
        "formalHits": formal_hits,
        "idHits": id_hits,
        "enHits": en_hits,
        "hasExplicitOverride": bool(explicit_overrides),
        "explicitOverrides": explicit_overrides,
    }


def _append_misconception(
    profile: dict[str, Any], topic: str, note: str
) -> None:
    clean_topic = (topic or "Concept").strip()[:80] or "Concept"
    clean_note = (note or "Observed misconception").strip()[:160]
    existing = [
        m for m in profile["misconceptions"]
        if not (m.get("topic") == clean_topic and m.get("note") == clean_note)
    ]
    existing.append({"topic": clean_topic, "note": clean_note, "updatedAt": _now_iso()})
    profile["misconceptions"] = existing[-20:]


def _effective_dimensions(
    profile: dict[str, Any], session_state: dict[str, Any] | None = None
) -> dict[str, Any]:
    dims = dict(profile["dimensions"])
    dims.update(profile.get("explicitOverrides", {}))
    if session_state is not None:
        dims.update(session_state.get("sessionOverrides", {}))
    return dims


def apply_text_signal(
    profile: dict[str, Any],
    session_state: dict[str, Any],
    text: str,
    *,
    is_side_chat: bool = False,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Update profile and session state from a learner message or thinking text."""
    p = sanitize_global_profile(profile)
    s = sanitize_session_state(session_state)
    signals = extract_text_signals(text)

    if signals["language"] in VALID_LANGUAGES:
        p["dimensions"]["language"] = signals["language"]

    if signals["formalityTarget"] is not None:
        alpha = 0.70 if "formality" in signals["explicitOverrides"] else 0.25
        p["dimensions"]["formality"] = _ema(
            p["dimensions"]["formality"], float(signals["formalityTarget"]), alpha
        )

    if signals["hasExplicitOverride"]:
        for key, val in signals["explicitOverrides"].items():
            p["explicitOverrides"][key] = val
            if isinstance(val, float):
                p["dimensions"][key] = _ema(p["dimensions"][key], val, 0.70)
            else:
                p["dimensions"][key] = val

    if is_side_chat:
        s["sideQuestionsCount"] += 1
        if s["sideQuestionsCount"] >= 2:
            p["dimensions"]["learningStyle"] = "intuitive-analogy"
            p["dimensions"]["jargonDensity"] = _ema(p["dimensions"]["jargonDensity"], 0.25, 0.25)

    p["signalsCount"] += 1
    p["confidenceScore"] = _bump_confidence(p["confidenceScore"])
    p["updatedAt"] = _now_iso()
    s["detectedLabel"] = format_tone_badge_label(p, s)
    return sanitize_global_profile(p), sanitize_session_state(s)


def apply_quiz_verdict_signal(
    profile: dict[str, Any],
    session_state: dict[str, Any],
    verdict: dict[str, Any],
    *,
    question: str = "",
    node_id: str = "",
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Update mastery, momentum, misconceptions, and streaks from a quiz verdict."""
    p = sanitize_global_profile(profile)
    s = sanitize_session_state(session_state)
    v = verdict if isinstance(verdict, dict) else {}

    raw_verdict = str(v.get("verdict", "")).strip().lower()
    dont_know = bool(v.get("dontKnow")) or raw_verdict == "dont_know"

    raw_conf = v.get("confidence")
    conf_num: float | None = None
    if not isinstance(raw_conf, bool) and isinstance(raw_conf, (int, float)) and math.isfinite(float(raw_conf)):
        conf_num = float(raw_conf)

    if dont_know:
        s["dontKnowStreak"] += 1
        s["correctStreak"] = 0
        p["dimensions"]["masteryLevel"] = _ema(p["dimensions"]["masteryLevel"], 0.15, 0.25)
        p["dimensions"]["jargonDensity"] = _ema(p["dimensions"]["jargonDensity"], 0.25, 0.25)
        if s["dontKnowStreak"] >= 2:
            s["momentum"] = "struggling"
    elif raw_verdict == "incorrect" and conf_num is not None and conf_num >= 75:
        s["highConfWrongCount"] += 1
        s["correctStreak"] = 0
        s["dontKnowStreak"] = 0
        p["dimensions"]["masteryLevel"] = _ema(p["dimensions"]["masteryLevel"], 0.25, 0.25)
        topic = (node_id or question or "Concept").strip()[:80] or "Concept"
        thinking_txt = str(v.get("thinking") or "").strip()
        note = thinking_txt or question.strip() or "High-confidence misconception"
        _append_misconception(p, topic, note)
        p["dimensions"]["feedbackStyle"] = "socratic"
        s["momentum"] = "struggling"
    elif raw_verdict == "correct" and conf_num is not None and conf_num >= 80:
        s["correctStreak"] += 1
        s["dontKnowStreak"] = 0
        p["dimensions"]["masteryLevel"] = _ema(p["dimensions"]["masteryLevel"], 0.85, 0.25)
        p["dimensions"]["jargonDensity"] = _ema(p["dimensions"]["jargonDensity"], 0.70, 0.20)
        s["momentum"] = "accelerating" if s["correctStreak"] >= 2 else "flowing"
    elif raw_verdict == "correct":
        s["correctStreak"] += 1
        s["dontKnowStreak"] = 0
        p["dimensions"]["masteryLevel"] = _ema(p["dimensions"]["masteryLevel"], 0.72, 0.20)
        if s["momentum"] == "struggling":
            s["momentum"] = "neutral"
        elif s["correctStreak"] >= 2:
            s["momentum"] = "flowing"
    elif raw_verdict == "incorrect":
        s["correctStreak"] = 0
        s["dontKnowStreak"] = 0
        p["dimensions"]["masteryLevel"] = _ema(p["dimensions"]["masteryLevel"], 0.30, 0.20)
        if s["momentum"] == "accelerating":
            s["momentum"] = "flowing"
    else:
        s["dontKnowStreak"] = 0

    p["signalsCount"] += 1
    p["confidenceScore"] = _bump_confidence(p["confidenceScore"])
    p["updatedAt"] = _now_iso()

    thinking = v.get("thinking")
    if isinstance(thinking, str) and thinking.strip():
        p, s = apply_text_signal(p, s, thinking)

    s["detectedLabel"] = format_tone_badge_label(p, s)
    return sanitize_global_profile(p), sanitize_session_state(s)


def apply_practice_grade_signal(
    profile: dict[str, Any],
    score: int,
    max_score: int,
    *,
    topic: str = "",
) -> dict[str, Any]:
    """Update global mastery level from a graded Practice submission."""
    del topic
    p = sanitize_global_profile(profile)
    ratio = max(0.0, min(1.0, float(score) / float(max(1, max_score))))
    p["dimensions"]["masteryLevel"] = _ema(p["dimensions"]["masteryLevel"], ratio, 0.25)
    p["signalsCount"] += 1
    p["confidenceScore"] = _bump_confidence(p["confidenceScore"])
    p["updatedAt"] = _now_iso()
    return sanitize_global_profile(p)


def apply_flashcard_review_signal(
    profile: dict[str, Any],
    rating: int,
    *,
    source_node_id: str | None = None,
) -> dict[str, Any]:
    """Update weak nodes and mastery level from spaced-repetition review rating (1-4)."""
    p = sanitize_global_profile(profile)
    node = (source_node_id or "").strip()

    if rating == 1:
        if node and node not in p["weakNodeIds"]:
            p["weakNodeIds"].append(node[:80])
            p["weakNodeIds"] = p["weakNodeIds"][-30:]
        p["dimensions"]["masteryLevel"] = _ema(p["dimensions"]["masteryLevel"], 0.25, 0.15)
    elif rating in (3, 4):
        if node:
            p["weakNodeIds"] = [nid for nid in p["weakNodeIds"] if nid != node]
        target = 0.78 if rating == 3 else 0.88
        p["dimensions"]["masteryLevel"] = _ema(p["dimensions"]["masteryLevel"], target, 0.15)

    p["signalsCount"] += 1
    p["confidenceScore"] = _bump_confidence(p["confidenceScore"])
    p["updatedAt"] = _now_iso()
    return sanitize_global_profile(p)


def apply_abort_signal(
    profile: dict[str, Any],
    session_state: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Record a mid-stream abort; tighten verbosity after repeated aborts."""
    p = sanitize_global_profile(profile)
    s = sanitize_session_state(session_state)

    s["abortCount"] += 1
    if s["abortCount"] >= 2:
        p["dimensions"]["verbosity"] = "concise"
        s["sessionOverrides"]["verbosity"] = "concise"

    p["signalsCount"] += 1
    p["updatedAt"] = _now_iso()
    s["detectedLabel"] = format_tone_badge_label(p, s)
    return sanitize_global_profile(p), sanitize_session_state(s)


def apply_micro_feedback(
    profile: dict[str, Any],
    session_state: dict[str, Any],
    feedback: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Apply explicit one-tap micro-feedback adjustment for the active session."""
    if feedback not in VALID_MICRO_FEEDBACK:
        raise ValueError(f"Invalid micro-feedback: {feedback!r}")

    p = sanitize_global_profile(profile)
    s = sanitize_session_state(session_state)
    s["lastMicroFeedback"] = feedback

    if feedback == "just_right":
        p["confidenceScore"] = _bump_confidence(p["confidenceScore"], rate=0.12)
        s["momentum"] = "flowing"
    elif feedback == "too_complex":
        p["dimensions"]["jargonDensity"] = _ema(p["dimensions"]["jargonDensity"], 0.15, 0.70)
        p["dimensions"]["learningStyle"] = "intuitive-analogy"
        p["dimensions"]["pacing"] = "slow"
        s["sessionOverrides"]["jargonDensity"] = p["dimensions"]["jargonDensity"]
        s["sessionOverrides"]["learningStyle"] = "intuitive-analogy"
        s["sessionOverrides"]["pacing"] = "slow"
    elif feedback == "too_long":
        p["dimensions"]["verbosity"] = "concise"
        s["sessionOverrides"]["verbosity"] = "concise"
    elif feedback == "faster":
        p["dimensions"]["pacing"] = "fast"
        p["dimensions"]["masteryLevel"] = _ema(p["dimensions"]["masteryLevel"], 0.75, 0.35)
        s["sessionOverrides"]["pacing"] = "fast"

    p["signalsCount"] += 1
    p["updatedAt"] = _now_iso()
    s["detectedLabel"] = format_tone_badge_label(p, s)
    return sanitize_global_profile(p), sanitize_session_state(s)


def apply_quick_preset(
    profile: dict[str, Any],
    session_state: dict[str, Any] | None,
    preset: str,
) -> tuple[dict[str, Any], dict[str, Any] | None]:
    """Apply a quick tone/pacing preset to session overrides or global explicitOverrides."""
    if preset not in VALID_PRESETS:
        raise ValueError(f"Invalid preset: {preset!r}")

    p = sanitize_global_profile(profile)
    s = sanitize_session_state(session_state) if session_state is not None else None

    if preset == "auto":
        p["explicitOverrides"] = {}
        if s is not None:
            s["sessionOverrides"] = {}
    else:
        mapped = _PRESET_MAP[preset]
        p["dimensions"].update(mapped)
        if s is not None:
            s["sessionOverrides"].update(mapped)
        else:
            p["explicitOverrides"].update(mapped)

    p["updatedAt"] = _now_iso()
    if s is not None:
        s["detectedLabel"] = format_tone_badge_label(p, s)
        s = sanitize_session_state(s)
    return sanitize_global_profile(p), s


def patch_profile(profile: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    """Validate and merge user-initiated profile edits."""
    p = sanitize_global_profile(profile)
    if not isinstance(patch, dict):
        return p

    if isinstance(patch.get("autoAdapt"), bool):
        p["autoAdapt"] = patch["autoAdapt"]

    raw_dims = patch.get("dimensions")
    if isinstance(raw_dims, dict):
        for key in _DEFAULT_DIMENSIONS:
            if key in raw_dims:
                p["dimensions"][key] = _sanitize_dimension_value(
                    key, raw_dims[key], p["dimensions"][key]
                )

    if "explicitOverrides" in patch and isinstance(patch["explicitOverrides"], dict):
        raw_ov = patch["explicitOverrides"]
        if not raw_ov:
            p["explicitOverrides"] = {}
        else:
            p["explicitOverrides"].update(_sanitize_overrides(raw_ov))

    p["updatedAt"] = _now_iso()
    return sanitize_global_profile(p)


def apply_learner_signal_tool(
    profile: dict[str, Any],
    session_state: dict[str, Any],
    payload: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Apply an optional agent-emitted `learner_signal` tool payload safely."""
    p = sanitize_global_profile(profile)
    s = sanitize_session_state(session_state)
    data = payload if isinstance(payload, dict) else {}

    style_val = data.get("learningStyle") or data.get("style")
    if isinstance(style_val, str) and style_val in VALID_LEARNING_STYLES:
        p["dimensions"]["learningStyle"] = style_val

    for enum_key in ("pacing", "verbosity", "feedbackStyle", "language"):
        val = data.get(enum_key)
        if isinstance(val, str) and val in _ENUM_DIMENSIONS[enum_key]:
            p["dimensions"][enum_key] = val

    for float_key in _FLOAT_DIMENSIONS:
        val = data.get(float_key)
        if not isinstance(val, bool) and isinstance(val, (int, float)) and math.isfinite(float(val)):
            p["dimensions"][float_key] = _ema(
                p["dimensions"][float_key], _clamp_float(val, p["dimensions"][float_key]), 0.50
            )

    note_val = data.get("misconception") or data.get("note")
    if isinstance(note_val, str) and note_val.strip():
        topic_val = str(data.get("topic") or "Observed signal").strip()
        _append_misconception(p, topic_val, note_val)

    p["signalsCount"] += 1
    p["confidenceScore"] = _bump_confidence(p["confidenceScore"])
    p["updatedAt"] = _now_iso()
    s["detectedLabel"] = format_tone_badge_label(p, s)
    return sanitize_global_profile(p), sanitize_session_state(s)


def format_tone_badge_label(
    profile: dict[str, Any],
    session_state: dict[str, Any] | None = None,
    tone_style: str = "auto",
) -> str:
    """Build a compact UI badge label such as 'ID Santai · Cepat' or 'Auto · Balanced'."""
    p = sanitize_global_profile(profile)
    s = sanitize_session_state(session_state) if session_state is not None else None
    dims = _effective_dimensions(p, s)

    if tone_style == "casual":
        dims["formality"] = 0.2
    elif tone_style == "concise":
        dims["verbosity"] = "concise"
    elif tone_style == "technical":
        dims["jargonDensity"] = 0.8
        dims["learningStyle"] = "first-principles"

    lang = dims["language"]
    lang_tag = {"id": "ID", "en": "EN", "mixed": "ID/EN", "auto": "Auto"}.get(lang, "Auto")
    is_id = lang in ("id", "mixed")

    if dims["jargonDensity"] >= 0.72 or dims["learningStyle"] == "first-principles":
        reg_tag = "Technical"
    elif dims["formality"] <= 0.32:
        reg_tag = "Santai" if is_id else "Casual"
    elif dims["formality"] >= 0.70:
        reg_tag = "Formal"
    elif dims["learningStyle"] == "intuitive-analogy":
        reg_tag = "Analogy"
    elif dims["learningStyle"] == "code-first":
        reg_tag = "Code-First"
    elif dims["learningStyle"] == "example-first":
        reg_tag = "Examples"
    else:
        reg_tag = ""

    if dims["pacing"] == "fast":
        pace_tag = "Cepat" if is_id else "Fast"
    elif dims["pacing"] == "slow":
        pace_tag = "Pelan" if is_id else "Slow"
    elif dims["verbosity"] == "concise":
        pace_tag = "Ringkas" if is_id else "Concise"
    elif dims["verbosity"] == "detailed":
        pace_tag = "Detail" if is_id else "Detailed"
    else:
        pace_tag = ""

    if reg_tag and pace_tag:
        return f"{lang_tag} {reg_tag} · {pace_tag}"
    if reg_tag:
        return f"{lang_tag} · {reg_tag}"
    if pace_tag:
        return f"{lang_tag} · {pace_tag}"
    return f"{lang_tag} · Balanced"


def render_adaptation_brief(
    profile: dict[str, Any],
    session_state: dict[str, Any] | None = None,
    *,
    tone_style: str = "auto",
    messages: list[dict[str, Any]] | None = None,
) -> tuple[str, str]:
    """Render a <=480-char prompt adaptation brief and its 12-char SHA1 fingerprint."""
    p = sanitize_global_profile(profile)
    s = sanitize_session_state(session_state) if session_state is not None else None
    has_overrides = bool(p["explicitOverrides"]) or bool(s and s["sessionOverrides"]) or (tone_style != "auto")

    if not p["autoAdapt"] and not has_overrides:
        brief = detect_language_and_tone_brief(messages or [], tone_style=tone_style)
        fp = hashlib.sha1(brief.encode("utf-8")).hexdigest()[:12]
        return brief, fp

    dims = _effective_dimensions(p, s)
    if tone_style != "auto" and not (s and s["sessionOverrides"]):
        if tone_style == "casual":
            dims["formality"] = 0.2
        elif tone_style == "concise":
            dims["verbosity"] = "concise"
        elif tone_style == "technical":
            dims["jargonDensity"] = 0.8
            dims["learningStyle"] = "first-principles"
        elif tone_style == "neutral":
            dims["formality"] = 0.5
            dims["verbosity"] = "balanced"

    lang_desc = {
        "id": "Indonesian",
        "en": "English",
        "mixed": "Indonesian/English mixed",
        "auto": "match learner's latest message",
    }.get(dims["language"], "match learner's latest message")

    formality = float(dims["formality"])
    reg_desc = "casual-warm" if formality <= 0.35 else ("formal-precise" if formality >= 0.70 else "clear-natural")

    jargon = float(dims["jargonDensity"])
    jargon_desc = "low" if jargon <= 0.33 else ("high" if jargon >= 0.67 else "medium")

    parts = [
        f"Lang:{lang_desc}",
        f"Reg:{reg_desc}",
        f"Style:{dims['learningStyle']}",
        f"Pace:{dims['pacing']}",
        f"Len:{dims['verbosity']}",
        f"Jargon:{jargon_desc}",
        f"Fb:{dims['feedbackStyle']}",
    ]
    if s is not None and s["momentum"] != "neutral":
        parts.append(f"Mom:{s['momentum']}")

    base_brief = "[LEARNER ADAPTATION BRIEF] " + "; ".join(parts) + "."

    notes: list[str] = []
    if p["weakNodeIds"]:
        notes.append("Weak:" + ",".join(p["weakNodeIds"][-2:]))
    if p["misconceptions"]:
        latest_topic = str(p["misconceptions"][-1].get("topic", "")).strip()[:36]
        if latest_topic:
            notes.append("Watch:" + latest_topic)

    brief = base_brief
    if notes:
        candidate = f"{base_brief[:-1]}; {'; '.join(notes)}."
        if len(candidate) <= 480:
            brief = candidate

    if len(brief) > 480:
        brief = brief[:477].rstrip() + "..."

    fp = hashlib.sha1(brief.encode("utf-8")).hexdigest()[:12]
    return brief, fp
