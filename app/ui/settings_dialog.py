"""Settings modal: Antigravity CLI subscription, model slots, CodeGraph, Knowledge Graph, Appearance."""

from __future__ import annotations

import threading
import tkinter as tk
from tkinter import filedialog, ttk
from typing import Any, Callable

from core.settings import (
    ARROW_LENGTH_LADDER,
    EDGE_WIDTH_LADDER,
    LABEL_ZOOM_LADDER,
    NODE_SIZE_LADDER,
    REGION_BLUR_LADDER,
    REGION_EDGE_ALPHA_LADDER,
)
from engine import agy_client, codegraph_bridge
from ui.theme import (
    ACCENT,
    AMBER,
    BG,
    BORDER,
    BORDER_SUBTLE,
    CARD,
    CARD_DARK,
    FG,
    MUTED,
    SUCCESS,
    ThemeFonts,
    apply_dark_titlebar,
    bind_mousewheel_scoped,
)


class SettingsDialog(tk.Toplevel):
    def __init__(
        self,
        parent: tk.Misc,
        fonts: ThemeFonts,
        resolved_settings: dict[str, Any],
        render_settings: dict[str, Any],
        available_models: list[dict[str, str]],
        usage_rows: list[dict[str, str]],
        on_save: Callable[[dict[str, Any], dict[str, Any]], None],
        on_models_refreshed: Callable[[list[dict[str, str]], list[dict[str, str]]], None] | None = None,
    ) -> None:
        super().__init__(parent)
        self.title("Settings — LearnHarness")
        self.configure(bg=BG)
        self.geometry("760x660")
        self.minsize(640, 520)
        self.fonts = fonts
        self.resolved = resolved_settings
        self.render = render_settings
        self.models = available_models
        self.usage_rows = usage_rows
        self.on_save = on_save
        self.on_models_refreshed = on_models_refreshed
        self.slot_combos: list[ttk.Combobox] = []

        self._build_ui()
        apply_dark_titlebar(self)
        self.bind("<Escape>", lambda _e: self.destroy())

    def _build_ui(self) -> None:
        wrap = tk.Frame(self, bg=BG)
        wrap.pack(fill="both", expand=True, padx=18, pady=14)

        canvas = tk.Canvas(wrap, bg=BG, highlightthickness=0)
        vsb = ttk.Scrollbar(wrap, orient="vertical", command=canvas.yview, style="Vertical.TScrollbar")
        body = tk.Frame(canvas, bg=BG)
        body.bind("<Configure>", lambda _e: canvas.configure(scrollregion=canvas.bbox("all")))
        win_id = canvas.create_window((0, 0), window=body, anchor="nw")
        canvas.bind("<Configure>", lambda e: canvas.itemconfigure(win_id, width=e.width))
        canvas.configure(yscrollcommand=vsb.set)
        canvas.pack(side="left", fill="both", expand=True)
        vsb.pack(side="right", fill="y")
        bind_mousewheel_scoped(wrap, canvas)

        # 1. Antigravity CLI Subscription Engine
        sec1 = self._section(body, "Antigravity CLI Engine (Local Subscription)")
        agy_bin = agy_client.find_agy_binary() or "Not found"
        tk.Label(sec1, text=f"CLI Binary: {agy_bin}", bg=CARD, fg=SUCCESS if agy_bin != "Not found" else AMBER, font=self.fonts.ui_xs, anchor="w").pack(fill="x", pady=(0, 6))

        self.usage_box = tk.Frame(sec1, bg=CARD_DARK, padx=10, pady=8)
        self.usage_box.pack(fill="x", pady=(0, 8))
        self._render_usage_rows()

        ref_row = tk.Frame(sec1, bg=CARD)
        ref_row.pack(fill="x")
        self.refresh_btn = tk.Button(
            ref_row,
            text="Refresh Models & Quota (agy)",
            bg=ACCENT,
            fg=FG,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=10,
            pady=4,
            cursor="hand2",
            command=self._refresh_agy,
        )
        self.refresh_btn.pack(side="left")
        self.refresh_status_lbl = tk.Label(ref_row, text="", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, padx=10)
        self.refresh_status_lbl.pack(side="left")

        # 2. Model Slots
        sec2 = self._section(body, "Model Slots (Strong / Cheap / Vision)")
        model_ids = [m["id"] for m in self.models]
        efforts = ["low", "medium", "high", "xhigh", "max"]
        self.slot_vars: dict[str, tuple[tk.StringVar, tk.StringVar]] = {}

        for slot, desc in (
            ("strong", "Prober & Teacher"),
            ("cheap", "Extractor, Auditor & Practice Grader"),
            ("vision", "Visual & PDF inspection"),
        ):
            row = tk.Frame(sec2, bg=CARD)
            row.pack(fill="x", pady=4)
            tk.Label(row, text=f"{slot.upper()} ({desc})", bg=CARD, fg=FG, font=self.fonts.ui_xs, width=32, anchor="w").pack(side="left")
            cur_slot = (self.resolved.get("models") or {}).get(slot, {})
            cur_mid = (cur_slot.get("model") or {}).get("id") or (model_ids[0] if model_ids else "gemini-4-neon-high")
            cur_eff = cur_slot.get("thinkingLevel") or "medium"
            mv = tk.StringVar(value=cur_mid)
            ev = tk.StringVar(value=cur_eff if cur_eff in efforts else "medium")
            m_combo = ttk.Combobox(row, textvariable=mv, values=model_ids, state="readonly", width=24)
            m_combo.pack(side="left", padx=(0, 6))
            self.slot_combos.append(m_combo)
            ttk.Combobox(row, textvariable=ev, values=efforts, state="readonly", width=8).pack(side="left")
            self.slot_vars[slot] = (mv, ev)

        # 3. CodeGraph Integration
        sec3 = self._section(body, "CodeGraph Codebase Intelligence")
        cg_bin = codegraph_bridge.find_codegraph_binary() or "Not found (using fallback scan)"
        tk.Label(sec3, text=f"CodeGraph CLI: {cg_bin}", bg=CARD, fg=SUCCESS if "Not found" not in cg_bin else AMBER, font=self.fonts.ui_xs, anchor="w").pack(fill="x", pady=(0, 6))
        cg_cfg = (self.resolved.get("agent") or {}).get("codegraph", {})
        self.cg_enabled_var = tk.BooleanVar(value=bool(cg_cfg.get("enabled", True)))
        tk.Checkbutton(
            sec3,
            text="Allow Teacher & Prober to explore attached codebase via CodeGraph",
            variable=self.cg_enabled_var,
            bg=CARD,
            fg=FG,
            selectcolor=CARD_DARK,
            activebackground=CARD,
            activeforeground=FG,
            font=self.fonts.ui_xs,
        ).pack(anchor="w", pady=(0, 6))

        repo_row = tk.Frame(sec3, bg=CARD)
        repo_row.pack(fill="x")
        tk.Label(repo_row, text="Default Repo:", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left", padx=(0, 8))
        self.default_repo_var = tk.StringVar(value=str(cg_cfg.get("defaultRepo", "")))
        tk.Entry(repo_row, textvariable=self.default_repo_var, bg=CARD_DARK, fg=FG, insertbackground=FG, relief="flat", font=self.fonts.ui_xs).pack(side="left", fill="x", expand=True)
        tk.Button(
            repo_row,
            text="Browse",
            bg=ACCENT,
            fg=FG,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=8,
            pady=2,
            command=self._browse_repo,
        ).pack(side="left", padx=(6, 0))

        # 4. Knowledge Graph & Render Controls
        sec4 = self._section(body, "Knowledge Graph & Render Settings")
        gr = self.resolved.get("graph", {})
        self.graph_enabled_var = tk.BooleanVar(value=bool(gr.get("enabled", True)))
        tk.Checkbutton(
            sec4,
            text="Enable background Knowledge Graph extraction",
            variable=self.graph_enabled_var,
            bg=CARD,
            fg=FG,
            selectcolor=CARD_DARK,
            activebackground=CARD,
            activeforeground=FG,
            font=self.fonts.ui_xs,
        ).pack(anchor="w")

        chk_row = tk.Frame(sec4, bg=CARD)
        chk_row.pack(fill="x", pady=4)
        tk.Label(chk_row, text="Extraction chunk budget (tokens, >=500):", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left")
        self.chunk_tokens_var = tk.StringVar(value=str(gr.get("extractionChunkTokens", 4096)))
        tk.Entry(chk_row, textvariable=self.chunk_tokens_var, bg=CARD_DARK, fg=FG, insertbackground=FG, relief="flat", width=10, font=self.fonts.ui_xs).pack(side="left", padx=8)

        self.render_vars: dict[str, tk.StringVar] = {}
        for key, lbl, ladder in (
            ("nodeSize", "Node Size", NODE_SIZE_LADDER),
            ("edgeWidth", "Edge Width", EDGE_WIDTH_LADDER),
            ("arrowLength", "Arrow Length", ARROW_LENGTH_LADDER),
            ("labelZoom", "Label Zoom Gate", LABEL_ZOOM_LADDER),
        ):
            r = tk.Frame(sec4, bg=CARD)
            r.pack(fill="x", pady=2)
            tk.Label(r, text=lbl, bg=CARD, fg=MUTED, font=self.fonts.ui_xs, width=22, anchor="w").pack(side="left")
            sv = tk.StringVar(value=str(self.render.get(key)))
            ttk.Combobox(r, textvariable=sv, values=[str(x) for x in ladder], state="readonly", width=12).pack(side="left")
            self.render_vars[key] = sv

        reg = self.render.get("regions", {})
        self.blur_var = tk.StringVar(value=str(reg.get("blur", 40.0)))
        self.alpha_var = tk.StringVar(value=str(reg.get("edgeAlpha", 0.2)))
        for lbl, sv, ladder in (
            ("Cluster Blur", self.blur_var, REGION_BLUR_LADDER),
            ("Cluster Opacity", self.alpha_var, REGION_EDGE_ALPHA_LADDER),
        ):
            r = tk.Frame(sec4, bg=CARD)
            r.pack(fill="x", pady=2)
            tk.Label(r, text=lbl, bg=CARD, fg=MUTED, font=self.fonts.ui_xs, width=22, anchor="w").pack(side="left")
            ttk.Combobox(r, textvariable=sv, values=[str(x) for x in ladder], state="readonly", width=12).pack(side="left")

        # 5. Appearance
        sec5 = self._section(body, "Appearance")
        ap = self.resolved.get("appearance", {})
        self.serif_var = tk.BooleanVar(value=bool(ap.get("sessionNameSerif", True)))
        tk.Checkbutton(
            sec5,
            text="Session titles in serif font",
            variable=self.serif_var,
            bg=CARD,
            fg=FG,
            selectcolor=CARD_DARK,
            activebackground=CARD,
            activeforeground=FG,
            font=self.fonts.ui_xs,
        ).pack(anchor="w")
        fs_row = tk.Frame(sec5, bg=CARD)
        fs_row.pack(fill="x", pady=4)
        tk.Label(fs_row, text="Prose font size (12–24 px):", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left")
        self.font_size_var = tk.StringVar(value=str(ap.get("proseFontSize", 16)))
        tk.Entry(fs_row, textvariable=self.font_size_var, bg=CARD_DARK, fg=FG, insertbackground=FG, relief="flat", width=6, font=self.fonts.ui_xs).pack(side="left", padx=8)

        # Save / Cancel bar
        foot = tk.Frame(self, bg=BG, padx=18, pady=10)
        foot.pack(fill="x")
        tk.Button(foot, text="Cancel", bg=CARD, fg=FG, relief="flat", font=self.fonts.ui_xs, padx=14, pady=6, command=self.destroy).pack(side="right", padx=(8, 0))
        tk.Button(foot, text="Save Settings", bg=FG, fg=BG, relief="flat", font=self.fonts.ui_xs, padx=14, pady=6, command=self._save).pack(side="right")

    def _section(self, parent: tk.Widget, title: str) -> tk.Frame:
        tk.Label(parent, text=title, bg=BG, fg=FG, font=self.fonts.title_sm, anchor="w").pack(fill="x", pady=(10, 4))
        box = tk.Frame(parent, bg=CARD, highlightbackground=BORDER_SUBTLE, highlightthickness=1, padx=14, pady=10)
        box.pack(fill="x")
        return box

    def _render_usage_rows(self) -> None:
        for w in self.usage_box.winfo_children():
            w.destroy()
        if not self.usage_rows:
            tk.Label(self.usage_box, text="Quota not fetched yet.", bg=CARD_DARK, fg=MUTED, font=self.fonts.ui_xs).pack(anchor="w")
            return
        for row in self.usage_rows:
            tk.Label(
                self.usage_box,
                text=f"{row['pool']} · {row['window']}: {row['remaining']}",
                bg=CARD_DARK,
                fg=FG,
                font=self.fonts.ui_xs,
                anchor="w",
            ).pack(fill="x")

    def _refresh_agy(self) -> None:
        self.refresh_btn.configure(state="disabled")
        self.refresh_status_lbl.configure(text="Fetching from agy CLI...", fg=AMBER)

        def _work() -> None:
            models, ok1, err1 = agy_client.list_models()
            usage, ok2, _ = agy_client.get_usage()

            def _ui() -> None:
                if not self.winfo_exists():
                    return
                self.refresh_btn.configure(state="normal")
                self.models = models
                self.usage_rows = usage
                self._render_usage_rows()
                m_ids = [m["id"] for m in models]
                for cb in self.slot_combos:
                    if cb.winfo_exists():
                        cb.configure(values=m_ids)
                if ok1 or ok2:
                    self.refresh_status_lbl.configure(text=f"Updated ({len(models)} models) ✓", fg=SUCCESS)
                else:
                    self.refresh_status_lbl.configure(text=err1 or "Failed to refresh", fg=AMBER)
                if self.on_models_refreshed:
                    self.on_models_refreshed(models, usage)
            self.after(0, _ui)

        threading.Thread(target=_work, daemon=True).start()

    def _browse_repo(self) -> None:
        chosen = filedialog.askdirectory(parent=self, initialdir=self.default_repo_var.get() or None)
        if chosen:
            self.default_repo_var.set(chosen)

    def _save(self) -> None:
        try:
            chunk = int(self.chunk_tokens_var.get())
        except Exception:
            chunk = 4096
        try:
            fsize = int(self.font_size_var.get())
        except Exception:
            fsize = 16

        new_user = {
            "version": 1,
            "models": {
                slot: {
                    "model": {"provider": "antigravity-cli", "id": mv.get()},
                    "thinkingLevel": ev.get(),
                }
                for slot, (mv, ev) in self.slot_vars.items()
            },
            "agent": {
                "graphTools": {"enabled": True},
                "codegraph": {
                    "enabled": self.cg_enabled_var.get(),
                    "defaultRepo": self.default_repo_var.get().strip(),
                },
            },
            "graph": {
                "enabled": self.graph_enabled_var.get(),
                "rendering": True,
                "extractionChunkTokens": chunk,
            },
            "appearance": {
                "mode": "dark",
                "proseFontSize": fsize,
                "sessionNameSerif": self.serif_var.get(),
            },
        }
        new_render = dict(self.render)
        for k, sv in self.render_vars.items():
            try:
                new_render[k] = float(sv.get())
            except Exception:
                pass
        new_render["regions"] = dict(new_render.get("regions", {}))
        try:
            new_render["regions"]["blur"] = float(self.blur_var.get())
            new_render["regions"]["edgeAlpha"] = float(self.alpha_var.get())
        except Exception:
            pass

        self.on_save(new_user, new_render)
        self.destroy()
