"""Thread-safe JSON & append-only JSONL filesystem stores under data/."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import threading
from typing import Any

from core.graph import cascade_delete, fold_chains, fold_nodes
from core.learner_profile import default_global_profile, sanitize_global_profile
from core.seed_data import build_seed_bundle
from core.settings import (
    DEFAULT_RENDER_SETTINGS,
    resolve_settings,
    sanitize_render_settings,
    sanitize_user_settings,
)


def default_data_dir() -> Path:
    import sys
    env_dir = os.environ.get("LH_DATA_DIR", "").strip()
    if env_dir:
        return Path(env_dir)
    if getattr(sys, "frozen", False):
        appdata = os.environ.get("APPDATA", "").strip()
        base = Path(appdata) / "LearnHarness" if appdata else Path(sys.executable).resolve().parent
        return base / "data"
    return Path(__file__).resolve().parent.parent / "data"


class AppStorage:
    """Single owner of data/ persistence (chats, graph ledgers, practice, settings)."""

    def __init__(self, data_dir: Path | None = None, seed_if_empty: bool = True) -> None:
        self.root = data_dir or default_data_dir()
        self.chats_dir = self.root / "chats"
        self.graph_dir = self.root / "graph"
        self.practice_dir = self.root / "practice"
        self.flashcards_dir = self.root / "flashcards"
        self.flashcards_file = self.flashcards_dir / "cards.json"
        self.settings_file = self.root / "settings.json"
        self.render_settings_file = self.root / "render-settings.json"
        self.learner_profile_file = self.root / "learner-profile.json"

        self.nodes_file = self.graph_dir / "nodes.jsonl"
        self.chains_file = self.graph_dir / "chains.jsonl"
        self.coverage_file = self.graph_dir / "coverage.jsonl"
        self.positions_file = self.graph_dir / "positions.json"
        self.sources_file = self.graph_dir / "sources.json"

        self._lock = threading.RLock()
        self._file_cache: dict[str, tuple[int, int, Any]] = {}
        self._ensure_dirs()
        if seed_if_empty:
            self._maybe_seed()

    def _ensure_dirs(self) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        self.chats_dir.mkdir(parents=True, exist_ok=True)
        self.graph_dir.mkdir(parents=True, exist_ok=True)
        self.practice_dir.mkdir(parents=True, exist_ok=True)
        self.flashcards_dir.mkdir(parents=True, exist_ok=True)

    def _invalidate_cache(self, path: Path) -> None:
        self._file_cache.pop(str(path), None)

    def _read_json(self, path: Path, default: Any = None) -> Any:
        if not path.exists():
            self._invalidate_cache(path)
            return deepcopy(default)
        try:
            st = path.stat()
            key = str(path)
            cached = self._file_cache.get(key)
            if cached is not None and cached[0] == st.st_mtime_ns and cached[1] == st.st_size:
                return deepcopy(cached[2])
            data = json.loads(path.read_text(encoding="utf-8"))
            self._file_cache[key] = (st.st_mtime_ns, st.st_size, data)
            return deepcopy(data)
        except Exception:
            return deepcopy(default)

    def _write_json_atomic(self, path: Path, payload: Any) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, path)
        try:
            st = path.stat()
            self._file_cache[str(path)] = (st.st_mtime_ns, st.st_size, deepcopy(payload))
        except Exception:
            self._invalidate_cache(path)

    def _read_jsonl(self, path: Path) -> list[dict[str, Any]]:
        if not path.exists():
            self._invalidate_cache(path)
            return []
        try:
            st = path.stat()
            key = str(path)
            cached = self._file_cache.get(key)
            if cached is not None and cached[0] == st.st_mtime_ns and cached[1] == st.st_size:
                return deepcopy(cached[2])
        except Exception:
            st = None
        rows: list[dict[str, Any]] = []
        for raw_line in path.read_text(encoding="utf-8", errors="replace").splitlines():
            line = raw_line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
                if isinstance(obj, dict):
                    rows.append(obj)
            except Exception:
                continue
        if st is not None:
            self._file_cache[str(path)] = (st.st_mtime_ns, st.st_size, rows)
        return deepcopy(rows)

    def _append_jsonl(self, path: Path, lines: list[dict[str, Any]]) -> None:
        if not lines:
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8") as fh:
            for item in lines:
                fh.write(json.dumps(item, ensure_ascii=False) + "\n")
        self._invalidate_cache(path)

    def _rewrite_jsonl_atomic(self, path: Path, lines: list[dict[str, Any]]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(path.suffix + ".tmp")
        with tmp.open("w", encoding="utf-8") as fh:
            for item in lines:
                fh.write(json.dumps(item, ensure_ascii=False) + "\n")
        os.replace(tmp, path)
        self._invalidate_cache(path)

    def _maybe_seed(self) -> None:
        with self._lock:
            has_chats = any(self.chats_dir.glob("*.json"))
            has_nodes = self.nodes_file.exists() and self.nodes_file.stat().st_size > 0
            if has_chats or has_nodes:
                return
            bundle = build_seed_bundle()
            for chat in bundle["chats"]:
                self.save_chat(chat)
            self._rewrite_jsonl_atomic(self.nodes_file, bundle["nodes"])
            self._rewrite_jsonl_atomic(self.chains_file, bundle["chains"])
            self._write_json_atomic(self.positions_file, bundle["positions"])

    # ─── Settings ─────────────────────────────────────────────────────────────

    def read_raw_settings(self) -> dict[str, Any] | None:
        with self._lock:
            raw = self._read_json(self.settings_file, default=None)
            return sanitize_user_settings(raw) if raw is not None else None

    def get_resolved_settings(self) -> dict[str, Any]:
        return resolve_settings(self.read_raw_settings())

    def save_settings(self, record: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            clean = sanitize_user_settings(record) or {"version": 1}
            self._write_json_atomic(self.settings_file, clean)
            return resolve_settings(clean)

    def get_render_settings(self) -> dict[str, Any]:
        with self._lock:
            raw = self._read_json(self.render_settings_file, default=DEFAULT_RENDER_SETTINGS)
            return sanitize_render_settings(raw)

    def save_render_settings(self, raw: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            clean = sanitize_render_settings(raw)
            self._write_json_atomic(self.render_settings_file, clean)
            return clean

    # ─── Adaptive Learner Profile ─────────────────────────────────────────────

    def get_learner_profile(self) -> dict[str, Any]:
        with self._lock:
            raw = self._read_json(self.learner_profile_file, default=None)
            return sanitize_global_profile(raw)

    def save_learner_profile(self, profile: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            clean = sanitize_global_profile(profile)
            if not isinstance(profile, dict) or not str(profile.get("updatedAt") or "").strip():
                clean["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            self._write_json_atomic(self.learner_profile_file, clean)
            return clean

    def reset_learner_profile(self) -> dict[str, Any]:
        with self._lock:
            fresh = default_global_profile()
            self._write_json_atomic(self.learner_profile_file, fresh)
            return fresh

    # ─── Chats ────────────────────────────────────────────────────────────────

    def list_chats(self) -> list[dict[str, Any]]:
        with self._lock:
            items: list[dict[str, Any]] = []
            for p in self.chats_dir.glob("*.json"):
                obj = self._read_json(p)
                if isinstance(obj, dict) and obj.get("id"):
                    items.append(obj)
            items.sort(key=lambda c: str(c.get("updatedAt", c.get("createdAt", ""))), reverse=True)
            return items

    def get_chat(self, chat_id: str) -> dict[str, Any] | None:
        with self._lock:
            p = self.chats_dir / f"{chat_id}.json"
            obj = self._read_json(p)
            return obj if isinstance(obj, dict) else None

    def save_chat(self, chat: dict[str, Any]) -> None:
        with self._lock:
            cid = str(chat["id"])
            self._write_json_atomic(self.chats_dir / f"{cid}.json", chat)

    def rename_chat(self, chat_id: str, new_title: str) -> bool:
        clean_title = new_title.strip()
        if not clean_title:
            return False
        with self._lock:
            chat = self.get_chat(chat_id)
            if not chat:
                return False
            chat["title"] = clean_title[:80]
            chat["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            self.save_chat(chat)
            return True

    def delete_chat(self, chat_id: str) -> bool:
        with self._lock:
            p = self.chats_dir / f"{chat_id}.json"
            deleted = False
            if p.exists():
                p.unlink()
                self._invalidate_cache(p)
                deleted = True
            if self.coverage_file.exists():
                rows = self._read_jsonl(self.coverage_file)
                kept = [r for r in rows if r.get("chatId") != chat_id]
                if len(kept) != len(rows):
                    self._rewrite_jsonl_atomic(self.coverage_file, kept)
            return deleted

    # ─── Graph Ledgers ────────────────────────────────────────────────────────

    def get_nodes(self) -> list[dict[str, Any]]:
        with self._lock:
            return list(fold_nodes(self._read_jsonl(self.nodes_file)).values())

    def get_chains(self) -> list[dict[str, Any]]:
        with self._lock:
            return list(fold_chains(self._read_jsonl(self.chains_file)).values())

    def get_coverage(self) -> list[dict[str, Any]]:
        with self._lock:
            return self._read_jsonl(self.coverage_file)

    def append_graph_delta(
        self,
        new_node_lines: list[dict[str, Any]],
        simplified_chains: list[dict[str, Any]],
        coverage_entries: list[dict[str, Any]] | None = None,
    ) -> None:
        with self._lock:
            self._append_jsonl(self.nodes_file, new_node_lines)
            self._rewrite_jsonl_atomic(self.chains_file, simplified_chains)
            if coverage_entries:
                self._append_jsonl(self.coverage_file, coverage_entries)

    def delete_graph_target(self, target_id: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        with self._lock:
            nodes = self.get_nodes()
            chains = self.get_chains()
            kept_nodes, kept_chains = cascade_delete(target_id, nodes, chains)
            self._rewrite_jsonl_atomic(self.nodes_file, kept_nodes)
            self._rewrite_jsonl_atomic(self.chains_file, kept_chains)
            pos = self.get_positions()
            valid_ids = {n["id"] for n in kept_nodes} | {c["id"] for c in kept_chains}
            pruned_pos = {k: v for k, v in pos.items() if k in valid_ids}
            self.save_positions(pruned_pos)
            return kept_nodes, kept_chains

    def get_positions(self) -> dict[str, dict[str, float]]:
        with self._lock:
            raw = self._read_json(self.positions_file, default={})
            if not isinstance(raw, dict):
                return {}
            out: dict[str, dict[str, float]] = {}
            for k, v in raw.items():
                if isinstance(v, dict) and isinstance(v.get("x"), (int, float)) and isinstance(v.get("y"), (int, float)):
                    out[str(k)] = {"x": float(v["x"]), "y": float(v["y"])}
            return out

    def save_positions(self, positions: dict[str, dict[str, float]]) -> None:
        with self._lock:
            self._write_json_atomic(self.positions_file, positions)

    def get_sources(self) -> dict[str, dict[str, Any]]:
        with self._lock:
            raw = self._read_json(self.sources_file, default={})
            return raw if isinstance(raw, dict) else {}

    def save_source(self, source_id: str, meta: dict[str, Any]) -> None:
        with self._lock:
            sources = self.get_sources()
            sources[source_id] = meta
            self._write_json_atomic(self.sources_file, sources)

    def source_titles_map(self) -> dict[str, str]:
        titles: dict[str, str] = {}
        for c in self.list_chats():
            titles[str(c["id"])] = str(c.get("title", c["id"]))
        for sid, meta in self.get_sources().items():
            titles[sid] = str(meta.get("title", sid))
        return titles

    # ─── Practice Sets ────────────────────────────────────────────────────────

    def list_practice_sets(self) -> list[dict[str, Any]]:
        with self._lock:
            items: list[dict[str, Any]] = []
            for p in self.practice_dir.glob("*.json"):
                obj = self._read_json(p)
                if isinstance(obj, dict) and obj.get("id"):
                    items.append(obj)
            items.sort(key=lambda s: str(s.get("createdAt", "")), reverse=True)
            return items

    def get_practice_set(self, set_id: str) -> dict[str, Any] | None:
        with self._lock:
            obj = self._read_json(self.practice_dir / f"{set_id}.json")
            return obj if isinstance(obj, dict) else None

    def save_practice_set(self, pset: dict[str, Any]) -> None:
        with self._lock:
            self._write_json_atomic(self.practice_dir / f"{pset['id']}.json", pset)

    # ─── Folders & Flashcards (v0.7.0 Parity) ────────────────────────────────

    def list_folders(self) -> list[str]:
        with self._lock:
            folders = {
                str(c.get("folder") or "").strip()
                for c in self.list_chats()
                if str(c.get("folder") or "").strip()
            }
            return sorted(folders, key=str.lower)

    def list_flashcards(self) -> list[dict[str, Any]]:
        with self._lock:
            raw = self._read_json(self.flashcards_file, default=[])
            return [c for c in raw if isinstance(c, dict) and c.get("id")] if isinstance(raw, list) else []

    def get_flashcard(self, card_id: str) -> dict[str, Any] | None:
        with self._lock:
            for c in self.list_flashcards():
                if str(c.get("id")) == card_id:
                    return c
            return None

    def save_flashcards(self, cards: list[dict[str, Any]]) -> list[dict[str, Any]]:
        with self._lock:
            self._write_json_atomic(self.flashcards_file, cards)
            return cards

    def upsert_flashcard(self, card: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            cards = self.list_flashcards()
            cid = str(card.get("id") or "")
            replaced = False
            for idx, existing in enumerate(cards):
                if str(existing.get("id")) == cid:
                    cards[idx] = card
                    replaced = True
                    break
            if not replaced:
                cards.append(card)
            self._write_json_atomic(self.flashcards_file, cards)
            return card

    def delete_flashcard(self, card_id: str) -> bool:
        with self._lock:
            cards = self.list_flashcards()
            kept = [c for c in cards if str(c.get("id")) != card_id]
            if len(kept) == len(cards):
                return False
            self._write_json_atomic(self.flashcards_file, kept)
            return True
