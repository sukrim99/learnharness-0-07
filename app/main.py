"""LearnHarness desktop entrypoint (PyWebView host, --serve-only API, and Tkinter fallback/screenshot)."""

from __future__ import annotations

import argparse
import ctypes
from ctypes import wintypes
from pathlib import Path
import sys
from typing import TYPE_CHECKING

# Ensure app/ is on sys.path regardless of working directory
APP_DIR = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

import desktop
from engine.orchestrator import LearningOrchestrator
from server.api import LearnHarnessServer
from store.fs_store import AppStorage

if TYPE_CHECKING:
    import tkinter as tk
    from PIL import Image
    from ui.app_window import LearnHarnessApp


def _set_neutral_icon(root: tk.Tk) -> None:
    try:
        from PIL import Image, ImageDraw, ImageTk

        im = Image.new("RGBA", (32, 32), (20, 20, 20, 255))
        d = ImageDraw.Draw(im)
        d.line((8, 22, 17, 9), fill=(141, 141, 141, 255), width=2)
        d.line((17, 9, 25, 21), fill=(141, 141, 141, 255), width=2)
        d.ellipse((4, 18, 12, 26), fill=(20, 20, 20, 255), outline=(230, 230, 230, 255), width=2)
        d.ellipse((13, 5, 21, 13), fill=(230, 230, 230, 255))
        d.ellipse((21, 17, 29, 25), fill=(20, 20, 20, 255), outline=(232, 184, 75, 255), width=2)
        photo = ImageTk.PhotoImage(im)
        root._app_icon = photo  # type: ignore[attr-defined]  # keep reference
        root.iconphoto(True, photo)
    except Exception:
        pass


def _enable_dpi_awareness() -> None:
    if sys.platform != "win32":
        return
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass


def _prepare_noactivate_bottom(root: tk.Tk) -> int:
    """
    On Windows, mark window WS_EX_NOACTIVATE and push to HWND_BOTTOM with
    SWP_NOACTIVATE so `--screenshot` never steals focus or pops over user windows.
    """
    root.update_idletasks()
    hwnd = ctypes.windll.user32.GetParent(root.winfo_id()) or root.winfo_id()
    if sys.platform == "win32":
        GWL_EXSTYLE = -20
        WS_EX_NOACTIVATE = 0x08000000
        HWND_BOTTOM = 1
        SWP_NOSIZE = 0x0001
        SWP_NOMOVE = 0x0002
        SWP_NOACTIVATE = 0x0010
        SWP_SHOWWINDOW = 0x0040

        ex_style = ctypes.windll.user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        ctypes.windll.user32.SetWindowLongW(hwnd, GWL_EXSTYLE, ex_style | WS_EX_NOACTIVATE)
        ctypes.windll.user32.SetWindowPos(
            hwnd,
            HWND_BOTTOM,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
        )
    return int(hwnd)


def _capture_window_win32(hwnd: int) -> Image.Image:
    """Capture the exact window contents (even when occluded behind other windows) via PrintWindow."""
    from PIL import Image

    user32 = ctypes.windll.user32
    gdi32 = ctypes.windll.gdi32

    rect = wintypes.RECT()
    user32.GetWindowRect(hwnd, ctypes.byref(rect))
    width = max(1, rect.right - rect.left)
    height = max(1, rect.bottom - rect.top)

    hwnd_dc = user32.GetWindowDC(hwnd)
    mem_dc = gdi32.CreateCompatibleDC(hwnd_dc)
    bmp = gdi32.CreateCompatibleBitmap(hwnd_dc, width, height)
    old_bmp = gdi32.SelectObject(mem_dc, bmp)

    # PW_RENDERFULLCONTENT = 2 ensures DWM/child surfaces render even when occluded
    PW_RENDERFULLCONTENT = 2
    ok = user32.PrintWindow(hwnd, mem_dc, PW_RENDERFULLCONTENT)
    if not ok:
        user32.PrintWindow(hwnd, mem_dc, 0)

    class BITMAPINFOHEADER(ctypes.Structure):
        _fields_ = [
            ("biSize", wintypes.DWORD),
            ("biWidth", wintypes.LONG),
            ("biHeight", wintypes.LONG),
            ("biPlanes", wintypes.WORD),
            ("biBitCount", wintypes.WORD),
            ("biCompression", wintypes.DWORD),
            ("biSizeImage", wintypes.DWORD),
            ("biXPelsPerMeter", wintypes.LONG),
            ("biYPelsPerMeter", wintypes.LONG),
            ("biClrUsed", wintypes.DWORD),
            ("biClrImportant", wintypes.DWORD),
        ]

    bmi = BITMAPINFOHEADER()
    bmi.biSize = ctypes.sizeof(BITMAPINFOHEADER)
    bmi.biWidth = width
    bmi.biHeight = -height  # top-down DIB
    bmi.biPlanes = 1
    bmi.biBitCount = 32
    bmi.biCompression = 0  # BI_RGB

    buf = ctypes.create_string_buffer(width * height * 4)
    gdi32.GetDIBits(mem_dc, bmp, 0, height, buf, ctypes.byref(bmi), 0)

    gdi32.SelectObject(mem_dc, old_bmp)
    gdi32.DeleteObject(bmp)
    gdi32.DeleteDC(mem_dc)
    user32.ReleaseDC(hwnd, hwnd_dc)

    return Image.frombuffer("RGBA", (width, height), buf, "raw", "BGRA", 0, 1).convert("RGB")


