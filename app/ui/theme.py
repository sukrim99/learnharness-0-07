"""Design tokens, typography helpers, braille spinner, and LaTeX-to-Unicode formatter."""

from __future__ import annotations

import re
try:
    import tkinter as tk
    from tkinter import font as tkfont
except ImportError:
    tk = None  # type: ignore[assignment]
    tkfont = None  # type: ignore[assignment]
from typing import Any, Callable

# Exact palette from app/globals.css
BG = "#141414"
CARD = "#1C1C1C"
CARD_DARK = "#0F0F0F"
ACCENT = "#2A2A2A"
BORDER = "#434343"
BORDER_SUBTLE = "#2B2B2B"
FG = "#E6E6E6"
MUTED = "#8D8D8D"
AMBER = "#E8B84B"
SUCCESS = "#5BB98C"
DANGER = "#E06C75"
CLUSTER_PALETTE = [
    (123, 94, 167),   # muted violet
    (62, 142, 126),   # muted teal
    (140, 138, 59),   # muted olive
    (80, 104, 169),   # muted indigo
    (158, 90, 111),   # muted rose
    (166, 117, 75),   # muted copper
]

BRAILLE_FRAMES = ("⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏")


def pick_font_family(root: tk.Misc, candidates: tuple[str, ...], fallback: str) -> str:
    try:
        available = {f.lower(): f for f in tkfont.families(root)}
        for name in candidates:
            if name.lower() in available:
                return available[name.lower()]
    except Exception:
        pass
    return fallback


class ThemeFonts:
    def __init__(self, root: tk.Misc, prose_size: int = 16, serif_titles: bool = True) -> None:
        self.mono_family = pick_font_family(root, ("JetBrains Mono", "Cascadia Mono", "Consolas", "Courier New"), "Consolas")
        self.prose_family = pick_font_family(root, ("Source Sans 3", "Segoe UI", "Calibri", "Arial"), "Segoe UI")
        self.serif_family = pick_font_family(root, ("CMU Serif", "Georgia", "Cambria", "Times New Roman"), "Georgia")

        self.prose_size = prose_size
        # CSS px (16px) ≈ 12pt on Windows Tk
        tk_prose_pt = max(9, int(round(prose_size * 0.75)))
        self.title_family = self.serif_family if serif_titles else self.prose_family

        self.ui_xs = (self.mono_family, 8)
        self.ui_sm = (self.mono_family, 9)
        self.ui_base = (self.mono_family, 10)
        self.prose = (self.prose_family, tk_prose_pt)
        self.prose_bold = (self.prose_family, tk_prose_pt, "bold")
        self.prose_italic = (self.prose_family, tk_prose_pt, "italic")
        self.prose_h1 = (self.prose_family, tk_prose_pt + 4, "bold")
        self.prose_h2 = (self.prose_family, tk_prose_pt + 2, "bold")
        self.prose_code = (self.mono_family, max(9, tk_prose_pt - 2))
        self.title_lg = (self.title_family, 16, "bold")
        self.title_sm = (self.prose_family, 11, "bold")


_MATH_REPLACEMENTS = [
    (r"\\mathbb\{E\}", "𝔼"),
    (r"\\mathbb\{R\}", "ℝ"),
    (r"\\mathbb\{N\}", "ℕ"),
    (r"\\nabla", "∇"),
    (r"\\sum", "∑"),
    (r"\\prod", "∏"),
    (r"\\int", "∫"),
    (r"\\infty", "∞"),
    (r"\\approx", "≈"),
    (r"\\neq", "≠"),
    (r"\\leq", "≤"),
    (r"\\geq", "≥"),
    (r"\\le", "≤"),
    (r"\\ge", "≥"),
    (r"\\in", "∈"),
    (r"\\notin", "∉"),
    (r"\\subset", "⊂"),
    (r"\\subseteq", "⊆"),
    (r"\\forall", "∀"),
    (r"\\exists", "∃"),
    (r"\\implies", "⟹"),
    (r"\\iff", "⟺"),
    (r"\\to", "→"),
    (r"\\rightarrow", "→"),
    (r"\\leftarrow", "←"),
    (r"\\times", "×"),
    (r"\\cdot", "·"),
    (r"\\pm", "±"),
    (r"\\ell", "ℓ"),
    (r"\\pi", "π"),
    (r"\\varepsilon", "ε"),
    (r"\\epsilon", "ε"),
    (r"\\phi", "φ"),
    (r"\\omega", "ω"),
    (r"\\mu", "μ"),
    (r"\\sigma", "σ"),
    (r"\\alpha", "α"),
    (r"\\beta", "β"),
    (r"\\theta", "θ"),
    (r"\\lambda", "λ"),
    (r"\\kappa", "κ"),
    (r"\\delta", "δ"),
    (r"\\Delta", "Δ"),
    (r"\\hat\{([A-Za-z0-9_\\]+)\}", r"\1̂"),
]

