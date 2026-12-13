"""Build LearnHarness (v0.7.0 Local AGY Rebuild) into a single standalone dist/LearnHarness.exe."""

from __future__ import annotations

import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent


def run(cmd: list[str], cwd: Path | None = None) -> None:
    print(f"  > {' '.join(cmd)}", flush=True)
    res = subprocess.run(cmd, cwd=str(cwd or ROOT))
    if res.returncode != 0:
        raise SystemExit(f"[GAGAL] Command exited with code {res.returncode}: {' '.join(cmd)}")


def patch_for_frozen_exe() -> None:
    """Ensure PyInstaller --onefile reads web/dist from sys._MEIPASS and saves data permanently."""
    p_main = ROOT / "app" / "main.py"
    m = p_main.read_text(encoding="utf-8")
    old_dir = "APP_DIR = Path(__file__).resolve().parent"
    new_dir = 'APP_DIR = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))'
    if "_MEIPASS" not in m and old_dir in m:
        p_main.write_text(m.replace(old_dir, new_dir, 1), encoding="utf-8")
        print("  -> Patched app/main.py (sys._MEIPASS)")

    p_store = ROOT / "app" / "store" / "fs_store.py"
    s = p_store.read_text(encoding="utf-8")
    old_fn = (
        "def default_data_dir() -> Path:\n"
        '    env_dir = os.environ.get("LH_DATA_DIR", "").strip()\n'
        "    if env_dir:\n"
        "        return Path(env_dir)\n"
        '    return Path(__file__).resolve().parent.parent / "data"'
    )
    new_fn = (
        "def default_data_dir() -> Path:\n"
        "    import sys\n"
        '    env_dir = os.environ.get("LH_DATA_DIR", "").strip()\n'
        "    if env_dir:\n"
        "        return Path(env_dir)\n"
        '    if getattr(sys, "frozen", False):\n'
        '        appdata = os.environ.get("APPDATA", "").strip()\n'
        '        base = Path(appdata) / "LearnHarness" if appdata else Path(sys.executable).resolve().parent\n'
        '        return base / "data"\n'
        '    return Path(__file__).resolve().parent.parent / "data"'
    )
    if 'getattr(sys, "frozen"' not in s and old_fn in s:
        p_store.write_text(s.replace(old_fn, new_fn, 1), encoding="utf-8")
        print("  -> Patched app/store/fs_store.py (%APPDATA%\\LearnHarness\\data)")


def ensure_venv() -> tuple[Path, Path, Path]:
    venv_dir = ROOT / "app" / ".venv"
    venv_py = venv_dir / "Scripts" / "python.exe"
    if not venv_py.is_file():
        print("[1/5] Membuat virtualenv app\\.venv ...")
        run([sys.executable, "-m", "venv", str(venv_dir)])
    else:
        print(f"[1/5] Menggunakan virtualenv: {venv_py}")
    return venv_py, venv_dir / "Scripts" / "pip.exe", venv_dir / "Scripts" / "pyinstaller.exe"


def main() -> int:
    print("=== LearnHarness v0.7.0 Standalone .EXE Builder ===\n")
    venv_py, venv_pip, pyinstaller = ensure_venv()

    print("\n[2/5] Memastikan main.py & fs_store.py aman untuk mode --onefile ...")
    patch_for_frozen_exe()

    print("\n[3/5] Build frontend Web UI (app/web) ...")
    web_dir = ROOT / "app" / "web"
    npm = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm:
        raise SystemExit("[GAGAL] npm tidak ditemukan di PATH. Instal Node.js 20+ terlebih dahulu.")
    if not (web_dir / "node_modules").is_dir():
        run([npm, "ci"], cwd=web_dir)
    run([npm, "run", "build"], cwd=web_dir)
    if not (web_dir / "dist" / "index.html").is_file():
        raise SystemExit("[GAGAL] app/web/dist/index.html tidak ditemukan setelah npm run build.")

    print("\n[4/5] Menginstal PyInstaller, PyWebView, dan pypdf ...")
    run([str(venv_pip), "install", "--upgrade", "pyinstaller", "pywebview", "pypdf"])

    use_onefile = "--onefile" in sys.argv
    mode_flag = "--onefile" if use_onefile else "--onedir"
    mode_label = "1 file dist\\LearnHarness.exe" if use_onefile else "folder cepat dist\\LearnHarness\\LearnHarness.exe (--onedir)"
    print(f"\n[5/5] Membungkus menjadi {mode_label} ...")
    run([
        str(pyinstaller),
        "--noconfirm",
        "--clean",
        mode_flag,
        "--windowed",
        "--specpath", "build",
        "--name", "LearnHarness",
        "--paths", "app",
        "--add-data", f"{ROOT / 'app' / 'web' / 'dist'};web/dist",
        "--add-data", f"{ROOT / 'app' / 'runtime_agents'};runtime_agents",
        "--collect-all", "webview",
        "--hidden-import", "pypdf",
        "--hidden-import", "clr",
        "app\\main.py",
    ])

    exe = ROOT / "dist" / "LearnHarness.exe" if use_onefile else ROOT / "dist" / "LearnHarness" / "LearnHarness.exe"
    if not exe.is_file():
        raise SystemExit("[GAGAL] dist/LearnHarness.exe tidak terbentuk.")
    size_mb = exe.stat().st_size / (1024 * 1024)
    print(f"\nSUKSES! File siap dijalankan: {exe} ({size_mb:.1f} MB)")
    print(f"Data sesi & graph tersimpan permanen di: {os.environ.get('APPDATA', '')}\\LearnHarness\\data")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())