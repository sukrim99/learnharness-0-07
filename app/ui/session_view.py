"""Teaching Session view: asymmetric document transcript, Prediction/Quiz dock, and DAG Plan panel."""

from __future__ import annotations

import re
import tkinter as tk
from tkinter import ttk
from typing import Any, Callable

from core.phases import phase_at3, phase_timeline
from core.plan_tree import derive_plan_statuses, topological_order
from core.question_core import grade_quiz, normalize_options, seeded_shuffle
from ui.theme import (
    ACCENT,
    AMBER,
    BG,
    BORDER,
    BORDER_SUBTLE,
    BRAILLE_FRAMES,
    CARD,
    CARD_DARK,
    DANGER,
    FG,
    HoverTooltip,
    MUTED,
    SUCCESS,
    ThemeFonts,
    attach_placeholder,
    bind_mousewheel_scoped,
    format_math_in_text,
)


class ConfidenceSlider(tk.Canvas):
    """Custom warm-amber confidence slider (0% to 100%)."""

    def __init__(self, parent: tk.Widget, initial: int = 50, on_change: Callable[[int], None] | None = None) -> None:
        super().__init__(parent, height=24, bg=CARD, highlightthickness=0, cursor="hand2")
        self.value = max(0, min(100, initial))
        self.on_change = on_change
        self.bind("<Configure>", lambda _e: self.redraw())
        self.bind("<Button-1>", self._set_from_event)
        self.bind("<B1-Motion>", self._set_from_event)

    def _set_from_event(self, event: tk.Event) -> None:
        w = max(self.winfo_width(), 40)
        pad = 10.0
        frac = (event.x - pad) / max(1.0, w - 2.0 * pad)
        self.value = max(0, min(100, int(round(frac * 100))))
        self.redraw()
        if self.on_change:
            self.on_change(self.value)

    def redraw(self) -> None:
        self.delete("all")
        w = max(self.winfo_width(), 80)
        h = max(self.winfo_height(), 24)
        pad = 10.0
        cy = h * 0.5
        track_w = max(10.0, w - 2.0 * pad)
        kx = pad + (self.value / 100.0) * track_w

        # Inactive track
        self.create_line(pad, cy, w - pad, cy, fill="#383838", width=4, capstyle="round")
        # Active amber track
        if kx > pad:
            self.create_line(pad, cy, kx, cy, fill=AMBER, width=4, capstyle="round")
        # Circular knob
        r = 7.0
        self.create_oval(kx - r, cy - r, kx + r, cy + r, fill=AMBER, outline=BG, width=1.5)


