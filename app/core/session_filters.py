"""Pure-Python session filtering helpers (headless, zero UI dependency)."""

from __future__ import annotations

from typing import Any


def matches_session_filter(
    chat_or_kind: dict[str, Any] | str,
    mode_filter: str = "all",
    query: str = "",
    folder_filter: str = "",
) -> bool:
    """
    Return True if a chat session (or legacy kind string) matches mode, search query,
    and optional folder filter.
    """
    if isinstance(chat_or_kind, str):
        kind = chat_or_kind.lower()
        chat: dict[str, Any] = {"kind": kind, "title": "", "folder": "", "messages": []}
    else:
        chat = chat_or_kind
        kind = str(chat.get("kind") or "teach").lower()

    mf = (mode_filter or "all").lower()
    if mf in ("teach", "teaching") and kind != "teach":
        return False
    if mf == "practice" and kind != "practice":
        return False

    ff = (folder_filter or "").strip()
    if ff:
        chat_folder = str(chat.get("folder") or "").strip()
        if ff == "__unfiled__":
            if chat_folder:
                return False
        elif chat_folder.lower() != ff.lower():
            return False

    q = (query or "").strip().lower()
    if not q:
        return True

    title = str(chat.get("title") or "").lower()
    folder = str(chat.get("folder") or "").lower()
    if q in title or (folder and q in folder):
        return True

    for msg in chat.get("messages") or []:
        for part in msg.get("parts") or []:
            if part.get("type") == "text" and q in str(part.get("text") or "").lower():
                return True
    return False