_FRAC_RE = re.compile(r"\\frac\{([^{}]+)\}\{([^{}]+)\}")
_SQRT_RE = re.compile(r"\\sqrt\{([^{}]+)\}")
_SUB_RE = re.compile(r"_\{([^{}]+)\}|_([A-Za-z0-9])")
_SUP_RE = re.compile(r"\^\{([^{}]+)\}|\^([A-Za-z0-9])")
_DISPLAY_MATH_RE = re.compile(r"\$\$(.*?)\$\$", re.DOTALL)
_INLINE_MATH_RE = re.compile(r"(?<!\$)\$([^$\n]+?)\$(?!\$)")
_SUBSCRIPT_MAP = str.maketrans("0123456789ijknx", "₀₁₂₃₄₅₆₇₈₉ᵢⱼₖₙₓ")
_SUPERSCRIPT_MAP = str.maketrans("0123456789+-=()ijkmn", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁱʲᵏᵐⁿ")


def _to_superscript(txt: str) -> str:
    if all(ch in "0123456789+-=()ijkmn" for ch in txt):
        return txt.translate(_SUPERSCRIPT_MAP)
    return "^" + txt


def latex_to_unicode(expr: str) -> str:
    s = expr.strip()
    s = re.sub(r"\\hat\{([^{}]+)\}", lambda m: latex_to_unicode(m.group(1)) + "\u0302", s)
    for pat, rep in _MATH_REPLACEMENTS:
        s = re.sub(pat, rep, s)
    for _ in range(3):
        s = _FRAC_RE.sub(r"(\1)/(\2)", s)
        s = _SQRT_RE.sub(r"√(\1)", s)
    s = _SUB_RE.sub(lambda m: (m.group(1) or m.group(2)).translate(_SUBSCRIPT_MAP), s)
    s = _SUP_RE.sub(lambda m: _to_superscript(m.group(1) or m.group(2)), s)
    s = s.replace("{", "").replace("}", "").replace("\\,", " ").replace("\\", "")
    return s.strip()


def format_math_in_text(text: str) -> tuple[str, list[str]]:
    """Convert $$...$$ and $...$ into readable Unicode math and return rendered display-math lines."""
    display_lines: list[str] = []

    def _disp_repl(match: re.Match[str]) -> str:
        rendered = latex_to_unicode(match.group(1))
        if rendered:
            display_lines.append(rendered)
        return "\n  " + rendered + "\n"

    out = _DISPLAY_MATH_RE.sub(_disp_repl, text)
    out = _INLINE_MATH_RE.sub(lambda m: latex_to_unicode(m.group(1)), out)
    return out, display_lines


def truncate_text(text: str, max_chars: int) -> str:
    """Truncate text cleanly with an ellipsis when exceeding `max_chars`."""
    s = " ".join(str(text).split())
    if max_chars <= 1:
        return s[:max_chars]
    if len(s) <= max_chars:
        return s
    return s[: max_chars - 1].rstrip() + "…"


def bind_mousewheel_scoped(container: tk.Misc, canvas: tk.Canvas) -> None:
    """Scroll `canvas` only while the mouse pointer is inside `container` (no global bind_all)."""
    state = {"active": False}

    def _on_wheel(event: tk.Event) -> str | None:
        if not state["active"] or not canvas.winfo_ismapped():
            return None
        delta = getattr(event, "delta", 0)
        if delta:
            steps = int(-1 * (delta / 120))
            if steps == 0:
                steps = -1 if delta > 0 else 1
            canvas.yview_scroll(steps, "units")
            return "break"
        return None

    def _enter(_e: tk.Event) -> None:
        state["active"] = True
        canvas.bind_all("<MouseWheel>", _on_wheel)

    def _leave(_e: tk.Event) -> None:
        px, py = container.winfo_pointerxy()
        w = container.winfo_containing(px, py)
        # Keep active if pointer moved onto a descendant widget inside container
        cur = w
        while cur is not None:
            if cur == container:
                return
            cur = cur.master
        state["active"] = False
        canvas.unbind_all("<MouseWheel>")

    container.bind("<Enter>", _enter, add="+")
    container.bind("<Leave>", _leave, add="+")


class HoverTooltip:
    """Lightweight dark tooltip anchored near a widget or screen coordinates."""

    def __init__(self, widget: tk.Misc, text: str = "", font: tuple[Any, ...] | None = None) -> None:
        self.widget = widget
        self.text = text
        self.font = font or ("Consolas", 8)
        self._win: tk.Toplevel | None = None
        self._after_id: str | None = None

    def attach(self, text: str) -> None:
        self.text = text
        self.widget.bind("<Enter>", self._schedule, add="+")
        self.widget.bind("<Leave>", self._cancel, add="+")
        self.widget.bind("<ButtonPress-1>", self._cancel, add="+")

    def _schedule(self, event: tk.Event) -> None:
        self._cancel()
        if not self.text:
            return
        self._after_id = self.widget.after(320, lambda x=event.x_root + 12, y=event.y_root + 16: self.show_at(x, y))

    def _cancel(self, _e: tk.Event | None = None) -> None:
        if self._after_id:
            try:
                self.widget.after_cancel(self._after_id)
            except Exception:
                pass
            self._after_id = None
        self.hide()

    def show_now(self, text: str, sx: int, sy: int) -> None:
        self.show_at(sx + 12, sy + 16, text=text)

    def show_at(self, sx: int, sy: int, text: str | None = None) -> None:
        msg = self.text if text is None else text
        if not msg:
            self.hide()
            return
        if self._win is not None and self._win.winfo_exists():
            lbl = getattr(self._win, "_lbl", None)
            if lbl is not None:
                lbl.configure(text=msg)
            self._win.wm_geometry(f"+{sx}+{sy}")
            return
        win = tk.Toplevel(self.widget)
        win.wm_overrideredirect(True)
        win.wm_geometry(f"+{sx}+{sy}")
        lbl = tk.Label(
            win,
            text=msg,
            bg=CARD_DARK,
            fg=FG,
            font=self.font,
            highlightbackground=BORDER,
            highlightthickness=1,
            padx=8,
            pady=4,
            justify="left",
            wraplength=340,
        )
        lbl.pack()
        win._lbl = lbl  # type: ignore[attr-defined]
        self._win = win

    def hide(self) -> None:
        if self._win is not None:
            try:
                self._win.destroy()
            except Exception:
                pass
            self._win = None


class PlaceholderEntry:
    """Manage clean placeholder text on a tk.Entry without leaking into StringVar filters."""

    def __init__(
        self,
        entry: tk.Entry,
        placeholder: str,
        on_change: Callable[[str], None] | None = None,
    ) -> None:
        self.entry = entry
        self.placeholder = placeholder
        self.on_change = on_change
        self.active = False

        self.set_placeholder()
        self.entry.bind("<FocusIn>", self._on_focus_in, add="+")
        self.entry.bind("<FocusOut>", self._on_focus_out, add="+")
        self.entry.bind("<KeyRelease>", self._on_key, add="+")

    def get_value(self) -> str:
        if self.active:
            return ""
        return self.entry.get()

    def set_value(self, text: str) -> None:
        clean = str(text)
        if not clean.strip():
            self.set_placeholder()
            return
        self.active = False
        self.entry.delete(0, "end")
        self.entry.insert(0, clean)
        self.entry.configure(fg=FG)
        if self.on_change:
            self.on_change(clean)

    def set_placeholder(self, text: str | None = None) -> None:
        if text is not None:
            self.placeholder = text
        self.active = True
        self.entry.delete(0, "end")
        self.entry.insert(0, self.placeholder)
        self.entry.configure(fg=MUTED)
        if self.on_change:
            self.on_change("")

    def clear(self) -> None:
        if self.entry.focus_get() == self.entry:
            self.active = False
            self.entry.delete(0, "end")
            self.entry.configure(fg=FG)
            if self.on_change:
                self.on_change("")
        else:
            self.set_placeholder()

    def _on_focus_in(self, _e: tk.Event) -> None:
        if self.active:
            self.active = False
            self.entry.delete(0, "end")
            self.entry.configure(fg=FG)

    def _on_focus_out(self, _e: tk.Event) -> None:
        if not self.entry.get().strip():
            self.set_placeholder()

    def _on_key(self, _e: tk.Event) -> None:
        if not self.active and self.on_change:
            self.on_change(self.entry.get())


def attach_placeholder(
    entry: tk.Entry,
    placeholder: str,
    fg_normal: str = FG,
    fg_placeholder: str = MUTED,
    on_change: Callable[[str], None] | None = None,
) -> PlaceholderEntry:
    """Attach a PlaceholderEntry controller to a tk.Entry and return it."""
    _ = (fg_normal, fg_placeholder)
    return PlaceholderEntry(entry, placeholder, on_change=on_change)


def apply_dark_titlebar(root: tk.Misc) -> None:
    """Enable Windows 11 dark titlebar chrome when available."""
    try:
        import ctypes
        import sys
        if sys.platform != "win32":
            return
        root.update_idletasks()
        hwnd = ctypes.windll.user32.GetParent(root.winfo_id()) or root.winfo_id()
        val = ctypes.c_int(1)
        # DWMWA_USE_IMMUTABLE_DARK_MODE = 20
        ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(val), ctypes.sizeof(val))
    except Exception:
        pass


def style_ttk(root: tk.Misc) -> None:
    """Configure dark clam ttk styles for Combobox and Scrollbars."""
    from tkinter import ttk
    style = ttk.Style(root)
    try:
        style.theme_use("clam")
    except Exception:
        pass
    style.configure(
        "TCombobox",
        fieldbackground=CARD,
        background=CARD,
        foreground=FG,
        arrowcolor=MUTED,
        bordercolor=BORDER,
        lightcolor=BORDER,
        darkcolor=BORDER,
    )
    style.map(
        "TCombobox",
        fieldbackground=[("readonly", CARD)],
        selectbackground=[("readonly", ACCENT)],
        selectforeground=[("readonly", FG)],
    )
    for orient in ("Vertical.TScrollbar", "Horizontal.TScrollbar"):
        style.configure(
            orient,
            background=CARD,
            troughcolor=BG,
            bordercolor=BG,
            arrowcolor=MUTED,
            darkcolor=BORDER_SUBTLE,
            lightcolor=BORDER_SUBTLE,
        )
        style.map(orient, background=[("active", ACCENT)])