class PlanTreePanel(tk.Frame):
    """Collapsible right-side DAG Plan Tree canvas with scroll, tooltips, legend, and click focus."""

    def __init__(
        self,
        parent: tk.Widget,
        fonts: ThemeFonts,
        on_select_node: Callable[[dict[str, Any]], None] | None = None,
    ) -> None:
        super().__init__(parent, bg=BG, width=280, highlightbackground=BORDER_SUBTLE, highlightthickness=1)
        self.pack_propagate(False)
        self.fonts = fonts
        self.on_select_node = on_select_node
        self.tree: dict[str, Any] = {"nodes": [], "edges": [], "version": 0}
        self.statuses: dict[str, str] = {}
        self._node_hitboxes: list[tuple[float, float, float, float, dict[str, Any], str]] = []
        self._hovered_nid: str | None = None

        hdr = tk.Frame(self, bg=BG, padx=12, pady=10)
        hdr.pack(fill="x")
        self.hdr_lbl = tk.Label(hdr, text="PLAN TREE", bg=BG, fg=MUTED, font=self.fonts.ui_xs, anchor="w")
        self.hdr_lbl.pack(side="left")
        self.progress_lbl = tk.Label(hdr, text="0/0", bg=BG, fg=MUTED, font=self.fonts.ui_xs, anchor="e")
        self.progress_lbl.pack(side="right")

        wrap = tk.Frame(self, bg=BG)
        wrap.pack(fill="both", expand=True, padx=(6, 2), pady=(0, 4))

        self.canvas = tk.Canvas(wrap, bg=BG, highlightthickness=0)
        self.vsb = ttk.Scrollbar(wrap, orient="vertical", command=self.canvas.yview, style="Vertical.TScrollbar")
        self.canvas.configure(yscrollcommand=self.vsb.set)
        self.canvas.pack(side="left", fill="both", expand=True)
        self.vsb.pack(side="right", fill="y")

        self._tooltip = HoverTooltip(self.canvas, font=self.fonts.ui_xs)
        self.canvas.bind("<Configure>", lambda _e: self.redraw())
        self.canvas.bind("<Motion>", self._on_motion)
        self.canvas.bind("<Leave>", self._on_leave)
        self.canvas.bind("<Button-1>", self._on_click)
        bind_mousewheel_scoped(wrap, self.canvas)

        legend = tk.Frame(self, bg=BG, padx=10, pady=6)
        legend.pack(fill="x")
        self._legend_frame = legend
        for col, lbl in ((SUCCESS, "● Done"), (AMBER, "● Now"), (MUTED, "○ Next")):
            tk.Label(legend, text=lbl, bg=BG, fg=col, font=self.fonts.ui_xs).pack(side="left", padx=(0, 8))

    def update_fonts(self, fonts: ThemeFonts) -> None:
        self.fonts = fonts
        self.hdr_lbl.configure(font=self.fonts.ui_xs)
        self.progress_lbl.configure(font=self.fonts.ui_xs)
        for child in self._legend_frame.winfo_children():
            child.configure(font=self.fonts.ui_xs)
        self.redraw()

    def _hit_node(self, cx: float, cy: float) -> tuple[dict[str, Any], str] | None:
        cy_scroll = self.canvas.canvasy(cy)
        for x1, y1, x2, y2, node, st in self._node_hitboxes:
            if x1 <= cx <= x2 and y1 <= cy_scroll <= y2:
                return node, st
        return None

    def _on_motion(self, event: tk.Event) -> None:
        hit = self._hit_node(event.x, event.y)
        if hit:
            node, st = hit
            nid = str(node.get("id", ""))
            self.canvas.configure(cursor="hand2")
            if nid != self._hovered_nid:
                self._hovered_nid = nid
                st_label = {"current": "Current", "done": "Done", "next": "Up Next", "upcoming": "Upcoming"}.get(st, st)
                self._tooltip.show_now(f"{node.get('title', nid)} [{st_label}]", event.x_root, event.y_root)
        else:
            self.canvas.configure(cursor="")
            if self._hovered_nid is not None:
                self._hovered_nid = None
                self._tooltip.hide()

    def _on_leave(self, _event: tk.Event) -> None:
        self._hovered_nid = None
        self.canvas.configure(cursor="")
        self._tooltip.hide()

    def _on_click(self, event: tk.Event) -> None:
        hit = self._hit_node(event.x, event.y)
        if hit and self.on_select_node:
            self.on_select_node(hit[0])

    def set_tree(self, tree: dict[str, Any], messages: list[dict[str, Any]]) -> None:
        self.tree = tree or {"nodes": [], "edges": [], "version": 0}
        self.statuses = derive_plan_statuses(self.tree, messages)
        done_cnt = sum(1 for s in self.statuses.values() if s == "done")
        total = len(self.tree.get("nodes", []))
        self.progress_lbl.configure(text=f"{done_cnt}/{total}")
        self.redraw()

    def redraw(self) -> None:
        self.canvas.delete("all")
        self._node_hitboxes = []
        nodes = self.tree.get("nodes", [])
        edges = self.tree.get("edges", [])
        w = max(self.canvas.winfo_width(), 160)
        h = max(self.canvas.winfo_height(), 220)
        if not nodes:
            self.canvas.create_text(
                w * 0.5, 110,
                text="Plan tree will appear\nonce probing concludes.",
                fill=MUTED,
                font=self.fonts.ui_xs,
                justify="center",
                width=max(160, w - 24),
            )
            self.canvas.configure(scrollregion=(0, 0, w, h))
            return

        order = topological_order(self.tree)
        by_id = {n["id"]: n for n in nodes}

        # Compute DAG layer (longest path from root) for clean vertical/column layout
        preds: dict[str, list[str]] = {nid: [] for nid in order}
        for e in edges:
            if e["to"] in preds:
                preds[e["to"]].append(e["from"])
        level: dict[str, int] = {}
        for nid in order:
            level[nid] = max((level.get(p, 0) + 1 for p in preds[nid]), default=0)

        rows: dict[int, list[str]] = {}
        for nid in order:
            rows.setdefault(level[nid], []).append(nid)

        coords: dict[str, tuple[float, float, float, float]] = {}
        y = 14.0
        row_gap = 24.0
        box_h = 34.0
        for lvl in sorted(rows.keys()):
            r_nodes = rows[lvl]
            cols = len(r_nodes)
            avail = max(175.0, w - 16.0)
            bw = min(196.0, (avail - (cols - 1) * 8.0) / max(1, cols))
            total_w = cols * bw + (cols - 1) * 8.0
            sx = (w - total_w) * 0.5
            for i, nid in enumerate(r_nodes):
                x1 = sx + i * (bw + 8.0)
                coords[nid] = (x1, y, x1 + bw, y + box_h)
            y += box_h + row_gap

        # Draw edges
        for e in edges:
            c1 = coords.get(e["from"])
            c2 = coords.get(e["to"])
            if not c1 or not c2:
                continue
            x1 = (c1[0] + c1[2]) * 0.5
            y1 = c1[3]
            x2 = (c2[0] + c2[2]) * 0.5
            y2 = c2[1]
            self.canvas.create_line(x1, y1, x2, y2, fill="#555555", width=1.2, arrow=tk.LAST, arrowshape=(6, 7, 3))

        # Draw node boxes
        for nid in order:
            x1, y1, x2, y2 = coords[nid]
            st = self.statuses.get(nid, "upcoming")
            if st == "current":
                fill_col = "#362C14"
                border_col = AMBER
                txt_col = FG
            elif st == "done":
                fill_col = "#18241E"
                border_col = "#3A5F4D"
                txt_col = "#B7D9C7"
            elif st == "next":
                fill_col = CARD
                border_col = "#686868"
                txt_col = FG
            else:
                fill_col = CARD_DARK
                border_col = BORDER_SUBTLE
                txt_col = MUTED

            self.canvas.create_rectangle(x1, y1, x2, y2, fill=fill_col, outline=border_col, width=1.2)
            self._node_hitboxes.append((x1, y1, x2, y2, by_id[nid], st))
            title = by_id[nid]["title"]
            max_chars = max(10, int((x2 - x1 - 14) / 6.8))
            if len(title) > max_chars:
                title = title[: max_chars - 1] + "…"
            self.canvas.create_text(
                (x1 + x2) * 0.5,
                (y1 + y2) * 0.5,
                text=title,
                fill=txt_col,
                font=(self.fonts.prose_family, 8, "bold" if st == "current" else "normal"),
            )

        self.canvas.configure(scrollregion=(0, 0, w, max(h, y + 12)))


