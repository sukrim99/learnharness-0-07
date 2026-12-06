"""Main LearnHarness application shell: Sidebar, Home Graph/Chains, Session, Practice, and Floating Composer."""

from __future__ import annotations

from datetime import datetime, timezone
import os
from pathlib import Path
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, simpledialog, ttk
from typing import Any

from core.session_filters import matches_session_filter  # noqa: F401
from core.graph import derive_view
from engine import agy_client, codegraph_bridge
from engine.orchestrator import LearningOrchestrator, make_source_id_for_path
from store.fs_store import AppStorage
from ui.codegraph_panel import CodeGraphDialog
from ui.graph_canvas import ChainsTableView, KnowledgeGraphCanvas
from ui.practice_view import PracticeView
from ui.session_view import SessionView
from ui.settings_dialog import SettingsDialog
from ui.theme import (
    ACCENT,
    AMBER,
    BG,
    BORDER,
    BORDER_SUBTLE,
    CARD,
    CARD_DARK,
    DANGER,
    FG,
    HoverTooltip,
    MUTED,
    SUCCESS,
    ThemeFonts,
    apply_dark_titlebar,
    attach_placeholder,
    bind_mousewheel_scoped,
    style_ttk,
    truncate_text,
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _new_chat_id() -> str:
    return f"chat_{os.urandom(5).hex()}"


def matches_session_filter(kind: str, tab: str) -> bool:
    """Determine whether a session kind ('teach'/'practice') belongs to the selected sidebar tab."""
    t = tab.strip().upper()
    if t == "ALL":
        return True
    k = kind.strip().upper()
    if t == "TEACHING":
        return k in ("TEACH", "TEACHING")
    return k == t


class LearnHarnessApp:
    """Root application controller wiring storage, Antigravity CLI, CodeGraph, and UI."""

    def __init__(self, root: tk.Tk, storage: AppStorage | None = None, initial_view: str = "graph") -> None:
        self.root = root
        self.root.title("LearnHarness")
        self.root.configure(bg=BG)
        self.root.geometry("1280x820")
        self.root.minsize(960, 640)

        self.storage = storage or AppStorage()
        self.orchestrator = LearningOrchestrator(self.storage)
        self.resolved_settings = self.storage.get_resolved_settings()
        self.render_settings = self.storage.get_render_settings()

        ap = self.resolved_settings.get("appearance", {})
        self.fonts = ThemeFonts(
            self.root,
            prose_size=int(ap.get("proseFontSize", 16)),
            serif_titles=bool(ap.get("sessionNameSerif", True)),
        )

        self.available_models: list[dict[str, str]] = list(agy_client.FALLBACK_AGY_MODELS)
        self.usage_rows: list[dict[str, str]] = []
        self.active_mode = "graph"  # "graph" | "chains" | "session" | "practice"
        self.active_chat_id: str | None = None
        self.sidebar_visible = True
        self.session_filter_tab = "ALL"  # "TEACHING" | "PRACTICE" | "ALL"
        self.composer_mode = "TEACH"  # "TEACH" | "PRACTICE"
        self.attached_codegraph: tuple[str, str, str] | None = None  # (repo, query, snippet)
        self._last_turn_args: dict[str, tuple[str | None, str | None, str | None]] = {}

        style_ttk(self.root)
        self._build_shell()
        self._bind_shortcuts()
        self.orchestrator.subscribe(self._on_orchestrator_event)

        self._refresh_all_views(refit_graph=True)
        if initial_view == "session":
            chats = self.storage.list_chats()
            if chats:
                self.open_session(chats[0]["id"])
        elif initial_view == "practice":
            self.show_practice()

        self._start_background_agy_probe()
        self._tick_jobs_timer()

    def _bind_shortcuts(self) -> None:
        self.root.bind("<Control-k>", self._shortcut_search)
        self.root.bind("<Control-K>", self._shortcut_search)
        self.root.bind("<Control-n>", lambda _e: self._focus_new_teaching())
        self.root.bind("<Control-N>", lambda _e: self._focus_new_teaching())
        self.root.bind("<Control-comma>", lambda _e: self.open_settings())
        self.root.bind("<Escape>", self._shortcut_escape)

    def _shortcut_search(self, _event: tk.Event) -> None:
        if self.active_mode in ("graph", "chains") and hasattr(self, "node_search_entry"):
            self.node_search_entry.focus_set()
        elif hasattr(self, "sess_search_entry"):
            if not self.sidebar_visible:
                self.toggle_sidebar()
            self.sess_search_entry.focus_set()

    def _shortcut_escape(self, _event: tk.Event) -> None:
        if self.active_mode == "graph":
            self.graph_canvas.dismiss_detail_card()

    def _build_shell(self) -> None:
        self.main_row = tk.Frame(self.root, bg=BG)
        self.main_row.pack(fill="both", expand=True)

        # ─── Sidebar (264px) ──────────────────────────────────────────────────
        self.sidebar = tk.Frame(self.main_row, bg=BG, width=264, highlightbackground=BORDER_SUBTLE, highlightthickness=1)
        self.sidebar.pack(side="left", fill="y")
        self.sidebar.pack_propagate(False)

        sb_top = tk.Frame(self.sidebar, bg=BG, height=52, padx=14)
        sb_top.pack(fill="x")
        sb_top.pack_propagate(False)

        # Neutral geometric graph-node logo (custom drawn, no copied brand)
        logo_cv = tk.Canvas(sb_top, width=28, height=24, bg=BG, highlightthickness=0, cursor="hand2")
        logo_cv.pack(side="left", pady=12)
        logo_cv.create_line(7, 17, 15, 7, fill=MUTED, width=1.6)
        logo_cv.create_line(15, 7, 22, 16, fill=MUTED, width=1.6)
        logo_cv.create_oval(3, 13, 11, 21, fill=BG, outline=FG, width=1.6)
        logo_cv.create_oval(12, 3, 19, 10, fill=FG, outline=FG, width=1)
        logo_cv.create_oval(18, 12, 25, 19, fill=BG, outline=AMBER, width=1.5)
        logo_cv.bind("<Button-1>", lambda _e: self.show_graph())

        brand_lbl = tk.Label(sb_top, text="LearnHarness", bg=BG, fg=FG, font=self.fonts.ui_sm, cursor="hand2")
        brand_lbl.pack(side="left", padx=(6, 0))
        brand_lbl.bind("<Button-1>", lambda _e: self.show_graph())

        collapse_btn = tk.Label(sb_top, text="◧", bg=BG, fg=MUTED, font=self.fonts.ui_base, cursor="hand2", padx=4)
        collapse_btn.pack(side="right")
        collapse_btn.bind("<Button-1>", lambda _e: self.toggle_sidebar())

        # Primary sidebar actions
        act_box = tk.Frame(self.sidebar, bg=BG, padx=12)
        act_box.pack(fill="x", pady=(2, 10))
        self._sb_action(act_box, "+  TEACHING", self._focus_new_teaching)
        self._sb_action(act_box, "❖  PRACTICE", self.show_practice)
        self._sb_action(act_box, "◈  CODEGRAPH", self.open_codegraph_dialog)

        # Sessions search + tabs
        tk.Label(self.sidebar, text="SESSIONS", bg=BG, fg=MUTED, font=self.fonts.ui_xs, anchor="w", padx=14).pack(fill="x")
        s_box = tk.Frame(self.sidebar, bg=CARD, highlightbackground=BORDER_SUBTLE, highlightthickness=1, padx=8, pady=4)
        s_box.pack(fill="x", padx=12, pady=(4, 6))
        tk.Label(s_box, text="⌕", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left", padx=(0, 4))
        self.sess_search_var = tk.StringVar()
        self.sess_search_entry = tk.Entry(
            s_box,
            textvariable=self.sess_search_var,
            bg=CARD,
            fg=FG,
            insertbackground=FG,
            relief="flat",
            font=self.fonts.ui_xs,
        )
        self.sess_search_entry.pack(side="left", fill="x", expand=True)
        self._sess_search_ph = attach_placeholder(self.sess_search_entry, "Filter sessions...", fg_normal=FG, fg_placeholder=MUTED)
        self.sess_clear_btn = tk.Label(s_box, text="✕", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, cursor="hand2", padx=2)
        self.sess_clear_btn.bind("<Button-1>", lambda _e: (self._sess_search_ph.clear(), self._render_session_list()))
        self.sess_search_var.trace_add("write", lambda *_a: self._on_sess_search_change())

        tabs_row = tk.Frame(self.sidebar, bg=BG, padx=12)
        tabs_row.pack(fill="x", pady=(0, 6))
        self._tab_btns: dict[str, tk.Label] = {}
        for tab in ("TEACHING", "PRACTICE", "ALL"):
            lbl = tk.Label(tabs_row, text=tab, bg=BG, fg=MUTED, font=self.fonts.ui_xs, padx=5, pady=3, cursor="hand2")
            lbl.pack(side="left", padx=(0, 3))
            lbl.bind("<Button-1>", lambda _e, t=tab: self._set_session_tab(t))
            self._tab_btns[tab] = lbl
        self._style_session_tabs()

        # Scrollable sessions list
        sess_wrap = tk.Frame(self.sidebar, bg=BG)
        sess_wrap.pack(fill="both", expand=True, padx=8)
        self.sess_canvas = tk.Canvas(sess_wrap, bg=BG, highlightthickness=0)
        self.sess_vsb = ttk.Scrollbar(sess_wrap, orient="vertical", command=self.sess_canvas.yview, style="Vertical.TScrollbar")
        self.sess_list_frame = tk.Frame(self.sess_canvas, bg=BG)
        self.sess_list_frame.bind("<Configure>", lambda _e: self.sess_canvas.configure(scrollregion=self.sess_canvas.bbox("all")))
        self._sess_win = self.sess_canvas.create_window((0, 0), window=self.sess_list_frame, anchor="nw")
        self.sess_canvas.bind("<Configure>", lambda e: self.sess_canvas.itemconfigure(self._sess_win, width=e.width))
        self.sess_canvas.configure(yscrollcommand=self.sess_vsb.set)
        self.sess_canvas.pack(side="left", fill="both", expand=True)
        self.sess_vsb.pack(side="right", fill="y")
        bind_mousewheel_scoped(sess_wrap, self.sess_canvas)

        # Background Agents Dock
        tk.Frame(self.sidebar, bg=BORDER_SUBTLE, height=1).pack(fill="x")
        self.jobs_box = tk.Frame(self.sidebar, bg=BG, padx=12, pady=8)
        self.jobs_box.pack(fill="x")
        self._render_jobs_dock()

        # Settings footer
        tk.Frame(self.sidebar, bg=BORDER_SUBTLE, height=1).pack(fill="x")
        foot = tk.Frame(self.sidebar, bg=BG, padx=12, pady=10)
        foot.pack(fill="x")
        sbtn = tk.Label(foot, text="⚙  SETTINGS", bg=BG, fg=MUTED, font=self.fonts.ui_xs, cursor="hand2", anchor="w")
        sbtn.pack(fill="x")
        sbtn.bind("<Button-1>", lambda _e: self.open_settings())

        # ─── Right Content Area ───────────────────────────────────────────────
        self.content = tk.Frame(self.main_row, bg=BG)
        self.content.pack(side="left", fill="both", expand=True)

        # Floating open-sidebar button (shown only when sidebar is collapsed)
        self.open_sb_btn = tk.Button(
            self.content,
            text="◧",
            bg=CARD,
            fg=FG,
            relief="flat",
            highlightbackground=BORDER,
            highlightthickness=1,
            font=self.fonts.ui_sm,
            padx=8,
            pady=4,
            command=self.toggle_sidebar,
        )

        # Home Container (Top bar + Graph/Chains + Floating Composer)
        self.home_container = tk.Frame(self.content, bg=BG)
        self._build_home_view()

        # Session Container
        self.session_view = SessionView(
            self.content,
            self.fonts,
            self.available_models,
            on_send_message=self._on_session_send,
            on_submit_question=self._on_session_answer,
            on_abort_turn=self.orchestrator.abort_turn,
            on_update_session_model=self._on_update_session_model,
            on_open_codegraph=self.open_codegraph_dialog,
            on_extract_now=self._on_extract_session_now,
            on_retry_turn=self._on_retry_session_turn,
        )

        # Practice Container
        self.practice_view = PracticeView(
            self.content,
            self.fonts,
            on_generate_set=self.orchestrator.generate_practice_set,
            on_grade_answer=self.orchestrator.grade_practice_answer,
        )

        self.show_graph()

    def _sb_action(self, parent: tk.Widget, text: str, cmd: Any) -> None:
        lbl = tk.Label(parent, text=text, bg=BG, fg=FG, font=self.fonts.ui_xs, anchor="w", pady=4, cursor="hand2")
        lbl.pack(fill="x")
        lbl.bind("<Enter>", lambda _e: lbl.configure(fg=AMBER))
        lbl.bind("<Leave>", lambda _e: lbl.configure(fg=FG))
        lbl.bind("<Button-1>", lambda _e: cmd())

    def _build_home_view(self) -> None:
        # Top bar overlay-style strip
        topbar = tk.Frame(self.home_container, bg=BG, height=56, padx=20)
        topbar.pack(fill="x")
        topbar.pack_propagate(False)

        # Center-right controls cluster matching knowledge-graph.png
        controls = tk.Frame(topbar, bg=BG)
        controls.pack(side="right", pady=10)

        search_pill = tk.Frame(controls, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=10, pady=4)
        search_pill.pack(side="left", padx=(0, 8))
        tk.Label(search_pill, text="⌕", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left", padx=(0, 6))
        self.node_search_var = tk.StringVar()
        self.node_search_entry = tk.Entry(
            search_pill,
            textvariable=self.node_search_var,
            bg=CARD,
            fg=FG,
            insertbackground=FG,
            relief="flat",
            font=self.fonts.ui_xs,
            width=20,
        )
        self.node_search_entry.pack(side="left")
        self._node_search_ph = attach_placeholder(self.node_search_entry, "Search nodes...", fg_normal=FG, fg_placeholder=MUTED)
        self.node_clear_btn = tk.Label(search_pill, text="✕", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, cursor="hand2", padx=3)
        self.node_clear_btn.bind("<Button-1>", lambda _e: (self._node_search_ph.clear(), self._on_node_search_change()))
        self.node_search_var.trace_add("write", lambda *_a: self._on_node_search_change())

        self.chains_btn = tk.Button(
            controls,
            text="≡ Chains",
            bg=CARD,
            fg=FG,
            activebackground=ACCENT,
            highlightbackground=BORDER,
            highlightthickness=1,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=10,
            pady=4,
            cursor="hand2",
            command=self._toggle_chains_view,
        )
        self.chains_btn.pack(side="left", padx=(0, 6))

        tk.Button(
            controls,
            text="◈ CodeGraph",
            bg=CARD,
            fg=AMBER,
            activebackground=ACCENT,
            highlightbackground=BORDER,
            highlightthickness=1,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=10,
            pady=4,
            cursor="hand2",
            command=self.open_codegraph_dialog,
        ).pack(side="left", padx=(0, 6))

        tk.Button(
            controls,
            text="↥ Import notes...",
            bg=CARD,
            fg=FG,
            activebackground=ACCENT,
            highlightbackground=BORDER,
            highlightthickness=1,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=10,
            pady=4,
            cursor="hand2",
            command=self._import_notes_dialog,
        ).pack(side="left", padx=(0, 6))

        tk.Button(
            controls,
            text="⚙",
            bg=CARD,
            fg=FG,
            activebackground=ACCENT,
            highlightbackground=BORDER,
            highlightthickness=1,
            relief="flat",
            font=self.fonts.ui_sm,
            padx=8,
            pady=3,
            cursor="hand2",
            command=self.open_settings,
        ).pack(side="left")

        self.quota_pill = tk.Label(topbar, text="AGY Local · Ready", bg=BG, fg=MUTED, font=self.fonts.ui_xs)
        self.quota_pill.pack(side="left", pady=14)

        # Center stack (Graph Canvas OR Chains Table)
        self.home_center = tk.Frame(self.home_container, bg=BG)
        self.home_center.pack(fill="both", expand=True)

        self.graph_canvas = KnowledgeGraphCanvas(
            self.home_center,
            self.fonts,
            on_open_chat=self.open_session,
            on_delete_target=self._delete_graph_target,
            on_commit_positions=self._commit_positions,
            on_study_node=self._study_node_in_new_session,
            on_practice_cluster=self._practice_cluster_nodes,
            on_relayout=self._relayout_graph,
        )
        self.chains_table = ChainsTableView(
            self.home_center,
            self.fonts,
            on_delete_chain=self._delete_graph_target,
        )
        self.graph_canvas.pack(fill="both", expand=True)

        # Bottom Floating Composer (matches knowledge-graph.png)
        comp_wrap = tk.Frame(self.home_container, bg=BG, padx=64, pady=14)
        comp_wrap.pack(fill="x")

        comp_card = tk.Frame(comp_wrap, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=14, pady=10)
        comp_card.pack(fill="x")

        top_inp = tk.Frame(comp_card, bg=CARD)
        top_inp.pack(fill="x")
        self.home_prompt_entry = tk.Entry(
            top_inp,
            bg=CARD,
            fg=FG,
            insertbackground=FG,
            relief="flat",
            font=(self.fonts.prose_family, 14),
        )
        self.home_prompt_entry.pack(side="left", fill="x", expand=True, ipady=4)
        self._set_home_placeholder()
        self.home_prompt_entry.bind("<FocusIn>", self._clear_home_placeholder)
        self.home_prompt_entry.bind("<FocusOut>", self._restore_home_placeholder)
        self.home_prompt_entry.bind("<Return>", lambda _e: self._submit_home_composer())

        tk.Button(
            top_inp,
            text="↵",
            bg=ACCENT,
            fg=FG,
            activebackground="#3A3A3A",
            relief="flat",
            font=self.fonts.ui_sm,
            padx=12,
            pady=4,
            cursor="hand2",
            command=self._submit_home_composer,
        ).pack(side="right", padx=(10, 0))

        # Composer control strip
        ctrl_strip = tk.Frame(comp_wrap, bg=BG, pady=8)
        ctrl_strip.pack(fill="x")

        mode_pill = tk.Frame(ctrl_strip, bg=CARD, highlightbackground=BORDER_SUBTLE, highlightthickness=1, padx=4, pady=2)
        mode_pill.pack(side="left")
        self.teach_mode_btn = tk.Label(mode_pill, text="TEACH", bg=ACCENT, fg=FG, font=self.fonts.ui_xs, padx=8, pady=3, cursor="hand2")
        self.teach_mode_btn.pack(side="left")
        self.practice_mode_btn = tk.Label(mode_pill, text="PRACTICE", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, padx=8, pady=3, cursor="hand2")
        self.practice_mode_btn.pack(side="left")
        self.teach_mode_btn.bind("<Button-1>", lambda _e: self._set_composer_mode("TEACH"))
        self.practice_mode_btn.bind("<Button-1>", lambda _e: self._set_composer_mode("PRACTICE"))

        # Attached CodeGraph indicator pill
        self.attach_cg_btn = tk.Label(
            ctrl_strip,
            text="◈ Attach CodeGraph context",
            bg=CARD,
            fg=MUTED,
            highlightbackground=BORDER_SUBTLE,
            highlightthickness=1,
            font=self.fonts.ui_xs,
            padx=10,
            pady=4,
            cursor="hand2",
        )
        self.attach_cg_btn.pack(side="left", padx=10)
        self.attach_cg_btn.bind("<Button-1>", lambda _e: self.open_codegraph_dialog())

        # Model + Effort pickers on right
        pickers = tk.Frame(ctrl_strip, bg=BG)
        pickers.pack(side="right")

        strong_slot = (self.resolved_settings.get("models") or {}).get("strong", {})
        init_m = (strong_slot.get("model") or {}).get("id") or "gemini-4-neon-high"
        init_e = strong_slot.get("thinkingLevel") or "high"
        if init_e == "off":
            init_e = "medium"

        self.home_model_var = tk.StringVar(value=init_m)
        self.home_model_combo = ttk.Combobox(
            pickers,
            textvariable=self.home_model_var,
            values=[m["id"] for m in self.available_models],
            state="readonly",
            width=22,
        )
        self.home_model_combo.pack(side="left", padx=(0, 8))

        tk.Label(pickers, text="Effort:", bg=BG, fg=MUTED, font=self.fonts.ui_xs).pack(side="left", padx=(0, 4))
        self.home_effort_var = tk.StringVar(value=init_e)
        self.home_effort_combo = ttk.Combobox(
            pickers,
            textvariable=self.home_effort_var,
            values=["low", "medium", "high", "xhigh", "max"],
            state="readonly",
            width=8,
        )
        self.home_effort_combo.pack(side="left")

    def _on_sess_search_change(self) -> None:
        val = self._sess_search_ph.get_value().strip() if hasattr(self, "_sess_search_ph") else ""
        if hasattr(self, "sess_clear_btn"):
            if val:
                self.sess_clear_btn.pack(side="right")
            else:
                self.sess_clear_btn.pack_forget()
        self._render_session_list()

    def _on_node_search_change(self) -> None:
        val = self._node_search_ph.get_value().strip() if hasattr(self, "_node_search_ph") else ""
        if hasattr(self, "node_clear_btn"):
            if val:
                self.node_clear_btn.pack(side="right")
            else:
                self.node_clear_btn.pack_forget()
        self.graph_canvas.set_search_query(val)

    # ─── Placeholders & Toggles ───────────────────────────────────────────────

    def _set_home_placeholder(self) -> None:
        self._placeholder_active = True
        self.home_prompt_entry.delete(0, "end")
        self.home_prompt_entry.insert(0, "What do you want to learn?")
        self.home_prompt_entry.configure(fg=MUTED)

    def _clear_home_placeholder(self, _e: tk.Event) -> None:
        if getattr(self, "_placeholder_active", False):
            self._placeholder_active = False
            self.home_prompt_entry.delete(0, "end")
            self.home_prompt_entry.configure(fg=FG)

    def _restore_home_placeholder(self, _e: tk.Event) -> None:
        if not self.home_prompt_entry.get().strip():
            self._set_home_placeholder()

    def _set_composer_mode(self, mode: str) -> None:
        self.composer_mode = mode
        if mode == "TEACH":
            self.teach_mode_btn.configure(bg=ACCENT, fg=FG)
            self.practice_mode_btn.configure(bg=CARD, fg=MUTED)
        else:
            self.teach_mode_btn.configure(bg=CARD, fg=MUTED)
            self.practice_mode_btn.configure(bg=ACCENT, fg=FG)

    def toggle_sidebar(self) -> None:
        if self.sidebar_visible:
            self.sidebar.pack_forget()
            self.sidebar_visible = False
            self.open_sb_btn.place(x=10, y=10)
        else:
            self.open_sb_btn.place_forget()
            self.sidebar.pack(side="left", fill="y", before=self.content)
            self.sidebar_visible = True

    def _set_session_tab(self, tab: str) -> None:
        self.session_filter_tab = tab
        self._style_session_tabs()
        self._render_session_list()

    def _style_session_tabs(self) -> None:
        for t, lbl in self._tab_btns.items():
            lbl.configure(bg=ACCENT if t == self.session_filter_tab else BG, fg=FG if t == self.session_filter_tab else MUTED)

    # ─── Navigation ───────────────────────────────────────────────────────────

    def _hide_all_content(self) -> None:
        self.home_container.pack_forget()
        self.session_view.pack_forget()
        self.practice_view.pack_forget()

    def show_graph(self) -> None:
        self._hide_all_content()
        self.active_mode = "graph"
        self.active_chat_id = None
        self.chains_table.pack_forget()
        self.graph_canvas.pack(fill="both", expand=True)
        self.chains_btn.configure(text="≡ Chains", fg=FG)
        self.home_container.pack(fill="both", expand=True)
        self._refresh_graph_view()
        self._render_session_list()

    def _toggle_chains_view(self) -> None:
        if self.active_mode == "chains":
            self.show_graph()
        else:
            self._hide_all_content()
            self.active_mode = "chains"
            self.graph_canvas.pack_forget()
            self.chains_table.pack(fill="both", expand=True)
            self.chains_btn.configure(text="◈ Graph", fg=AMBER)
            self.home_container.pack(fill="both", expand=True)
            self._refresh_graph_view()

    def show_practice(self) -> None:
        self._hide_all_content()
        self.active_mode = "practice"
        self.active_chat_id = None
        nodes = self.storage.get_nodes()
        chains = self.storage.get_chains()
        view = derive_view(nodes, chains, self.storage.source_titles_map())
        self.practice_view.refresh(nodes, view["clusters"], self.storage.list_practice_sets())
        self.practice_view.pack(fill="both", expand=True)
        self._render_session_list()

    def open_session(self, chat_id: str) -> None:
        chat = self.storage.get_chat(chat_id)
        if not chat:
            return
        self._hide_all_content()
        self.active_mode = "session"
        self.active_chat_id = chat_id
        self.session_view.load_chat(chat, is_running=self.orchestrator.is_turn_running(chat_id))
        self.session_view.pack(fill="both", expand=True)
        self._render_session_list()

    def _focus_new_teaching(self) -> None:
        self.show_graph()
        self.home_prompt_entry.focus_set()

    # ─── Data Refresh & Actions ───────────────────────────────────────────────

    def _refresh_all_views(self, refit_graph: bool = False) -> None:
        self._refresh_graph_view(refit=refit_graph)
        self._render_session_list()
        self._render_jobs_dock()

    def _refresh_graph_view(self, refit: bool = False) -> None:
        nodes = self.storage.get_nodes()
        chains = self.storage.get_chains()
        titles = self.storage.source_titles_map()
        view = derive_view(nodes, chains, titles)
        positions = self.storage.get_positions()
        self.graph_canvas.set_data(view, positions, self.render_settings, titles, refit=refit)
        self.chains_table.set_data(nodes, view["chains"], titles)

    def _render_session_list(self) -> None:
        for w in self.sess_list_frame.winfo_children():
            w.destroy()
        q = self._sess_search_ph.get_value().strip().lower() if hasattr(self, "_sess_search_ph") else ""
        chats = self.storage.list_chats()
        shown_any = False

        for chat in chats:
            cid = chat["id"]
            kind = str(chat.get("kind", "teach"))
            if not matches_session_filter(kind, self.session_filter_tab):
                continue
            title = str(chat.get("title", cid))
            if q and q not in title.lower():
                continue

            shown_any = True
            is_sel = cid == self.active_chat_id and self.active_mode == "session"
            bg_col = ACCENT if is_sel else BG
            row = tk.Frame(self.sess_list_frame, bg=bg_col, padx=8, pady=6, cursor="hand2")
            row.pack(fill="x", pady=1)

            top_line = tk.Frame(row, bg=bg_col)
            top_line.pack(fill="x")

            actions = tk.Frame(top_line, bg=bg_col)
            actions.pack(side="right")
            ren_btn = tk.Label(actions, text="✎", bg=bg_col, fg=MUTED, font=self.fonts.ui_xs, cursor="hand2", padx=3)
            ren_btn.pack(side="left")
            ren_btn.bind("<Button-1>", lambda _e, c=cid, cur=title: self._rename_session(c, cur))
            del_btn = tk.Label(actions, text="✕", bg=bg_col, fg=MUTED, font=self.fonts.ui_xs, cursor="hand2", padx=3)
            del_btn.pack(side="left")
            del_btn.bind("<Button-1>", lambda _e, c=cid, cur=title: self._delete_session(c, cur))

            t_lbl = tk.Label(
                top_line,
                text=truncate_text(title, 17),
                bg=bg_col,
                fg=FG,
                font=(self.fonts.prose_family, 11, "bold" if is_sel else "normal"),
                anchor="w",
            )
            t_lbl.pack(side="left", fill="x", expand=True)
            HoverTooltip(t_lbl, font=self.fonts.ui_xs).attach(title)

            msgs = chat.get("messages", [])
            waiting = False
            if msgs:
                for p in msgs[-1].get("parts", []):
                    if p.get("type") in ("tool-quiz", "tool-ask_user_question") and p.get("state") != "output-available":
                        waiting = True
            sub = "Waiting for your answer" if waiting else str(chat.get("updatedAt", ""))[:10]
            s_lbl = tk.Label(row, text=sub, bg=bg_col, fg=AMBER if waiting else MUTED, font=self.fonts.ui_xs, anchor="w")
            s_lbl.pack(fill="x")

            for w in (row, top_line, t_lbl, s_lbl):
                w.bind("<Button-1>", lambda _e, c=cid: self.open_session(c))

        if self.session_filter_tab in ("PRACTICE", "ALL"):
            psets = self.storage.list_practice_sets()
            filtered_psets = [p for p in psets if not q or q in str(p.get("title", "")).lower()]
            if filtered_psets:
                if self.session_filter_tab == "ALL" and shown_any:
                    tk.Label(self.sess_list_frame, text="PRACTICE SETS", bg=BG, fg=MUTED, font=self.fonts.ui_xs, anchor="w", padx=8, pady=6).pack(fill="x")
                for ps in filtered_psets:
                    shown_any = True
                    pid = ps["id"]
                    ptitle = str(ps.get("title", pid))
                    is_ps_sel = (
                        self.active_mode == "practice"
                        and self.practice_view.current_set is not None
                        and self.practice_view.current_set.get("id") == pid
                    )
                    bg_col = ACCENT if is_ps_sel else BG
                    prow = tk.Frame(self.sess_list_frame, bg=bg_col, padx=8, pady=6, cursor="hand2")
                    prow.pack(fill="x", pady=1)
                    pt_lbl = tk.Label(
                        prow,
                        text=truncate_text(ptitle, 24),
                        bg=bg_col,
                        fg=FG,
                        font=(self.fonts.prose_family, 11, "bold" if is_ps_sel else "normal"),
                        anchor="w",
                    )
                    pt_lbl.pack(fill="x")
                    HoverTooltip(pt_lbl, font=self.fonts.ui_xs).attach(ptitle)
                    ps_sub = tk.Label(
                        prow,
                        text=f"Practice · {len(ps.get('problems', []))} problems",
                        bg=bg_col,
                        fg=AMBER if is_ps_sel else MUTED,
                        font=self.fonts.ui_xs,
                        anchor="w",
                    )
                    ps_sub.pack(fill="x")
                    for w in (prow, pt_lbl, ps_sub):
                        w.bind("<Button-1>", lambda _e, p_id=pid: self._open_practice_set(p_id))

        if not shown_any:
            tk.Label(
                self.sess_list_frame,
                text="No matching sessions.",
                bg=BG,
                fg="#5E5E5E",
                font=self.fonts.ui_xs,
                anchor="w",
                padx=8,
                pady=10,
            ).pack(fill="x")

    def _open_practice_set(self, set_id: str) -> None:
        self.show_practice()
        self.practice_view.select_set_by_id(set_id)
        self._render_session_list()

    def _rename_session(self, chat_id: str, current_title: str) -> None:
        new_name = simpledialog.askstring("Rename Session", "Session title:", initialvalue=current_title, parent=self.root)
        if new_name and new_name.strip():
            self.storage.rename_chat(chat_id, new_name)
            if self.active_mode == "session" and self.active_chat_id == chat_id:
                updated = self.storage.get_chat(chat_id)
                if updated:
                    self.session_view.load_chat(updated, is_running=self.orchestrator.is_turn_running(chat_id))
            self._render_session_list()

    def _delete_session(self, chat_id: str, current_title: str) -> None:
        if not messagebox.askyesno("Delete Session", f"Delete session '{current_title}'?", parent=self.root):
            return
        self.storage.delete_chat(chat_id)
        if self.active_chat_id == chat_id:
            self.show_graph()
        else:
            self._render_session_list()

    def _render_jobs_dock(self) -> None:
        for w in self.jobs_box.winfo_children():
            w.destroy()
        jobs = self.orchestrator.list_jobs()
        hdr = tk.Frame(self.jobs_box, bg=BG)
        hdr.pack(fill="x")
        tk.Label(hdr, text="BACKGROUND AGENTS", bg=BG, fg=MUTED, font=self.fonts.ui_xs).pack(side="left")
        tk.Label(hdr, text=str(len(jobs)), bg=BG, fg=MUTED, font=self.fonts.ui_xs).pack(side="right")

        if not jobs:
            tk.Label(self.jobs_box, text="Idle", bg=BG, fg="#5E5E5E", font=self.fonts.ui_xs, anchor="w").pack(fill="x", pady=(4, 0))
            return

        for job in jobs[:4]:
            row = tk.Frame(self.jobs_box, bg=BG, pady=2)
            row.pack(fill="x")
            st_col = AMBER if job["status"] == "running" else (SUCCESS if job["status"] == "done" else DANGER)
            tk.Label(row, text=f"{job['title'][:18]}", bg=BG, fg=FG, font=self.fonts.ui_xs).pack(side="left")
            tk.Label(row, text=f"{job['elapsed']}s · {job['status']}", bg=BG, fg=st_col, font=self.fonts.ui_xs).pack(side="right")
            if job["status"] == "running":
                jid = job["id"]
                ab = tk.Label(row, text="✕", bg=BG, fg=DANGER, font=self.fonts.ui_xs, cursor="hand2", padx=4)
                ab.pack(side="right")
                ab.bind("<Button-1>", lambda _e, j=jid: self.orchestrator.abort_job(j))

    def _tick_jobs_timer(self) -> None:
        if any(j["status"] == "running" for j in self.orchestrator.list_jobs()):
            self._render_jobs_dock()
        self.root.after(1000, self._tick_jobs_timer)

    def _submit_home_composer(self) -> None:
        if getattr(self, "_placeholder_active", False):
            return
        topic = self.home_prompt_entry.get().strip()
        if not topic:
            return
        if self.composer_mode == "PRACTICE":
            self._set_home_placeholder()
            self.show_practice()
            self.practice_view.select_topic_and_maybe_generate(topic)
            return

        self._set_home_placeholder()
        cid = _new_chat_id()
        now = _now_iso()
        repo_path = ""
        extra_cg = None
        if self.attached_codegraph:
            repo_path, _q, extra_cg = self.attached_codegraph
            self.attached_codegraph = None
            self.attach_cg_btn.configure(text="◈ Attach CodeGraph context", fg=MUTED)
        else:
            repo_path = str((self.resolved_settings.get("agent") or {}).get("codegraph", {}).get("defaultRepo") or "")

        chat = {
            "id": cid,
            "title": topic[:54],
            "kind": "teach",
            "createdAt": now,
            "updatedAt": now,
            "agyConversationId": None,
            "repoPath": repo_path,
            "settings": {
                "model": {"provider": "antigravity-cli", "id": self.home_model_var.get()},
                "thinkingLevel": self.home_effort_var.get(),
            },
            "usage": {"inputTokens": 0, "outputTokens": 0},
            "planTree": {"nodes": [], "edges": [], "version": 0},
            "messages": [],
        }
        self.storage.save_chat(chat)
        self.open_session(cid)
        self._start_session_turn(cid, topic, codegraph_context=extra_cg)

    def _start_session_turn(
        self,
        chat_id: str,
        user_text: str | None,
        codegraph_context: str | None = None,
        turn_input: str | None = None,
    ) -> None:
        self._last_turn_args[chat_id] = (user_text, turn_input, codegraph_context)
        self.session_view.set_running(True)

        def _delta(chunk: str) -> None:
            self.root.after(0, lambda c=chunk: self.session_view.append_stream_delta(c))

        def _done(ok: bool, err: str) -> None:
            def _ui() -> None:
                updated = self.storage.get_chat(chat_id)
                if updated and self.active_chat_id == chat_id:
                    self.session_view.load_chat(updated, is_running=False)
                if not ok and err and err != "Aborted.":
                    if self.active_mode == "session" and self.active_chat_id == chat_id:
                        self.session_view.show_error(err)
                    else:
                        messagebox.showwarning("Antigravity CLI", err, parent=self.root)
                self._render_session_list()
            self.root.after(0, _ui)

        self.orchestrator.run_chat_turn(
            chat_id,
            user_text=user_text,
            codegraph_context=codegraph_context,
            turn_input=turn_input,
            on_delta=_delta,
            on_done=_done,
        )

    def _on_retry_session_turn(self, chat_id: str) -> None:
        user_text, turn_input, codegraph_context = self._last_turn_args.get(chat_id, (None, None, None))
        self._start_session_turn(
            chat_id,
            user_text=None,
            turn_input=turn_input or user_text,
            codegraph_context=codegraph_context,
        )

    def _on_session_send(self, chat_id: str, text: str) -> None:
        self._start_session_turn(chat_id, text)

    def _on_session_answer(self, chat_id: str, tool_call_id: str, verdict: dict[str, Any]) -> None:
        chat = self.storage.get_chat(chat_id)
        if not chat:
            return
        for msg in chat.get("messages", []):
            for part in msg.get("parts", []):
                if part.get("toolCallId") == tool_call_id:
                    part["state"] = "output-available"
                    part["output"] = verdict
        chat["updatedAt"] = _now_iso()
        self.storage.save_chat(chat)
        self.session_view.load_chat(chat, is_running=True)
        summary = (
            f"Learner answered toolCallId={tool_call_id}: "
            f"verdict={verdict.get('verdict', 'answered')}, "
            f"selected={verdict.get('selected')}, "
            f"confidence={verdict.get('confidence', '')}%, "
            f"thinking=\"{verdict.get('thinking', '')}\""
        )
        self._start_session_turn(chat_id, user_text=None, turn_input=summary)

    def _on_update_session_model(self, chat_id: str, model_id: str, effort: str) -> None:
        chat = self.storage.get_chat(chat_id)
        if not chat:
            return
        chat["settings"] = {"model": {"provider": "antigravity-cli", "id": model_id}, "thinkingLevel": effort}
        self.storage.save_chat(chat)
        self.session_view.load_chat(chat, is_running=self.orchestrator.is_turn_running(chat_id))

    def _on_extract_session_now(self, chat_id: str) -> None:
        chat = self.storage.get_chat(chat_id)
        if chat:
            self.orchestrator.trigger_chat_extraction(chat_id, chat.get("title", chat_id))

    def _delete_graph_target(self, target_id: str) -> None:
        if not messagebox.askyesno("Delete from Knowledge Graph", f"Delete {target_id} and dependent chains?", parent=self.root):
            return
        self.storage.delete_graph_target(target_id)
        self._refresh_graph_view(refit=False)

    def _commit_positions(self, positions: dict[str, dict[str, float]]) -> None:
        self.storage.save_positions(positions)

    def _import_notes_dialog(self) -> None:
        path = filedialog.askopenfilename(
            parent=self.root,
            title="Import Markdown / Text Notes into Knowledge Graph",
            filetypes=[("Markdown / Text", "*.md *.txt *.org"), ("All files", "*.*")],
        )
        if not path:
            return
        text = Path(path).read_text(encoding="utf-8", errors="replace")
        sid = make_source_id_for_path(path)
        self.orchestrator.import_text_into_graph(sid, Path(path).name, text, kind="notes-import")

    def open_codegraph_dialog(self, chat_id: str | None = None) -> None:
        initial_repo = ""
        if chat_id:
            ch = self.storage.get_chat(chat_id)
            if ch:
                initial_repo = str(ch.get("repoPath") or "")
        if not initial_repo:
            initial_repo = str((self.resolved_settings.get("agent") or {}).get("codegraph", {}).get("defaultRepo") or "")

        def _attach(repo: str, query: str, snippet: str) -> None:
            if chat_id:
                ch = self.storage.get_chat(chat_id)
                if ch:
                    ch["repoPath"] = repo
                    self.storage.save_chat(ch)
                    self._start_session_turn(
                        chat_id,
                        f"Let's study `{query}` from the attached codebase using this CodeGraph trace.",
                        codegraph_context=snippet,
                    )
                    return
            self.attached_codegraph = (repo, query, snippet)
            self.attach_cg_btn.configure(text=f"◈ CodeGraph: {query[:24]} ✓", fg=SUCCESS)

        def _extract(repo: str, query: str, snippet: str) -> None:
            sid = make_source_id_for_path(f"{repo}::{query}")
            self.orchestrator.import_text_into_graph(sid, f"CodeGraph: {query}", snippet, kind="codegraph-import")

        CodeGraphDialog(
            self.root,
            self.fonts,
            initial_repo=initial_repo,
            on_attach_to_session=_attach,
            on_extract_to_graph=_extract,
        )

    def _study_node_in_new_session(self, node: dict[str, Any]) -> None:
        name = str(node.get("name") or "Concept").strip()
        stmt = str(node.get("statement") or "").strip()
        cid = _new_chat_id()
        now = _now_iso()
        repo_path = str((self.resolved_settings.get("agent") or {}).get("codegraph", {}).get("defaultRepo") or "")
        chat = {
            "id": cid,
            "title": name[:54],
            "kind": "teach",
            "createdAt": now,
            "updatedAt": now,
            "agyConversationId": None,
            "repoPath": repo_path,
            "settings": {
                "model": {"provider": "antigravity-cli", "id": self.home_model_var.get()},
                "thinkingLevel": self.home_effort_var.get(),
            },
            "usage": {"inputTokens": 0, "outputTokens": 0},
            "planTree": {"nodes": [], "edges": [], "version": 0},
            "messages": [],
        }
        self.storage.save_chat(chat)
        self.open_session(cid)
        prompt = f"Teach me deeply about **{name}**" + (f": {stmt}" if stmt else "")
        self._start_session_turn(cid, prompt)

    def _practice_cluster_nodes(self, title: str, props: list[dict[str, Any]]) -> None:
        self.show_practice()
        self.practice_view.select_topic_and_maybe_generate(title, custom_props=props)

    def _relayout_graph(self) -> None:
        self.orchestrator.relayout_graph()
        self._refresh_graph_view(refit=True)

    def open_settings(self) -> None:
        def _save(new_user: dict[str, Any], new_render: dict[str, Any]) -> None:
            self.resolved_settings = self.storage.save_settings(new_user)
            self.render_settings = self.storage.save_render_settings(new_render)
            ap = self.resolved_settings.get("appearance", {})
            self.fonts = ThemeFonts(
                self.root,
                prose_size=int(ap.get("proseFontSize", 16)),
                serif_titles=bool(ap.get("sessionNameSerif", True)),
            )
            self.graph_canvas.update_fonts(self.fonts)
            self.chains_table.update_fonts(self.fonts)
            self.session_view.update_fonts(self.fonts)
            self.practice_view.update_fonts(self.fonts)
            self._refresh_graph_view(refit=False)
            self._render_session_list()
            if self.active_mode == "session" and self.active_chat_id:
                ch = self.storage.get_chat(self.active_chat_id)
                if ch:
                    self.session_view.load_chat(ch, is_running=self.orchestrator.is_turn_running(self.active_chat_id))

        SettingsDialog(
            self.root,
            self.fonts,
            self.resolved_settings,
            self.render_settings,
            self.available_models,
            self.usage_rows,
            on_save=_save,
            on_models_refreshed=self._on_agy_refreshed,
        )

    def _on_agy_refreshed(self, models: list[dict[str, str]], usage: list[dict[str, str]]) -> None:
        self.available_models = models
        self.usage_rows = usage
        self.home_model_combo.configure(values=[m["id"] for m in models])
        self.session_view.set_available_models(models)
        if usage:
            first = usage[0]
            self.quota_pill.configure(text=f"AGY · {first['pool']}: {first['remaining']}")

    def _start_background_agy_probe(self) -> None:
        def _work() -> None:
            models, ok1, _ = agy_client.list_models(timeout=12)
            usage, ok2, _ = agy_client.get_usage(timeout=12)
            if ok1 or ok2:
                self.root.after(0, lambda: self._on_agy_refreshed(models, usage))

        threading.Thread(target=_work, daemon=True).start()

    def _on_orchestrator_event(self, event_name: str, _payload: Any) -> None:
        def _ui() -> None:
            if event_name == "jobs_changed":
                self._render_jobs_dock()
            elif event_name == "graph_updated":
                self._refresh_graph_view(refit=False)
            elif event_name in ("chat_updated", "turn_finished"):
                self._render_session_list()
        self.root.after(0, _ui)
