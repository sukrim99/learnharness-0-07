"""Practice view: generate reasoning problem sets from Knowledge Graph & get model feedback."""

from __future__ import annotations

import tkinter as tk
from tkinter import ttk
from typing import Any, Callable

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
    MUTED,
    SUCCESS,
    ThemeFonts,
    bind_mousewheel_scoped,
)


class PracticeView(tk.Frame):
    """Feedback-only strengthening problem sets built from Knowledge Graph domains."""

    def __init__(
        self,
        parent: tk.Widget,
        fonts: ThemeFonts,
        on_generate_set: Callable[[str, list[dict[str, Any]], Callable[[dict[str, Any] | None, str], None]], None],
        on_grade_answer: Callable[[str, str, str, Callable[[dict[str, Any] | None, str], None]], None],
    ) -> None:
        super().__init__(parent, bg=BG)
        self.fonts = fonts
        self.on_generate_set = on_generate_set
        self.on_grade_answer = on_grade_answer

        self.clusters: list[dict[str, Any]] = []
        self.nodes_by_id: dict[str, dict[str, Any]] = {}
        self.practice_sets: list[dict[str, Any]] = []
        self.current_set: dict[str, Any] | None = None
        self.status_var = tk.StringVar(value="Select a Knowledge Graph topic to generate practice problems.")
        self._wrap_px = 760
        self._resize_job: str | None = None

        self._build_ui()

    def _build_ui(self) -> None:
        hdr = tk.Frame(self, bg=BG, padx=24, pady=14)
        hdr.pack(fill="x")
        self.hdr_title_lbl = tk.Label(hdr, text="Practice — Strengthening", bg=BG, fg=FG, font=self.fonts.title_lg)
        self.hdr_title_lbl.pack(side="left")
        self.status_lbl = tk.Label(hdr, textvariable=self.status_var, bg=BG, fg=MUTED, font=self.fonts.ui_xs, justify="right")
        self.status_lbl.pack(side="right", padx=(16, 0))

        ctrl = tk.Frame(self, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=14, pady=10)
        ctrl.pack(fill="x", padx=24, pady=(0, 12))

        tk.Label(ctrl, text="DOMAIN", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left", padx=(0, 8))
        self.domain_var = tk.StringVar()
        self.domain_combo = ttk.Combobox(ctrl, textvariable=self.domain_var, state="readonly", width=34)
        self.domain_combo.pack(side="left", padx=(0, 10))

        self.gen_btn = tk.Button(
            ctrl,
            text="Generate Problem Set (AGY)",
            bg=FG,
            fg=BG,
            relief="flat",
            font=self.fonts.ui_xs,
            padx=12,
            pady=5,
            cursor="hand2",
            command=self._generate_clicked,
        )
        self.gen_btn.pack(side="left")

        tk.Label(ctrl, text="SAVED SETS", bg=CARD, fg=MUTED, font=self.fonts.ui_xs).pack(side="left", padx=(24, 8))
        self.set_var = tk.StringVar()
        self.set_combo = ttk.Combobox(ctrl, textvariable=self.set_var, state="readonly", width=28)
        self.set_combo.pack(side="left")
        self.set_combo.bind("<<ComboboxSelected>>", lambda _e: self._select_saved_set())

        # Scrollable problems container
        wrap = tk.Frame(self, bg=BG)
        wrap.pack(fill="both", expand=True, padx=24, pady=(0, 16))
        self.canvas = tk.Canvas(wrap, bg=BG, highlightthickness=0)
        self.vsb = ttk.Scrollbar(wrap, orient="vertical", command=self.canvas.yview, style="Vertical.TScrollbar")
        self.inner = tk.Frame(self.canvas, bg=BG)
        self.inner.bind("<Configure>", lambda _e: self.canvas.configure(scrollregion=self.canvas.bbox("all")))
        self._win_id = self.canvas.create_window((0, 0), window=self.inner, anchor="nw")
        self.canvas.bind("<Configure>", self._on_canvas_configure)
        self.canvas.configure(yscrollcommand=self.vsb.set)
        self.canvas.pack(side="left", fill="both", expand=True)
        self.vsb.pack(side="right", fill="y")
        bind_mousewheel_scoped(wrap, self.canvas)

    def _on_canvas_configure(self, event: tk.Event) -> None:
        self.canvas.itemconfigure(self._win_id, width=event.width)
        new_wrap = max(320, event.width - 72)
        if abs(new_wrap - self._wrap_px) >= 24:
            self._wrap_px = new_wrap
            if self._resize_job is not None:
                self.after_cancel(self._resize_job)
            self._resize_job = self.after(70, self._reflow_render)

    def _reflow_render(self) -> None:
        self._resize_job = None
        self._render_set()

    def update_fonts(self, fonts: ThemeFonts) -> None:
        self.fonts = fonts
        self.hdr_title_lbl.configure(font=self.fonts.title_lg)
        self.status_lbl.configure(font=self.fonts.ui_xs)
        self._render_set()

    def select_set_by_id(self, set_id: str) -> bool:
        for idx, pset in enumerate(self.practice_sets):
            if pset.get("id") == set_id:
                self.current_set = pset
                self.set_var.set(f"{pset['title']} · {pset['id']}")
                self.set_combo.current(idx)
                self._render_set()
                return True
        return False

    def select_topic_and_maybe_generate(self, topic: str, custom_props: list[dict[str, Any]] | None = None) -> None:
        clean = topic.strip()
        if not clean:
            return
        if custom_props:
            self._start_generate(clean, custom_props)
            return

        low = clean.lower()
        matched_idx = -1
        for i, cl in enumerate(self.clusters):
            if low in str(cl.get("label", "")).lower():
                matched_idx = i
                break

        if matched_idx >= 0:
            self.domain_combo.current(matched_idx)
            self._generate_clicked()
            return

        # Filter nodes matching topic, or fall back to synthetic proposition for custom topic
        matching_props = [
            n for n in self.nodes_by_id.values()
            if low in f"{n.get('name', '')} {n.get('statement', '')}".lower()
        ]
        if not matching_props:
            matching_props = [{"name": clean, "statement": f"Core concepts, reasoning, and edge cases of {clean}."}]
        self._start_generate(clean[:48], matching_props)

    def refresh(
        self,
        nodes: list[dict[str, Any]],
        clusters: list[dict[str, Any]],
        practice_sets: list[dict[str, Any]],
    ) -> None:
        self.nodes_by_id = {n["id"]: n for n in nodes}
        self.clusters = clusters
        self.practice_sets = practice_sets

        domain_names = [f"{c['label']} ({len(c['members'])} nodes)" for c in clusters]
        if nodes:
            domain_names.append(f"All Knowledge Graph ({len(nodes)} nodes)")
        self.domain_combo.configure(values=domain_names)
        if domain_names and not self.domain_var.get():
            self.domain_var.set(domain_names[0])

        set_labels = [f"{s['title']} · {s['id']}" for s in practice_sets]
        self.set_combo.configure(values=set_labels)
        if not self.current_set and practice_sets:
            self.current_set = practice_sets[0]
            self.set_var.set(set_labels[0])
        self._render_set()

    def _select_saved_set(self) -> None:
        idx = self.set_combo.current()
        if 0 <= idx < len(self.practice_sets):
            self.current_set = self.practice_sets[idx]
            self._render_set()

    def _generate_clicked(self) -> None:
        idx = self.domain_combo.current()
        if idx < 0:
            return
        if idx < len(self.clusters):
            cl = self.clusters[idx]
            props = [self.nodes_by_id[m] for m in cl["members"] if m in self.nodes_by_id]
            title = cl["label"]
        else:
            props = list(self.nodes_by_id.values())
            title = "Mixed Graph Practice"
        if not props:
            return
        self._start_generate(title, props)

    def _start_generate(self, title: str, props: list[dict[str, Any]]) -> None:
        self.status_var.set("Generating problems via Antigravity CLI...")
        self.status_lbl.configure(fg=AMBER)
        self.gen_btn.configure(state="disabled")

        def _done(pset: dict[str, Any] | None, err: str) -> None:
            def _ui() -> None:
                self.gen_btn.configure(state="normal")
                if pset:
                    self.current_set = pset
                    self.practice_sets.insert(0, pset)
                    self.set_combo.configure(values=[f"{s['title']} · {s['id']}" for s in self.practice_sets])
                    self.set_var.set(f"{pset['title']} · {pset['id']}")
                    self.status_var.set("Problem set ready.")
                    self.status_lbl.configure(fg=SUCCESS)
                    self._render_set()
                else:
                    self.status_var.set(f"Error: {err}")
                    self.status_lbl.configure(fg=DANGER)
            self.after(0, _ui)

        self.on_generate_set(title, props, _done)

    def _render_set(self) -> None:
        for w in self.inner.winfo_children():
            w.destroy()
        if not self.current_set:
            tk.Label(
                self.inner,
                text="Generate a problem set above to reason through propositions out loud.",
                bg=BG,
                fg=MUTED,
                font=self.fonts.prose,
            ).pack(anchor="w", pady=16)
            return

        for idx, prob in enumerate(self.current_set.get("problems", []), start=1):
            card = tk.Frame(self.inner, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=16, pady=12)
            card.pack(fill="x", pady=8)

            tk.Label(card, text=f"PROBLEM {idx}", bg=CARD, fg=AMBER, font=self.fonts.ui_xs, anchor="w").pack(fill="x")
            tk.Label(card, text=prob["prompt"], bg=CARD, fg=FG, font=self.fonts.prose_bold, wraplength=self._wrap_px, justify="left", anchor="w").pack(fill="x", pady=(4, 6))
            if prob.get("hint"):
                tk.Label(card, text=f"Hint: {prob['hint']}", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, wraplength=self._wrap_px, justify="left", anchor="w").pack(fill="x", pady=(0, 8))

            ans_box = tk.Text(card, height=4, bg=CARD_DARK, fg=FG, insertbackground=FG, relief="flat", font=(self.fonts.prose_family, 12), wrap="word", padx=10, pady=8)
            ans_box.pack(fill="x", pady=(0, 8))
            if prob.get("answer"):
                ans_box.insert("1.0", prob["answer"])

            pid = prob["id"]
            pset_id = self.current_set["id"]
            btn = tk.Button(
                card,
                text="Grade my reasoning",
                bg=ACCENT,
                fg=FG,
                relief="flat",
                font=self.fonts.ui_xs,
                padx=12,
                pady=5,
                cursor="hand2",
            )
            btn.configure(command=lambda p=pid, ps=pset_id, tb=ans_box, b=btn: self._submit_answer(ps, p, tb, b))
            btn.pack(anchor="e")

            grade = prob.get("grade")
            if isinstance(grade, dict):
                gbox = tk.Frame(card, bg=CARD_DARK, highlightbackground=BORDER_SUBTLE, highlightthickness=1, padx=12, pady=8)
                gbox.pack(fill="x", pady=(8, 0))
                tk.Label(
                    gbox,
                    text=f"Score: {grade.get('score', 0)}/{grade.get('maxScore', 10)}",
                    bg=CARD_DARK,
                    fg=SUCCESS,
                    font=self.fonts.ui_sm,
                    anchor="w",
                ).pack(fill="x")
                tk.Label(gbox, text=grade.get("justification", ""), bg=CARD_DARK, fg=FG, font=self.fonts.prose, wraplength=max(280, self._wrap_px - 24), justify="left", anchor="w").pack(fill="x", pady=(4, 4))
                if grade.get("modelSolution"):
                    tk.Label(gbox, text="Model solution: " + grade["modelSolution"], bg=CARD_DARK, fg=MUTED, font=self.fonts.ui_xs, wraplength=max(280, self._wrap_px - 24), justify="left", anchor="w").pack(fill="x")

    def _submit_answer(self, pset_id: str, problem_id: str, textbox: tk.Text, btn: tk.Button | None = None) -> None:
        ans = textbox.get("1.0", "end").strip()
        if not ans:
            return
        self.status_var.set("Grading reasoning via Antigravity CLI...")
        self.status_lbl.configure(fg=AMBER)
        if btn is not None and btn.winfo_exists():
            btn.configure(state="disabled", text="Grading...")

        def _done(updated: dict[str, Any] | None, err: str) -> None:
            def _ui() -> None:
                if btn is not None and btn.winfo_exists():
                    btn.configure(state="normal", text="Grade my reasoning")
                if updated:
                    self.current_set = updated
                    self.status_var.set("Feedback ready.")
                    self.status_lbl.configure(fg=SUCCESS)
                    self._render_set()
                else:
                    self.status_var.set(f"Error: {err}")
                    self.status_lbl.configure(fg=DANGER)
            self.after(0, _ui)

        self.on_grade_answer(pset_id, problem_id, ans, _done)