class SessionView(tk.Frame):
    """Classroom session workspace: prose transcript, question dock, plan tree, and composer."""

    def __init__(
        self,
        parent: tk.Widget,
        fonts: ThemeFonts,
        available_models: list[dict[str, str]],
        on_send_message: Callable[[str, str], None],
        on_submit_question: Callable[[str, str, dict[str, Any]], None],
        on_abort_turn: Callable[[str], None],
        on_update_session_model: Callable[[str, str, str], None],
        on_open_codegraph: Callable[[str], None],
        on_extract_now: Callable[[str], None],
        on_retry_turn: Callable[[str], None] | None = None,
    ) -> None:
        super().__init__(parent, bg=BG)
        self.fonts = fonts
        self.available_models = available_models
        self.on_send_message = on_send_message
        self.on_submit_question = on_submit_question
        self.on_abort_turn = on_abort_turn
        self.on_update_session_model = on_update_session_model
        self.on_open_codegraph = on_open_codegraph
        self.on_extract_now = on_extract_now
        self.on_retry_turn = on_retry_turn

        self.chat: dict[str, Any] | None = None
        self.is_running = False
        self.stream_buffer = ""
        self._spinner_idx = 0
        self._plan_visible = True
        self._teach_quiz_revealed = False
        self._content_wrap_px = 520
        self._prose_texts: list[tk.Text] = []
        self._resize_job: str | None = None
        self._last_error: str = ""

        # Active question state
        self._pending_part: dict[str, Any] | None = None
        self._selected_values: list[str] = []
        self._dont_know = False
        self._confidence = 50
        self._option_cards: dict[str, tuple[tk.Frame, tk.Label, tk.Label]] = {}
        self._option_order: list[tuple[str, bool]] = []
        self._submit_q_btn: tk.Button | None = None

        self._build_layout()
        self._tick_spinner()

    def _build_layout(self) -> None:
        # ─── Top session header ───────────────────────────────────────────────
        hdr = tk.Frame(self, bg=BG, height=52, padx=18)
        hdr.pack(fill="x")
        hdr.pack_propagate(False)

        self.title_lbl = tk.Label(hdr, text="Session", bg=BG, fg=FG, font=self.fonts.title_lg, anchor="w")
        self.title_lbl.pack(side="left", fill="x", expand=True)

        right_hdr = tk.Frame(hdr, bg=BG)
        right_hdr.pack(side="right")

        self.cg_btn = tk.Button(
            right_hdr,
            text="CODEGRAPH",
            bg=CARD,
            fg=FG,
            activebackground=ACCENT,
            highlightbackground=BORDER,
            highlightthickness=1,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=8,
            pady=3,
            cursor="hand2",
            command=self._click_codegraph,
        )
        self.cg_btn.pack(side="left", padx=(0, 5))

        self.extract_btn = tk.Button(
            right_hdr,
            text="EXTRACT",
            bg=CARD,
            fg=MUTED,
            activebackground=ACCENT,
            highlightbackground=BORDER,
            highlightthickness=1,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=8,
            pady=3,
            cursor="hand2",
            command=lambda: self.chat and self.on_extract_now(self.chat["id"]),
        )
        self.extract_btn.pack(side="left", padx=(0, 5))

        self.plan_btn = tk.Button(
            right_hdr,
            text="PLAN",
            bg=ACCENT,
            fg=AMBER,
            activebackground=ACCENT,
            highlightbackground=BORDER,
            highlightthickness=1,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=8,
            pady=3,
            cursor="hand2",
            command=self._toggle_plan_panel,
        )
        self.plan_btn.pack(side="left", padx=(0, 10))

        self.spinner_lbl = tk.Label(right_hdr, text="", bg=BG, fg=AMBER, font=self.fonts.ui_sm)
        self.spinner_lbl.pack(side="left", padx=(0, 4))

        # 3-step phase stepper
        stepper = tk.Frame(right_hdr, bg=BG)
        stepper.pack(side="left")
        self._phase_steps: dict[str, tk.Label] = {}
        for idx, (pkey, plbl) in enumerate((("probe", "PROBE"), ("plan", "PLAN"), ("teach", "TEACH"))):
            if idx > 0:
                tk.Label(stepper, text="›", bg=BG, fg="#555555", font=self.fonts.ui_xs, padx=2).pack(side="left")
            lbl = tk.Label(stepper, text=plbl, bg=BG, fg=MUTED, font=self.fonts.ui_xs, padx=3)
            lbl.pack(side="left")
            self._phase_steps[pkey] = lbl

        tk.Frame(self, bg=BORDER_SUBTLE, height=1).pack(fill="x")

        # ─── Middle split: Transcript + Plan panel ────────────────────────────
        self.body = tk.Frame(self, bg=BG)
        self.body.pack(fill="both", expand=True)

        self.left_col = tk.Frame(self.body, bg=BG)
        self.left_col.pack(side="left", fill="both", expand=True)

        self.plan_panel = PlanTreePanel(self.body, self.fonts, on_select_node=self._on_plan_node_clicked)
        self.plan_panel.pack(side="right", fill="y")

        # Scrollable transcript
        scroll_wrap = tk.Frame(self.left_col, bg=BG)
        scroll_wrap.pack(fill="both", expand=True)

        self.scroll_canvas = tk.Canvas(scroll_wrap, bg=BG, highlightthickness=0)
        self.vsb = ttk.Scrollbar(scroll_wrap, orient="vertical", command=self.scroll_canvas.yview, style="Vertical.TScrollbar")
        self.transcript_frame = tk.Frame(self.scroll_canvas, bg=BG, padx=28, pady=14)
        self.transcript_frame.bind(
            "<Configure>",
            lambda _e: self.scroll_canvas.configure(scrollregion=self.scroll_canvas.bbox("all")),
        )
        self._tx_win = self.scroll_canvas.create_window((0, 0), window=self.transcript_frame, anchor="nw")
        self.scroll_canvas.bind("<Configure>", self._on_scroll_configure)
        self.scroll_canvas.configure(yscrollcommand=self.vsb.set)
        self.scroll_canvas.pack(side="left", fill="both", expand=True)
        self.vsb.pack(side="right", fill="y")
        bind_mousewheel_scoped(scroll_wrap, self.scroll_canvas)

        # Inline error banner (hidden until an engine error occurs)
        self.error_banner = tk.Frame(self.left_col, bg="#2C181A", highlightbackground=DANGER, highlightthickness=1, padx=14, pady=8)
        self.error_lbl = tk.Label(self.error_banner, text="", bg="#2C181A", fg=FG, font=self.fonts.ui_xs, anchor="w", justify="left", wraplength=540)
        self.error_lbl.pack(side="left", fill="x", expand=True)
        tk.Button(
            self.error_banner,
            text="✕",
            bg="#2C181A",
            fg=MUTED,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=6,
            cursor="hand2",
            command=self.hide_error,
        ).pack(side="right", padx=(6, 0))
        self.retry_btn = tk.Button(
            self.error_banner,
            text="↻ Retry",
            bg=ACCENT,
            fg=AMBER,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=10,
            pady=3,
            cursor="hand2",
            command=self._click_retry,
        )
        self.retry_btn.pack(side="right", padx=(8, 0))

        # ─── Bottom status + follow-up composer bar ───────────────────────────
        self._bot_sep = tk.Frame(self.left_col, bg=BORDER_SUBTLE, height=1)
        self._bot_sep.pack(fill="x")
        bot = tk.Frame(self.left_col, bg=BG, padx=24, pady=10)
        bot.pack(fill="x")

        meta_row = tk.Frame(bot, bg=BG)
        meta_row.pack(fill="x", pady=(0, 6))

        self.usage_lbl = tk.Label(meta_row, text="0 tokens · AGY", bg=BG, fg=MUTED, font=self.fonts.ui_xs)
        self.usage_lbl.pack(side="left")

        self.stop_btn = tk.Button(
            meta_row,
            text="■ Stop",
            bg=CARD,
            fg=DANGER,
            activebackground=ACCENT,
            highlightbackground=BORDER,
            highlightthickness=1,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=8,
            pady=2,
            cursor="hand2",
            command=self._click_abort,
        )

        # Model + Effort dropdowns
        pickers = tk.Frame(meta_row, bg=BG)
        pickers.pack(side="right")

        self.model_var = tk.StringVar(value="gemini-4-neon-high")
        self.model_combo = ttk.Combobox(
            pickers,
            textvariable=self.model_var,
            values=[m["id"] for m in self.available_models],
            state="readonly",
            width=22,
        )
        self.model_combo.pack(side="left", padx=(0, 8))
        self.model_combo.bind("<<ComboboxSelected>>", lambda _e: self._on_model_picked())

        tk.Label(pickers, text="Effort:", bg=BG, fg=MUTED, font=self.fonts.ui_xs).pack(side="left", padx=(0, 4))
        self.effort_var = tk.StringVar(value="medium")
        self.effort_combo = ttk.Combobox(
            pickers,
            textvariable=self.effort_var,
            values=["low", "medium", "high", "xhigh", "max"],
            state="readonly",
            width=8,
        )
        self.effort_combo.pack(side="left")
        self.effort_combo.bind("<<ComboboxSelected>>", lambda _e: self._on_model_picked())

        # Follow-up composer input
        comp_box = tk.Frame(bot, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=10, pady=6)
        comp_box.pack(fill="x")
        self.reply_entry = tk.Entry(
            comp_box,
            bg=CARD,
            fg=FG,
            insertbackground=FG,
            relief="flat",
            font=(self.fonts.prose_family, 12),
        )
        self.reply_entry.pack(side="left", fill="x", expand=True)
        self._reply_ph = attach_placeholder(
            self.reply_entry,
            "Ask a follow-up or clarification...",
            fg_normal=FG,
            fg_placeholder=MUTED,
        )
        self.reply_entry.bind("<Return>", lambda _e: self._send_reply())
        self.send_btn = tk.Button(
            comp_box,
            text="↵",
            bg=ACCENT,
            fg=FG,
            relief="flat",
            font=self.fonts.ui_sm,
            padx=10,
            pady=2,
            cursor="hand2",
            command=self._send_reply,
        )
        self.send_btn.pack(side="right", padx=(8, 0))

        # Bind 1-9 shortcut on top-level window (only fires when SessionView is mapped & not typing in inputs)
        self.winfo_toplevel().bind("<Key>", self._on_toplevel_key, add="+")

    def _on_scroll_configure(self, event: tk.Event) -> None:
        self.scroll_canvas.itemconfigure(self._tx_win, width=event.width)
        new_wrap = max(240, event.width - 110)
        if abs(new_wrap - self._content_wrap_px) >= 12:
            self._content_wrap_px = new_wrap
            if self._resize_job is not None:
                self.after_cancel(self._resize_job)
            self._resize_job = self.after(40, self._reflow_text_widgets)

    def _update_descendant_wraps(self, parent: tk.Widget, max_w: int) -> None:
        for child in parent.winfo_children():
            if isinstance(child, tk.Label):
                try:
                    cur = int(child.cget("wraplength") or 0)
                    if cur > 0:
                        child.configure(wraplength=min(cur, max_w) if cur < max_w else max_w)
                except Exception:
                    pass
            elif isinstance(child, tk.Frame):
                self._update_descendant_wraps(child, max_w)

    def _reflow_text_widgets(self) -> None:
        self._resize_job = None
        if self.transcript_frame.winfo_exists():
            self._update_descendant_wraps(self.transcript_frame, max(220, self._content_wrap_px - 30))
        for txt in list(self._prose_texts):
            if txt.winfo_exists():
                self._sync_text_height(txt)
        if hasattr(self, "_live_stream_lbl") and self._live_stream_lbl.winfo_exists():
            self._live_stream_lbl.configure(wraplength=self._content_wrap_px)
        self.scroll_canvas.configure(scrollregion=self.scroll_canvas.bbox("all"))

    def _sync_text_height(self, txt: tk.Text) -> None:
        try:
            txt.update_idletasks()
            cnt = txt.count("1.0", "end", "displaylines")
            lines = int(cnt[0]) if cnt else 1
            desired = max(1, lines)
            if int(txt.cget("height")) != desired:
                txt.configure(height=desired)
        except Exception:
            pass

    def _forward_wheel(self, event: tk.Event) -> str:
        if self.winfo_ismapped():
            self.scroll_canvas.yview_scroll(int(-1 * (event.delta / 120)), "units")
        return "break"

    def _on_plan_node_clicked(self, node: dict[str, Any]) -> None:
        if not self.chat or self.is_running:
            return
        title = str(node.get("title") or node.get("id") or "")
        if not title:
            return
        self._reply_ph.set_value(f"Let's focus on '{title}' next.")
        self.reply_entry.focus_set()

    def _on_toplevel_key(self, event: tk.Event) -> None:
        if not self.winfo_ismapped() or self._pending_part is None or self.is_running:
            return
        focus_w = self.focus_get()
        if isinstance(focus_w, (tk.Entry, tk.Text, ttk.Combobox)):
            return
        ch = getattr(event, "char", "")
        if ch.isdigit() and ch != "0":
            idx = int(ch) - 1
            if 0 <= idx < len(self._option_order):
                val, multi = self._option_order[idx]
                self._toggle_option(val, multi)

    def show_error(self, message: str) -> None:
        self._last_error = message
        self.error_lbl.configure(text=f"Engine error: {message}")
        if not self.error_banner.winfo_ismapped():
            self.error_banner.pack(fill="x", padx=24, pady=(4, 4), before=self._bot_sep)

    def hide_error(self) -> None:
        self._last_error = ""
        if self.error_banner.winfo_ismapped():
            self.error_banner.pack_forget()

    def _click_retry(self) -> None:
        self.hide_error()
        if self.chat and self.on_retry_turn:
            self.on_retry_turn(self.chat["id"])

    def update_fonts(self, fonts: ThemeFonts) -> None:
        self.fonts = fonts
        self.title_lbl.configure(font=self.fonts.title_lg)
        self.reply_entry.configure(font=(self.fonts.prose_family, 12))
        self.plan_panel.update_fonts(fonts)
        if self.chat:
            cw = self.scroll_canvas.winfo_width()
        if cw > 120:
            self._content_wrap_px = max(240, cw - 110)
        self._render_transcript()

    def _tick_spinner(self) -> None:
        if self.is_running:
            self._spinner_idx = (self._spinner_idx + 1) % len(BRAILLE_FRAMES)
            self.spinner_lbl.configure(text=BRAILLE_FRAMES[self._spinner_idx])
        else:
            self.spinner_lbl.configure(text="")
        self.after(80, self._tick_spinner)

    def _toggle_plan_panel(self) -> None:
        if self._plan_visible:
            self.plan_panel.pack_forget()
            self._plan_visible = False
            self.plan_btn.configure(bg=CARD, fg=MUTED)
        else:
            self.plan_panel.pack(side="right", fill="y")
            self._plan_visible = True
            self.plan_btn.configure(bg=ACCENT, fg=AMBER)

    def _click_codegraph(self) -> None:
        if self.chat:
            self.on_open_codegraph(self.chat["id"])

    def _click_abort(self) -> None:
        if self.chat:
            self.on_abort_turn(self.chat["id"])

    def _on_model_picked(self) -> None:
        if self.chat:
            self.on_update_session_model(self.chat["id"], self.model_var.get(), self.effort_var.get())

    def _send_reply(self) -> None:
        if not self.chat or self.is_running:
            return
        txt = self._reply_ph.get_value().strip()
        if not txt:
            return
        self._reply_ph.clear()
        self.hide_error()
        self.on_send_message(self.chat["id"], txt)

    def set_available_models(self, models: list[dict[str, str]]) -> None:
        self.available_models = models
        self.model_combo.configure(values=[m["id"] for m in models])

    def set_running(self, running: bool) -> None:
        self.is_running = running
        if running:
            self.hide_error()
            self.stream_buffer = ""
            self.stop_btn.pack(side="left", padx=(12, 0))
            self.send_btn.configure(state="disabled")
        else:
            self.stop_btn.pack_forget()
            self.send_btn.configure(state="normal")
        cw = self.scroll_canvas.winfo_width()
        if cw > 120:
            self._content_wrap_px = max(240, cw - 110)
        self._render_transcript()

    def append_stream_delta(self, delta: str) -> None:
        self.stream_buffer += delta
        if hasattr(self, "_live_stream_lbl") and self._live_stream_lbl.winfo_exists():
            cleaned = re.sub(r"```lh-tool.*?```", "", self.stream_buffer, flags=re.DOTALL).strip()
            formatted, _ = format_math_in_text(cleaned)
            self._live_stream_lbl.configure(text=formatted or "Thinking...")
            self.scroll_canvas.yview_moveto(1.0)

    def load_chat(self, chat: dict[str, Any], is_running: bool = False) -> None:
        prev_id = self.chat.get("id") if self.chat else None
        self.chat = chat
        self.is_running = is_running
        if prev_id != chat.get("id"):
            self._teach_quiz_revealed = False
            self._selected_values = []
            self._dont_know = False
            self._confidence = 50
            self.stream_buffer = ""

        self.title_lbl.configure(text=chat.get("title", "Session"))
        sess_cfg = chat.get("settings") or {}
        mid = (sess_cfg.get("model") or {}).get("id") or "gemini-4-neon-high"
        eff = sess_cfg.get("thinkingLevel") or "medium"
        self.model_var.set(mid)
        self.effort_var.set(eff)

        usage = chat.get("usage") or {}
        tot_tok = int(usage.get("inputTokens", 0)) + int(usage.get("outputTokens", 0))
        tok_str = f"{tot_tok / 1000:.1f}k" if tot_tok >= 1000 else str(tot_tok)
        repo_tag = " · CodeGraph" if chat.get("repoPath") else ""
        self.usage_lbl.configure(text=f"{tok_str} tokens · AGY{repo_tag}")

        msgs = chat.get("messages", [])
        phase = phase_at3(msgs)
        order = ("probe", "plan", "teach")
        cur_idx = order.index(phase) if phase in order else 0
        for i, pkey in enumerate(order):
            lbl = self._phase_steps[pkey]
            if i < cur_idx:
                lbl.configure(fg=SUCCESS, font=self.fonts.ui_xs)
            elif i == cur_idx:
                lbl.configure(fg=AMBER, font=(self.fonts.mono_family, 8, "bold"))
            else:
                lbl.configure(fg=MUTED, font=self.fonts.ui_xs)

        self.plan_panel.set_tree(chat.get("planTree") or {}, msgs)
        if is_running:
            self.stop_btn.pack(side="left", padx=(12, 0))
        else:
            self.stop_btn.pack_forget()

        cw = self.scroll_canvas.winfo_width()
        if cw > 120:
            self._content_wrap_px = max(240, cw - 110)
        self._render_transcript()

    def _render_transcript(self) -> None:
        for w in self.transcript_frame.winfo_children():
            w.destroy()
        self._option_cards = {}
        self._option_order = []
        self._submit_q_btn = None
        self._pending_part = None
        self._prose_texts = []

        if not self.chat:
            return
        msgs = self.chat.get("messages", [])
        phases = phase_timeline(msgs)
        node_count = len((self.chat.get("planTree") or {}).get("nodes", []))

        for idx, msg in enumerate(msgs):
            if idx > 0 and phases[idx] != phases[idx - 1]:
                label = "PLANNING" if phases[idx] == "plan" else f"TEACHING · {node_count} nodes"
                self._render_phase_divider(label)

            role = msg.get("role")
            if role == "user":
                texts = [p.get("text", "") for p in msg.get("parts", []) if p.get("type") == "text"]
                body = "\n".join(t for t in texts if t).strip()
                if body and not body.startswith("Learner answered toolCallId="):
                    self._render_learner_card(body, msg.get("createdAt", ""))
            else:
                for part in msg.get("parts", []):
                    ptype = part.get("type")
                    if ptype == "text" and part.get("text"):
                        self._render_teacher_prose(str(part["text"]))
                    elif ptype == "tool-codegraph":
                        self._render_codegraph_card(part)
                    elif ptype in ("tool-quiz", "tool-ask_user_question"):
                        if part.get("state") == "output-available":
                            self._render_answered_card(part)
                        else:
                            self._pending_part = part
                            self._render_question_dock(part, phases[idx])

        # Contextual reply placeholder based on whether a question is pending
        self._reply_ph.set_placeholder(
            "Or ask a clarifying question before answering..."
            if self._pending_part is not None
            else "Ask a follow-up or clarification..."
        )

        if self.is_running:
            live_box = tk.Frame(self.transcript_frame, bg=BG, pady=8)
            live_box.pack(fill="x")
            self._live_stream_lbl = tk.Label(
                live_box,
                text=self.stream_buffer or "Generating response via Antigravity CLI...",
                bg=BG,
                fg=FG,
                font=self.fonts.prose,
                justify="left",
                anchor="w",
                wraplength=self._content_wrap_px,
            )
            self._live_stream_lbl.pack(fill="x")

        self.update_idletasks()
        self._reflow_text_widgets()
        self.scroll_canvas.configure(scrollregion=self.scroll_canvas.bbox("all"))
        if self.is_running or self._pending_part is not None:
            self.scroll_canvas.yview_moveto(1.0)
            self.after(60, lambda: (
                self.scroll_canvas.configure(scrollregion=self.scroll_canvas.bbox("all")),
                self.scroll_canvas.yview_moveto(1.0),
            ))
        else:
            self.scroll_canvas.yview_moveto(0.0)

    def _render_phase_divider(self, label: str) -> None:
        row = tk.Frame(self.transcript_frame, bg=BG, pady=12)
        row.pack(fill="x")
        tk.Frame(row, bg=BORDER_SUBTLE, height=1).pack(side="left", fill="x", expand=True)
        tk.Label(row, text=f"  {label}  ", bg=BG, fg=MUTED, font=self.fonts.ui_xs).pack(side="left")
        tk.Frame(row, bg=BORDER_SUBTLE, height=1).pack(side="left", fill="x", expand=True)

    def _render_learner_card(self, text: str, timestamp: str) -> None:
        card = tk.Frame(self.transcript_frame, bg=CARD, highlightbackground=BORDER_SUBTLE, highlightthickness=1)
        card.pack(fill="x", pady=(6, 12))
        tk.Frame(card, bg=BORDER, width=3).pack(side="left", fill="y")
        inner = tk.Frame(card, bg=CARD, padx=14, pady=10)
        inner.pack(side="left", fill="both", expand=True)
        kicker = f"You · {timestamp}" if timestamp else "You"
        tk.Label(inner, text=kicker, bg=CARD, fg=MUTED, font=self.fonts.ui_xs, anchor="w").pack(fill="x")
        tk.Label(inner, text=text, bg=CARD, fg=FG, font=self.fonts.prose, wraplength=max(280, self._content_wrap_px - 30), justify="left", anchor="w").pack(fill="x", pady=(4, 0))

    def _insert_markdown_inline(self, txt: tk.Text, line: str) -> None:
        """Insert one line into a tk.Text widget applying bold (**), italic (*), and `code` tags."""
        token_re = re.compile(r"(\*\*[^*]+\*\*|`[^`\n]+`|\*[^*\n]+\*)")
        pos = 0
        for m in token_re.finditer(line):
            if m.start() > pos:
                txt.insert("end", line[pos:m.start()])
            tok = m.group(0)
            if tok.startswith("**") and tok.endswith("**"):
                txt.insert("end", tok[2:-2], ("bold",))
            elif tok.startswith("`") and tok.endswith("`"):
                txt.insert("end", tok[1:-1], ("code_inline",))
            elif tok.startswith("*") and tok.endswith("*"):
                txt.insert("end", tok[1:-1], ("italic",))
            pos = m.end()
        if pos < len(line):
            txt.insert("end", line[pos:])

    def _create_prose_text_widget(self, parent: tk.Widget, bg_col: str, font_spec: tuple[Any, ...], pady_val: int = 2) -> tk.Text:
        txt = tk.Text(
            parent,
            bg=bg_col,
            fg=FG,
            font=font_spec,
            relief="flat",
            highlightthickness=0,
            bd=0,
            wrap="word",
            width=1,
            height=1,
            cursor="xterm",
            selectbackground=ACCENT,
            selectforeground=AMBER,
            exportselection=True,
        )
        txt.tag_configure("bold", font=self.fonts.prose_bold)
        txt.tag_configure("italic", font=self.fonts.prose_italic)
        txt.tag_configure("code_inline", font=self.fonts.prose_code, background=CARD, foreground=AMBER)
        txt.tag_configure("math_display", font=self.fonts.prose_code, foreground=AMBER, justify="center")
        txt.pack(fill="x", pady=pady_val)
        txt.bind("<MouseWheel>", self._forward_wheel)
        self._prose_texts.append(txt)
        return txt

    def _copy_to_clipboard(self, code: str, btn: tk.Button) -> None:
        try:
            self.clipboard_clear()
            self.clipboard_append(code)
            btn.configure(text="Copied ✓", fg=SUCCESS)
            self.after(1400, lambda: btn.winfo_exists() and btn.configure(text="Copy", fg=MUTED))
        except Exception:
            pass

    def _render_teacher_prose(self, text: str) -> None:
        """Render selectable markdown-rich prose: fenced code first, then headings, lists, callouts, and math."""
        fence_re = re.compile(r"```([A-Za-z0-9_+-]*)\r?\n(.*?)\r?\n?```", re.DOTALL)
        pos = 0
        for m in fence_re.finditer(text):
            before = text[pos : m.start()]
            if before.strip():
                self._render_prose_segment(before)
            self._render_code_block(m.group(2).rstrip("\r\n"), m.group(1).strip())
            pos = m.end()
        tail = text[pos:]
        if tail.strip():
            self._render_prose_segment(tail)

    def _render_code_block(self, code_body: str, lang: str = "") -> None:
        box = tk.Frame(self.transcript_frame, bg=CARD_DARK, highlightbackground=BORDER, highlightthickness=1, padx=12, pady=8)
        box.pack(fill="x", pady=6)
        chdr = tk.Frame(box, bg=CARD_DARK)
        chdr.pack(fill="x", pady=(0, 4))
        tk.Label(chdr, text=(lang or "code").upper(), bg=CARD_DARK, fg=MUTED, font=self.fonts.ui_xs).pack(side="left")
        cp_btn = tk.Button(
            chdr,
            text="Copy",
            bg=CARD_DARK,
            fg=MUTED,
            activebackground=ACCENT,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=6,
            pady=1,
            cursor="hand2",
        )
        cp_btn.configure(command=lambda c=code_body, b_=cp_btn: self._copy_to_clipboard(c, b_))
        cp_btn.pack(side="right")
        code_txt = self._create_prose_text_widget(box, CARD_DARK, self.fonts.prose_code, pady_val=0)
        code_txt.insert("1.0", code_body)
        code_txt.configure(state="disabled")
        self._sync_text_height(code_txt)

    def _render_prose_segment(self, raw_segment: str) -> None:
        formatted, math_spans = format_math_in_text(raw_segment)
        math_set = set(math_spans)
        blocks = re.split(r"\n{2,}", formatted.strip())
        for blk in blocks:
            b = blk.strip()
            if not b:
                continue
            if b.startswith(">"):
                callout_txt = "\n".join(ln.lstrip("> ").strip() for ln in b.splitlines())
                box = tk.Frame(self.transcript_frame, bg=CARD, highlightbackground=BORDER, highlightthickness=1)
                box.pack(fill="x", pady=6)
                tk.Frame(box, bg=AMBER, width=3).pack(side="left", fill="y")
                inner = tk.Frame(box, bg=CARD, padx=12, pady=8)
                inner.pack(side="left", fill="both", expand=True)
                qtxt = self._create_prose_text_widget(inner, CARD, self.fonts.prose, pady_val=0)
                for li, ln in enumerate(callout_txt.splitlines()):
                    if li > 0:
                        qtxt.insert("end", "\n")
                    self._insert_markdown_inline(qtxt, ln)
                qtxt.configure(state="disabled")
                self._sync_text_height(qtxt)
            elif b.startswith("#"):
                level = len(b) - len(b.lstrip("#"))
                clean = b.lstrip("# ").replace("**", "")
                fnt = self.fonts.prose_h1 if level == 1 else self.fonts.prose_h2
                htxt = self._create_prose_text_widget(self.transcript_frame, BG, fnt, pady_val=4)
                htxt.insert("1.0", clean)
                htxt.configure(state="disabled")
                self._sync_text_height(htxt)
            else:
                ptxt = self._create_prose_text_widget(self.transcript_frame, BG, self.fonts.prose, pady_val=3)
                lines = b.splitlines()
                for li, ln in enumerate(lines):
                    if li > 0:
                        ptxt.insert("end", "\n")
                    stripped = ln.strip()
                    if stripped in math_set:
                        ptxt.insert("end", stripped, ("math_display",))
                    elif stripped.startswith("- ") or stripped.startswith("* "):
                        ptxt.insert("end", "  •  ")
                        self._insert_markdown_inline(ptxt, stripped[2:])
                    else:
                        self._insert_markdown_inline(ptxt, ln)
                ptxt.configure(state="disabled")
                self._sync_text_height(ptxt)

    def _render_codegraph_card(self, part: dict[str, Any]) -> None:
        inp = part.get("input") or {}
        out = part.get("output") or {}
        card = tk.Frame(self.transcript_frame, bg=CARD_DARK, highlightbackground=BORDER, highlightthickness=1, padx=12, pady=8)
        card.pack(fill="x", pady=6)
        hdr = tk.Frame(card, bg=CARD_DARK)
        hdr.pack(fill="x")
        tk.Label(hdr, text=f"CODEGRAPH · {inp.get('query', '')}", bg=CARD_DARK, fg=AMBER, font=self.fonts.ui_xs).pack(side="left")
        files = out.get("files") or []
        if files:
            tk.Label(hdr, text=", ".join(files[:3]), bg=CARD_DARK, fg=MUTED, font=self.fonts.ui_xs).pack(side="right")
        snippet = str(out.get("output", ""))[:650]
        tk.Label(card, text=snippet, bg=CARD_DARK, fg="#C8C8C8", font=self.fonts.ui_xs, justify="left", anchor="w", wraplength=max(320, self._content_wrap_px - 24)).pack(fill="x", pady=(4, 0))

    def _render_answered_card(self, part: dict[str, Any]) -> None:
        inp = part.get("input") or {}
        out = part.get("output") or {}
        verdict = out.get("verdict", "answered")
        badge_col = SUCCESS if verdict == "correct" else (DANGER if verdict == "incorrect" else MUTED)
        card = tk.Frame(self.transcript_frame, bg=CARD, highlightbackground=BORDER_SUBTLE, highlightthickness=1, padx=14, pady=10)
        card.pack(fill="x", pady=8)
        top = tk.Frame(card, bg=CARD)
        top.pack(fill="x")
        tk.Label(top, text=str(inp.get("question", "")), bg=CARD, fg=FG, font=(self.fonts.prose_family, 12, "bold"), wraplength=max(200, self._content_wrap_px - 150), justify="left", anchor="w").pack(side="left", fill="x", expand=True)
        conf = out.get("confidence")
        badge_txt = f"{verdict.upper()} · {conf}%" if conf is not None else verdict.upper()
        tk.Label(top, text=badge_txt, bg=CARD, fg=badge_col, font=self.fonts.ui_xs).pack(side="right")
        selected = out.get("selected") or []
        if selected:
            sel_txt = ", ".join(str(s) for s in selected) if isinstance(selected, list) else str(selected)
            tk.Label(card, text=f"Selected: {sel_txt}", bg=CARD, fg=AMBER, font=self.fonts.ui_xs, anchor="w", wraplength=max(280, self._content_wrap_px - 30), justify="left").pack(fill="x", pady=(4, 0))
        if out.get("thinking"):
            tk.Label(card, text=f"Your thinking: {out['thinking']}", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, anchor="w", wraplength=max(280, self._content_wrap_px - 30), justify="left").pack(fill="x", pady=(4, 0))
        if inp.get("explanation") and part.get("type") == "tool-quiz":
            exp_txt, _ = format_math_in_text(str(inp["explanation"]))
            tk.Label(card, text=f"Explanation: {exp_txt}", bg=CARD, fg="#B8B8B8", font=self.fonts.ui_xs, anchor="w", wraplength=max(280, self._content_wrap_px - 30), justify="left").pack(fill="x", pady=(4, 0))

    def _render_question_dock(self, part: dict[str, Any], phase: str) -> None:
        inp = part.get("input") or {}
        is_quiz = part.get("type") == "tool-quiz"

        # Teaching-phase checks start collapsed behind "Check your understanding" (vision §2)
        if phase == "teach" and is_quiz and not self._teach_quiz_revealed and len(self.chat.get("messages", [])) > 3:
            bar = tk.Frame(self.transcript_frame, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=14, pady=10)
            bar.pack(fill="x", pady=12)
            tk.Button(
                bar,
                text="Check your understanding ▾",
                bg=ACCENT,
                fg=FG,
                relief="flat",
                font=self.fonts.ui_sm,
                padx=12,
                pady=6,
                cursor="hand2",
                command=self._reveal_teach_quiz,
            ).pack(anchor="center")
            return

        dock = tk.Frame(self.transcript_frame, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=18, pady=14)
        dock.pack(fill="x", pady=14)

        kicker = str(inp.get("kind") or ("PREDICTION" if is_quiz else "QUESTION")).upper()
        tk.Label(dock, text=kicker, bg=CARD, fg=MUTED, font=self.fonts.ui_xs, anchor="w").pack(fill="x")

        q_text, _ = format_math_in_text(str(inp.get("question", "")))
        tk.Label(
            dock,
            text=q_text,
            bg=CARD,
            fg=FG,
            font=self.fonts.prose_bold,
            wraplength=max(280, self._content_wrap_px - 40),
            justify="left",
            anchor="w",
        ).pack(fill="x", pady=(4, 10))

        opts = normalize_options(inp.get("options"))
        shuffled = seeded_shuffle(opts, str(part.get("toolCallId", "seed")))
        multi = bool(inp.get("multiSelect", False))

        for opt_idx, opt in enumerate(shuffled, start=1):
            val = opt["value"]
            lbl = opt["label"]
            desc = opt.get("description", "")
            self._add_option_row(dock, val, lbl, multi, description=desc, key_num=opt_idx)

        if is_quiz:
            self._add_option_row(dock, "__dont_know__", "I don't know", False, muted_style=True, key_num=len(shuffled) + 1)

            # Confidence slider row
            conf_hdr = tk.Frame(dock, bg=CARD)
            conf_hdr.pack(fill="x", pady=(12, 2))
            tk.Label(conf_hdr, text="CONFIDENCE", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left")
            self.conf_pct_lbl = tk.Label(conf_hdr, text=f"{self._confidence}%", bg=CARD, fg=FG, font=self.fonts.ui_xs)
            self.conf_pct_lbl.pack(side="right")

            slider = ConfidenceSlider(dock, initial=self._confidence, on_change=self._on_confidence_change)
            slider.pack(fill="x", pady=(0, 8))

        # YOUR THINKING input box
        think_box = tk.Frame(dock, bg=CARD_DARK, highlightbackground=BORDER, highlightthickness=1, padx=12, pady=8)
        think_box.pack(fill="x", pady=(6, 0))
        tk.Label(think_box, text="YOUR THINKING", bg=CARD_DARK, fg=MUTED, font=self.fonts.ui_xs, anchor="w").pack(fill="x")
        self.thinking_text = tk.Text(
            think_box,
            height=3,
            bg=CARD_DARK,
            fg=FG,
            insertbackground=FG,
            relief="flat",
            font=(self.fonts.prose_family, 12),
            wrap="word",
        )
        self.thinking_text.pack(fill="x", pady=(4, 0))
        self.thinking_text.bind("<Return>", self._on_thinking_return)
        self.thinking_text.bind("<KeyRelease>", lambda _e: self._update_submit_btn_state())

        foot = tk.Frame(think_box, bg=CARD_DARK)
        foot.pack(fill="x", pady=(6, 0))
        tk.Label(foot, text="↵ submits · ⇧↵ newline · keys 1–9 pick option", bg=CARD_DARK, fg=MUTED, font=self.fonts.ui_xs).pack(side="left")
        self._submit_q_btn = tk.Button(
            foot,
            text="Submit answer",
            bg=ACCENT,
            fg=MUTED,
            activebackground="#3A3A3A",
            highlightbackground=BORDER,
            highlightthickness=1,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=12,
            pady=5,
            cursor="hand2",
            state="disabled",
            command=self._submit_pending_question,
        )
        self._submit_q_btn.pack(side="right")
        self._update_submit_btn_state()

    def _add_option_row(
        self,
        parent: tk.Widget,
        value: str,
        label: str,
        multi: bool,
        description: str = "",
        muted_style: bool = False,
        key_num: int | None = None,
    ) -> None:
        row = tk.Frame(parent, bg=CARD, highlightbackground=BORDER_SUBTLE, highlightthickness=1, padx=12, pady=8, cursor="hand2")
        row.pack(fill="x", pady=3)
        dot = tk.Label(row, text="○", bg=CARD, fg=MUTED, font=self.fonts.ui_sm, cursor="hand2")
        dot.pack(side="left", padx=(0, 8), anchor="n")
        if key_num is not None and key_num <= 9:
            tk.Label(row, text=f"[{key_num}]", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, cursor="hand2").pack(side="left", padx=(0, 8), anchor="n", pady=2)

        text_col = tk.Frame(row, bg=CARD)
        text_col.pack(side="left", fill="x", expand=True)
        txt = tk.Label(
            text_col,
            text=label,
            bg=CARD,
            fg="#B8B8B8" if muted_style else FG,
            font=self.fonts.prose,
            wraplength=max(240, self._content_wrap_px - 100),
            justify="left",
            anchor="w",
            cursor="hand2",
        )
        txt.pack(fill="x")
        desc_lbl: tk.Label | None = None
        if description:
            desc_lbl = tk.Label(
                text_col,
                text=description,
                bg=CARD,
                fg=MUTED,
                font=self.fonts.ui_xs,
                wraplength=max(240, self._content_wrap_px - 100),
                justify="left",
                anchor="w",
                cursor="hand2",
            )
            desc_lbl.pack(fill="x", pady=(2, 0))

        self._option_cards[value] = (row, dot, txt)
        self._option_order.append((value, multi))

        bind_targets: list[tk.Widget] = [row, dot, text_col, txt]
        if desc_lbl is not None:
            bind_targets.append(desc_lbl)
        for w in bind_targets:
            w.bind("<Button-1>", lambda _e, v=value, m=multi: self._toggle_option(v, m))

    def _update_submit_btn_state(self) -> None:
        if self._submit_q_btn is None or not self._submit_q_btn.winfo_exists() or self._pending_part is None:
            return
        is_quiz = self._pending_part.get("type") == "tool-quiz"
        thinking = self.thinking_text.get("1.0", "end").strip() if hasattr(self, "thinking_text") and self.thinking_text.winfo_exists() else ""
        if is_quiz:
            ready = bool(self._dont_know or self._selected_values)
        else:
            ready = bool(self._selected_values or thinking)
        self._submit_q_btn.configure(
            state="normal" if ready else "disabled",
            fg=FG if ready else MUTED,
            bg=ACCENT if ready else CARD,
        )

    def _toggle_option(self, value: str, multi: bool) -> None:
        if value == "__dont_know__":
            self._dont_know = not self._dont_know
            if self._dont_know:
                self._selected_values = []
        else:
            self._dont_know = False
            if multi:
                if value in self._selected_values:
                    self._selected_values.remove(value)
                else:
                    self._selected_values.append(value)
            else:
                self._selected_values = [value]

        for val, (row, dot, txt) in self._option_cards.items():
            active = (val == "__dont_know__" and self._dont_know) or (val in self._selected_values)
            bg_c = ACCENT if active else CARD
            row.configure(bg=bg_c, highlightbackground=AMBER if active else BORDER_SUBTLE)
            dot.configure(text="●" if active else "○", bg=bg_c, fg=AMBER if active else MUTED)
            for child in row.winfo_children():
                if isinstance(child, tk.Label) and child is not dot:
                    child.configure(bg=bg_c)
                elif isinstance(child, tk.Frame):
                    child.configure(bg=bg_c)
                    for sub in child.winfo_children():
                        if isinstance(sub, tk.Label):
                            sub.configure(bg=bg_c)
        self._update_submit_btn_state()

    def _on_confidence_change(self, val: int) -> None:
        self._confidence = val
        if hasattr(self, "conf_pct_lbl") and self.conf_pct_lbl.winfo_exists():
            self.conf_pct_lbl.configure(text=f"{val}%")

    def _reveal_teach_quiz(self) -> None:
        self._teach_quiz_revealed = True
        cw = self.scroll_canvas.winfo_width()
        if cw > 120:
            self._content_wrap_px = max(240, cw - 110)
        self._render_transcript()

    def _on_thinking_return(self, event: tk.Event) -> str | None:
        if event.state & 0x0001:  # Shift held -> allow newline
            return None
        self._submit_pending_question()
        return "break"

    def _submit_pending_question(self) -> None:
        if not self.chat or not self._pending_part or self.is_running:
            return
        part = self._pending_part
        thinking = self.thinking_text.get("1.0", "end").strip() if hasattr(self, "thinking_text") else ""
        if part.get("type") == "tool-quiz":
            if not self._dont_know and not self._selected_values:
                return
            verdict = grade_quiz(
                part.get("input") or {},
                self._selected_values,
                dont_know=self._dont_know,
                confidence=self._confidence,
                thinking=thinking,
            )
        else:
            if not self._selected_values and not thinking:
                return
            verdict = {
                "selected": list(self._selected_values),
                "thinking": thinking,
            }
        self._selected_values = []
        self._dont_know = False
        self.on_submit_question(self.chat["id"], str(part["toolCallId"]), verdict)
