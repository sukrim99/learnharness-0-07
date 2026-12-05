"""Interactive CodeGraph Explorer dialog/panel for codebase search & verbatim source reading."""

from __future__ import annotations

from pathlib import Path
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from typing import Any, Callable

from engine import codegraph_bridge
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


class CodeGraphDialog(tk.Toplevel):
    """Explore codebase symbols and call paths with local `codegraph` CLI and attach to sessions or graph."""

    def __init__(
        self,
        parent: tk.Misc,
        fonts: ThemeFonts,
        initial_repo: str = "",
        on_attach_to_session: Callable[[str, str, str], None] | None = None,
        on_extract_to_graph: Callable[[str, str, str], None] | None = None,
    ) -> None:
        super().__init__(parent)
        self.title("CodeGraph Explorer")
        self.configure(bg=BG)
        self.geometry("920x640")
        self.minsize(720, 480)
        self.fonts = fonts
        self.on_attach_to_session = on_attach_to_session
        self.on_extract_to_graph = on_extract_to_graph

        # Default to current workspace root if .codegraph exists
        default_ws = Path(__file__).resolve().parent.parent.parent
        repo = initial_repo.strip() or str(default_ws)
        self.repo_var = tk.StringVar(value=repo)
        self.query_var = tk.StringVar()
        self.status_var = tk.StringVar(value="Checking CodeGraph index...")
        self.last_result: codegraph_bridge.CodeGraphResult | None = None

        self._build_ui()
        apply_dark_titlebar(self)
        self.bind("<Escape>", lambda _e: self.destroy())
        self._refresh_status()

    def _build_ui(self) -> None:
        top = tk.Frame(self, bg=BG, padx=16, pady=12)
        top.pack(fill="x")

        tk.Label(top, text="CodeGraph Explorer", bg=BG, fg=FG, font=self.fonts.title_sm).pack(side="left")
        self.status_lbl = tk.Label(top, textvariable=self.status_var, bg=BG, fg=MUTED, font=self.fonts.ui_xs)
        self.status_lbl.pack(side="right")

        repo_row = tk.Frame(self, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=10, pady=8)
        repo_row.pack(fill="x", padx=16, pady=(0, 8))
        tk.Label(repo_row, text="REPO", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left", padx=(0, 8))
        tk.Entry(
            repo_row,
            textvariable=self.repo_var,
            bg=CARD,
            fg=FG,
            insertbackground=FG,
            relief="flat",
            font=self.fonts.ui_sm,
        ).pack(side="left", fill="x", expand=True)
        tk.Button(
            repo_row,
            text="Browse...",
            bg=ACCENT,
            fg=FG,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=10,
            pady=4,
            cursor="hand2",
            command=self._browse_repo,
        ).pack(side="left", padx=(8, 4))
        self.init_btn = tk.Button(
            repo_row,
            text="Index / Sync",
            bg=ACCENT,
            fg=AMBER,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=10,
            pady=4,
            cursor="hand2",
            command=self._sync_index,
        )
        self.init_btn.pack(side="left")

        search_row = tk.Frame(self, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=10, pady=8)
        search_row.pack(fill="x", padx=16, pady=(0, 8))
        tk.Label(search_row, text="QUERY", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left", padx=(0, 8))
        q_entry = tk.Entry(
            search_row,
            textvariable=self.query_var,
            bg=CARD,
            fg=FG,
            insertbackground=FG,
            relief="flat",
            font=self.fonts.prose,
        )
        q_entry.pack(side="left", fill="x", expand=True)
        q_entry.bind("<Return>", lambda _e: self._run_explore())

        self.explore_btn = tk.Button(
            search_row,
            text="Explore",
            bg=FG,
            fg=BG,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=12,
            pady=5,
            cursor="hand2",
            command=self._run_explore,
        )
        self.explore_btn.pack(side="left", padx=(8, 4))
        self.query_btn = tk.Button(
            search_row,
            text="Query Symbols",
            bg=ACCENT,
            fg=FG,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=10,
            pady=5,
            cursor="hand2",
            command=self._run_query,
        )
        self.query_btn.pack(side="left")

        # Output pane
        out_frame = tk.Frame(self, bg=CARD_DARK, highlightbackground=BORDER_SUBTLE, highlightthickness=1)
        out_frame.pack(fill="both", expand=True, padx=16, pady=(0, 10))
        self.output_text = tk.Text(
            out_frame,
            bg=CARD_DARK,
            fg=FG,
            insertbackground=FG,
            relief="flat",
            font=self.fonts.ui_sm,
            wrap="none",
            padx=12,
            pady=10,
        )
        ysb = ttk.Scrollbar(out_frame, orient="vertical", command=self.output_text.yview, style="Vertical.TScrollbar")
        xsb = ttk.Scrollbar(out_frame, orient="horizontal", command=self.output_text.xview, style="Horizontal.TScrollbar")
        self.output_text.configure(yscrollcommand=ysb.set, xscrollcommand=xsb.set)
        ysb.pack(side="right", fill="y")
        xsb.pack(side="bottom", fill="x")
        self.output_text.pack(fill="both", expand=True)
        bind_mousewheel_scoped(out_frame, self.output_text)
        self._set_output(
            "Enter a symbol name, file path, or architectural question (e.g. 'settle_layout', 'agy_client', 'merge_findings').\n"
            "CodeGraph returns verbatim source code and call paths in one shot."
        )

        # Bottom action buttons
        bot = tk.Frame(self, bg=BG, padx=16, pady=10)
        bot.pack(fill="x")
        self.files_lbl = tk.Label(bot, text="", bg=BG, fg=MUTED, font=self.fonts.ui_xs, anchor="w")
        self.files_lbl.pack(side="left", fill="x", expand=True)

        self.copy_btn = tk.Button(
            bot,
            text="Copy output",
            bg=CARD,
            fg=MUTED,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=10,
            pady=6,
            cursor="hand2",
            command=self._copy_output,
        )
        self.copy_btn.pack(side="right", padx=(8, 0))

        if self.on_extract_to_graph:
            tk.Button(
                bot,
                text="Extract to Knowledge Graph",
                bg=ACCENT,
                fg=FG,
                relief="flat",
                font=self.fonts.ui_xs,
                padx=12,
                pady=6,
                cursor="hand2",
                command=self._extract_to_graph,
            ).pack(side="right", padx=(8, 0))

        if self.on_attach_to_session:
            tk.Button(
                bot,
                text="Teach with this Code in Session →",
                bg=FG,
                fg=BG,
                relief="flat",
                font=self.fonts.ui_xs,
                padx=12,
                pady=6,
                cursor="hand2",
                command=self._attach_to_session,
            ).pack(side="right")

    def _set_output(self, text: str) -> None:
        self.output_text.configure(state="normal")
        self.output_text.delete("1.0", "end")
        self.output_text.insert("1.0", text)
        self.output_text.configure(state="disabled")

    def _browse_repo(self) -> None:
        chosen = filedialog.askdirectory(parent=self, initialdir=self.repo_var.get() or None)
        if chosen:
            self.repo_var.set(chosen)
            self._refresh_status()

    def _refresh_status(self) -> None:
        repo = self.repo_var.get().strip()
        self.status_var.set("Checking index...")

        def _work() -> None:
            st = codegraph_bridge.get_status(repo)
            msg = "CodeGraph Indexed ✓" if st.get("indexed") else "Not indexed (fallback scan active)"
            col = SUCCESS if st.get("indexed") else AMBER
            self.after(0, lambda: (self.status_var.set(msg), self.status_lbl.configure(fg=col)))

        threading.Thread(target=_work, daemon=True).start()

    def _set_busy(self, busy: bool) -> None:
        st = "disabled" if busy else "normal"
        for b in (self.explore_btn, self.query_btn, self.init_btn):
            if b.winfo_exists():
                b.configure(state=st)

    def _copy_output(self) -> None:
        txt = self.output_text.get("1.0", "end").strip()
        if not txt:
            return
        self.clipboard_clear()
        self.clipboard_append(txt)
        self.copy_btn.configure(text="Copied ✓", fg=SUCCESS)
        self.after(1400, lambda: self.copy_btn.winfo_exists() and self.copy_btn.configure(text="Copy output", fg=MUTED))

    def _sync_index(self) -> None:
        repo = self.repo_var.get().strip()
        self.status_var.set("Indexing repository...")
        self.status_lbl.configure(fg=AMBER)
        self._set_busy(True)

        def _work() -> None:
            res = codegraph_bridge.sync_index(repo)
            self.after(0, lambda: self._on_sync_done(res))

        threading.Thread(target=_work, daemon=True).start()

    def _on_sync_done(self, res: codegraph_bridge.CodeGraphResult) -> None:
        self._set_busy(False)
        self._set_output(res.output or res.error or "Done.")
        self._refresh_status()

    def _run_explore(self) -> None:
        self._run_lookup(mode="explore")

    def _run_query(self) -> None:
        self._run_lookup(mode="query")

    def _run_lookup(self, mode: str) -> None:
        repo = self.repo_var.get().strip()
        q = self.query_var.get().strip()
        if not q:
            return
        self.status_var.set("Searching CodeGraph...")
        self.status_lbl.configure(fg=AMBER)
        self._set_busy(True)

        def _work() -> None:
            res = codegraph_bridge.explore(repo, q) if mode == "explore" else codegraph_bridge.query_symbols(repo, q)
            self.after(0, lambda: self._show_result(res))

        threading.Thread(target=_work, daemon=True).start()

    def _show_result(self, res: codegraph_bridge.CodeGraphResult) -> None:
        self._set_busy(False)
        self.last_result = res
        self._set_output(res.output or res.error or "No output.")
        mode_tag = "CodeGraph" if res.mode == "codegraph" else "Fallback Scan"
        self.status_var.set(f"{mode_tag} · {len(res.files_referenced)} file(s)")
        self.status_lbl.configure(fg=SUCCESS if res.ok else AMBER)
        self.files_lbl.configure(text=", ".join(res.files_referenced[:5]))

    def _attach_to_session(self) -> None:
        if not self.last_result or not self.on_attach_to_session:
            messagebox.showinfo("CodeGraph", "Run an Explore or Query search first.", parent=self)
            return
        snippet = codegraph_bridge.extract_code_context_snippet(self.last_result)
        self.on_attach_to_session(self.last_result.repo_path, self.last_result.query, snippet)
        self.destroy()

    def _extract_to_graph(self) -> None:
        if not self.last_result or not self.on_extract_to_graph:
            messagebox.showinfo("CodeGraph", "Run an Explore or Query search first.", parent=self)
            return
        snippet = codegraph_bridge.extract_code_context_snippet(self.last_result, max_chars=9000)
        self.on_extract_to_graph(self.last_result.repo_path, self.last_result.query, snippet)
        self.destroy()
