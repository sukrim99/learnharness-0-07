"""Pure-Python FSRS-6 Spaced Repetition Flashcards core plugin engine (zero LLM calls on review)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import math
import os
from typing import Any

# Standard FSRS-6 parameter vector (21 weights, w[20] = decay factor)
FSRS6_WEIGHTS: tuple[float, ...] = (
    0.212, 1.2931, 2.3065, 8.2956,
    6.4133, 0.8334, 3.0194, 0.001,
    1.8722, 0.1666, 0.796, 1.4835,
    0.0614, 0.2629, 1.6483, 0.6014,
    1.8729, 0.5425, 0.0912, 0.0658,
    0.1542,
)

REQUESTED_RETENTION = 0.9
MAX_INTERVAL_DAYS = 36500

RATING_AGAIN = 1
RATING_HARD = 2
RATING_GOOD = 3
RATING_EASY = 4
VALID_RATINGS = (RATING_AGAIN, RATING_HARD, RATING_GOOD, RATING_EASY)


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse_iso(raw: str | None) -> datetime:
    if not raw:
        return _now_utc()
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00")).astimezone(timezone.utc)
    except Exception:
        return _now_utc()


def new_card_id() -> str:
    return f"fc_{os.urandom(6).hex()}"


def _clamp_d(d: float) -> float:
    return min(10.0, max(1.0, d))


def _init_stability(rating: int, w: tuple[float, ...] = FSRS6_WEIGHTS) -> float:
    return max(0.1, w[rating - 1])


def _init_difficulty(rating: int, w: tuple[float, ...] = FSRS6_WEIGHTS) -> float:
    d0 = w[4] - math.exp(w[5] * (rating - 1)) + 1.0
    return _clamp_d(d0)


def retrievability(elapsed_days: float, stability: float, w: tuple[float, ...] = FSRS6_WEIGHTS) -> float:
    """Power-law forgetting curve R(t, S) in FSRS-6."""
    if stability <= 0 or elapsed_days <= 0:
        return 1.0
    decay = -w[20]
    factor = 0.9 ** (1.0 / decay) - 1.0
    return (1.0 + factor * elapsed_days / stability) ** decay


def next_interval_days(stability: float, retention: float = REQUESTED_RETENTION, w: tuple[float, ...] = FSRS6_WEIGHTS) -> int:
    """Compute optimal interval in days for target retention."""
    decay = -w[20]
    factor = 0.9 ** (1.0 / decay) - 1.0
    ivl = (stability / factor) * (retention ** (1.0 / decay) - 1.0)
    return max(1, min(MAX_INTERVAL_DAYS, int(round(ivl))))


def schedule_fsrs6(
    card: dict[str, Any],
    rating: int,
    now: datetime | None = None,
    w: tuple[float, ...] = FSRS6_WEIGHTS,
) -> dict[str, Any]:
    """
    Apply one FSRS-6 review step and return an updated card copy.
    Ratings: 1=Again, 2=Hard, 3=Good, 4=Easy.
    """
    if rating not in VALID_RATINGS:
        raise ValueError(f"Invalid rating {rating}; expected one of {VALID_RATINGS}")

    ts = now or _now_utc()
    out = dict(card)
    state = str(out.get("state") or "new")
    reps = int(out.get("reps") or 0)
    lapses = int(out.get("lapses") or 0)
    stability = float(out.get("stability") or 0.0)
    difficulty = float(out.get("difficulty") or 0.0)

    if state == "new" or stability <= 0.0:
        s_new = _init_stability(rating, w)
        d_new = _init_difficulty(rating, w)
        if rating == RATING_AGAIN:
            next_state = "learning"
            due_dt = ts + timedelta(minutes=1)
            ivl_days = 0
        elif rating == RATING_HARD:
            next_state = "learning"
            due_dt = ts + timedelta(minutes=10)
            ivl_days = 0
        else:
            next_state = "review"
            ivl_days = next_interval_days(s_new, REQUESTED_RETENTION, w)
            due_dt = ts + timedelta(days=ivl_days)
    else:
        last_review = _parse_iso(out.get("lastReview"))
        elapsed_days = max(0.0, (ts - last_review).total_seconds() / 86400.0)
        r = retrievability(elapsed_days, stability, w)

        # Mean-reversion difficulty update
        d0_easy = _init_difficulty(RATING_EASY, w)
        delta_d = -w[6] * (rating - 3)
        d_next = difficulty + delta_d * ((10.0 - difficulty) / 9.0)
        d_new = _clamp_d(w[7] * d0_easy + (1.0 - w[7]) * d_next)

        if rating == RATING_AGAIN:
            lapses += 1
            s_new = max(
                0.1,
                w[11]
                * (d_new ** (-w[12]))
                * (((stability + 1.0) ** w[13]) - 1.0)
                * math.exp(w[14] * (1.0 - r)),
            )
            next_state = "relearning"
            ivl_days = 0
            due_dt = ts + timedelta(minutes=10)
        else:
            hard_penalty = w[15] if rating == RATING_HARD else 1.0
            easy_bonus = w[16] if rating == RATING_EASY else 1.0
            s_inc = (
                math.exp(w[8])
                * (11.0 - d_new)
                * (stability ** (-w[9]))
                * (math.exp(w[10] * (1.0 - r)) - 1.0)
                * hard_penalty
                * easy_bonus
            )
            s_new = max(0.1, stability * (1.0 + s_inc))
            next_state = "review"
            ivl_days = next_interval_days(s_new, REQUESTED_RETENTION, w)
            due_dt = ts + timedelta(days=ivl_days)

    out["state"] = next_state
    out["stability"] = round(s_new, 4)
    out["difficulty"] = round(d_new, 4)
    out["reps"] = reps + 1
    out["lapses"] = lapses
    out["intervalDays"] = ivl_days
    out["lastReview"] = _iso(ts)
    out["due"] = _iso(due_dt)
    return out


def preview_intervals(card: dict[str, Any], now: datetime | None = None) -> dict[int, str]:
    """Return human-readable next-interval labels for ratings 1..4."""
    ts = now or _now_utc()
    out: dict[int, str] = {}
    for r in VALID_RATINGS:
        nxt = schedule_fsrs6(card, r, now=ts)
        days = int(nxt.get("intervalDays") or 0)
        if days <= 0:
            due = _parse_iso(nxt.get("due"))
            mins = max(1, int(round((due - ts).total_seconds() / 60.0)))
            out[r] = f"{mins}m"
        elif days < 30:
            out[r] = f"{days}d"
        elif days < 365:
            out[r] = f"{round(days / 30.0, 1)}mo"
        else:
            out[r] = f"{round(days / 365.0, 1)}y"
    return out


def is_card_due(card: dict[str, Any], now: datetime | None = None) -> bool:
    ts = now or _now_utc()
    if str(card.get("state") or "new") == "new":
        return True
    return _parse_iso(card.get("due")) <= ts


def create_flashcard(
    front: str,
    back: str,
    source_node_id: str | None = None,
    deck: str = "General",
    tags: list[str] | None = None,
) -> dict[str, Any]:
    now_str = _iso(_now_utc())
    return {
        "id": new_card_id(),
        "front": front.strip(),
        "back": back.strip(),
        "deck": (deck or "General").strip()[:64],
        "sourceNodeId": source_node_id,
        "tags": [str(t).strip() for t in (tags or []) if str(t).strip()][:8],
        "state": "new",
        "stability": 0.0,
        "difficulty": 0.0,
        "reps": 0,
        "lapses": 0,
        "intervalDays": 0,
        "createdAt": now_str,
        "lastReview": None,
        "due": now_str,
    }


def build_cards_from_nodes(
    nodes: list[dict[str, Any]],
    existing_cards: list[dict[str, Any]],
    source_titles: dict[str, str] | None = None,
    limit: int = 12,
) -> list[dict[str, Any]]:
    """Deterministically generate starter flashcards for graph nodes that lack cards."""
    covered_nodes = {str(c.get("sourceNodeId") or "") for c in existing_cards if c.get("sourceNodeId")}
    titles = source_titles or {}
    created: list[dict[str, Any]] = []
    for node in nodes:
        nid = str(node.get("id") or "")
        if not nid or nid in covered_nodes:
            continue
        name = str(node.get("name") or "").strip()
        stmt = str(node.get("statement") or "").strip()
        if not name or not stmt:
            continue
        prov = node.get("provenance") or []
        chat_id = str(prov[0].get("chatId") or "") if prov and isinstance(prov[0], dict) else ""
        deck = titles.get(chat_id) or "Knowledge Graph"
        card = create_flashcard(
            front=f"Explain the core proposition behind: **{name}**",
            back=stmt,
            source_node_id=nid,
            deck=deck,
            tags=[deck],
        )
        created.append(card)
        if len(created) >= max(1, limit):
            break
    return created