def _run_screenshot_mode(app: LearnHarnessApp, root: tk.Tk, out_path: Path, frames: int) -> None:
    from PIL import ImageStat

    out_path.parent.mkdir(parents=True, exist_ok=True)
    if sys.platform == "win32":
        hwnd = _prepare_noactivate_bottom(root)
    else:
        root.deiconify()
        root.update_idletasks()
        hwnd = root.winfo_id()

    state = {"count": 0, "error": ""}

    def _step() -> None:
        state["count"] += 1
        app.graph_canvas.redraw()
        root.update_idletasks()
        if state["count"] < frames:
            root.after(8, _step)
            return
        try:
            if sys.platform == "win32":
                img = _capture_window_win32(hwnd)
            else:
                from PIL import ImageGrab

                x = root.winfo_rootx()
                y = root.winfo_rooty()
                img = ImageGrab.grab(bbox=(x, y, x + root.winfo_width(), y + root.winfo_height()))

            stat = ImageStat.Stat(img)
            if sum(stat.mean) / 3.0 < 2.0 or sum(stat.stddev) / 3.0 < 1.0:
                state["error"] = f"Captured screenshot appears blank (mean={stat.mean}, stddev={stat.stddev})"
            else:
                img.save(str(out_path), format="PNG")
        except Exception as exc:
            state["error"] = str(exc)
        finally:
            root.quit()

    root.after(10, _step)
    root.mainloop()
    if state["error"]:
        raise RuntimeError(state["error"])


def _run_tk_app(storage: AppStorage, args: argparse.Namespace) -> int:
    import tkinter as tk
    from ui.app_window import LearnHarnessApp
    from ui.theme import apply_dark_titlebar

    _enable_dpi_awareness()
    root = tk.Tk()
    if args.screenshot:
        root.withdraw()

    _set_neutral_icon(root)
    app = LearnHarnessApp(root, storage=storage, initial_view=args.view)
    apply_dark_titlebar(root)

    if args.screenshot:
        try:
            _run_screenshot_mode(app, root, Path(args.screenshot), max(10, args.frames))
        except Exception as exc:
            print(f"Screenshot failed: {exc}", file=sys.stderr)
            return 1
        return 0

    root.mainloop()
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="LearnHarness desktop app (Antigravity CLI + CodeGraph)")
    parser.add_argument("--screenshot", type=str, default=None, help="Draw ~120 frames unfocused, save PNG, and exit")
    parser.add_argument("--view", type=str, default="graph", choices=["graph", "session", "practice"], help="Initial view")
    parser.add_argument("--frames", type=int, default=120, help="Frame count before screenshot capture")
    parser.add_argument("--legacy-tk", action="store_true", help="Force legacy Tkinter desktop UI")
    parser.add_argument("--serve-only", action="store_true", help="Run only the local HTTP/SSE API server")
    parser.add_argument("--port", type=int, default=None, help="Bind port (default 0 for desktop, 18421 for --serve-only)")
    args = parser.parse_args(argv)

    storage = AppStorage()
    web_dist = APP_DIR / "web" / "dist"

    if args.screenshot:
        return _run_tk_app(storage, args)

    if args.serve_only:
        orchestrator = LearningOrchestrator(storage)
        port = 18421 if args.port is None else args.port
        server = LearnHarnessServer(
            storage=storage,
            orchestrator=orchestrator,
            static_dir=web_dist if web_dist.is_dir() else None,
            host="127.0.0.1",
            port=port,
        )
        print(f"LearnHarness API server listening on {server.base_url}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.shutdown()
        return 0

    if not args.legacy_tk and (web_dist / "index.html").is_file() and desktop.webview_available():
        _enable_dpi_awareness()
        orchestrator = LearningOrchestrator(storage)
        port = 0 if args.port is None else args.port
        return desktop.run_desktop(storage, orchestrator, static_dir=web_dist, port=port)

    return _run_tk_app(storage, args)


if __name__ == "__main__":
    raise SystemExit(main())
