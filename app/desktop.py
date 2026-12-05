"""PyWebView EdgeChromium desktop host for LearnHarness."""

from __future__ import annotations

import ctypes
from pathlib import Path
import sys
from typing import Any

from engine.orchestrator import LearningOrchestrator
from server.api import LearnHarnessServer
from store.fs_store import AppStorage


def webview_available() -> bool:
    """Return True if pywebview is importable in the current Python environment."""
    try:
        import webview  # noqa: F401
        return True
    except Exception:
        return False


def _apply_win11_dark_titlebar(window: Any) -> None:
    """Best-effort Windows 11 dark titlebar attribute on the WebView2 host window."""
    if sys.platform != "win32":
        return
    try:
        hwnd = 0
        native = getattr(window, "native", None)
        handle = getattr(native, "Handle", None) if native is not None else None
        if handle is not None:
            try:
                hwnd = int(handle.ToInt64())
            except Exception:
                hwnd = int(handle)
        if not hwnd:
            title = getattr(window, "title", "LearnHarness")
            hwnd = int(ctypes.windll.user32.FindWindowW(None, str(title)) or 0)
        if hwnd:
            val = ctypes.c_int(1)
            # DWMWA_USE_IMMUTABLE_DARK_MODE = 20
            ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(val), ctypes.sizeof(val))
    except Exception:
        pass


def run_desktop(
    storage: AppStorage,
    orchestrator: LearningOrchestrator,
    static_dir: Path,
    port: int = 0,
) -> int:
    """Launch the local API server and native WebView2 desktop window."""
    import webview

    server = LearnHarnessServer(
        storage=storage,
        orchestrator=orchestrator,
        static_dir=static_dir,
        host="127.0.0.1",
        port=port,
    )
    server.start()
    try:
        window = webview.create_window(
            "LearnHarness",
            server.base_url,
            width=1340,
            height=860,
            min_size=(980, 660),
            background_color="#141414",
            text_select=True,
        )
        if window is None:
            return 1
        server.register_webview_window(window)
        try:
            window.events.loaded += lambda: _apply_win11_dark_titlebar(window)
        except Exception:
            pass
        webview.start(gui="edgechromium")
        return 0
    finally:
        server.shutdown()
