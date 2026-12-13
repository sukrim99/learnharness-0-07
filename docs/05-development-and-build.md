# 05 — Pengembangan, Pengujian & Build `.exe`

Panduan ini mencakup cara menjalankan lingkungan development, memverifikasi perubahan kode, membangun executable standalone `LearnHarness.exe`, serta menyinkronkan repositori ke GitHub.

---

## 1. Prasyarat Pengembangan

- **OS:** Windows 11 + PowerShell.
- **Python:** Python 3.12+ (virtual environment proyek berada di `app\.venv`).
- **Node.js:** Node.js 20+ dan `npm` (untuk build SPA React/Vite di `app/web`).
- **CLI Lokal:**
  - `agy` (`agy.EXE`) sudah login untuk pengujian sesi AI live.
  - `codegraph` *(opsional)* untuk pengujian repositori terindeks.

---

## 2. Menjalankan Lingkungan Development

### A. Build & Jalankan Desktop Penuh
```powershell
# 1. Build frontend React + Vite
cd app\web
npm install
npm run build
cd ..\..

# 2. Jalankan aplikasi PyWebView
.\app\run_learnharness.cmd
```

### B. Hot-Reload Frontend (`--serve-only` + Vite Dev Server)
Untuk pengembangan UI yang cepat, jalankan API server Python dan Vite dev server di dua terminal terpisah:

```powershell
# Terminal 1: API + SSE Server di port 18421
.\app\.venv\Scripts\python.exe app/main.py --serve-only --port 18421

# Terminal 2: Vite dev server
cd app\web
npm run dev
```

*(Pastikan `app/web/vite.config.ts` meneruskan proxy `/api` ke `http://127.0.0.1:18421` saat memakai Vite dev server).*

### C. Mode Legacy Tkinter & Verifikasi Screenshot
```powershell
# Jalankan fallback Tkinter desktop
.\app\.venv\Scripts\python.exe app/main.py --legacy-tk

# Capture screenshot unfocused (membutuhkan Pillow / PIL)
python app/main.py --screenshot app/shots/verify.png --view graph --frames 120
```
Parameter `--view` menerima `graph`, `session`, atau `practice`. Script akan keluar dengan kode non-zero jika hasil tangkapan layar terdeteksi blank.

---

## 3. Verifikasi & Unit Test Suite

Seluruh pengujian backend Python memakai `unittest` standar dan mengisolasi penyimpanan lewat `tempfile.TemporaryDirectory()` sehingga `app/data/` tetap bersih.

```powershell
# 1. Syntax & bytecode check seluruh paket app/
python -m compileall -q -f app

# 2. Jalankan seluruh unit test (core, API, dan v0.7.0 parity)
python -m unittest discover -s app/tests -v

# 3. Verifikasi TypeScript & bundle frontend
cd app\web
npm run build
```

Cakupan file test di `app/tests/`:
- `app/tests/test_core.py` — Fase sesi, validasi DAG `planTree`, determinisme kuis, folding & simplifikasi Knowledge Graph, layout physics, dan clamp settings.
- `app/tests/test_api.py` — Endpoint `LearnHarnessServer` (`127.0.0.1`), validasi ID/input, CRUD chats/graph/practice, serta kontrak SSE.
- `app/tests/test_v070_parity.py` — Side Conversation + Cite, mesin FSRS-6 Flashcards, Editable Prompts, ekstraksi file/PDF, dan export Markdown Obsidian.

> **Catatan lingkungan sandbox Windows:** Jika perintah `python` mengarah ke WindowsApps alias yang terblokir, gunakan Python CPython langsung (misalnya `.\app\.venv\Scripts\python.exe` atau `C:\Users\darma\.local\bin\python.exe` untuk `compileall` dan `unittest`).

---

## 4. Build Standalone `dist/LearnHarness.exe`

Proyek menyediakan dua skrip untuk mempaketkan backend Python, frontend `app/web/dist`, PyWebView, dan `pypdf` ke dalam 1 file executable Windows (`--onefile --windowed`):

```powershell
# Via PowerShell (disarankan — otomatis menjalankan unittest sebelum PyInstaller)
.\scripts\build_exe.ps1

# Atau via Python (langsung build tanpa langkah unittest)
python scripts/build_exe.py
```

**Tahapan yang dilakukan oleh skrip build:**
1. Memastikan/membuat virtualenv di `app\.venv`.
2. Memastikan `app/main.py` membaca static asset dari `sys._MEIPASS` dan `app/store/fs_store.py` menyimpan data permanen di `%APPDATA%\LearnHarness\data` saat mode frozen.
3. Menjalankan `npm run build` di `app/web` untuk menghasilkan `app/web/dist/index.html`.
4. Menginstal/memutakhirkan `pyinstaller`, `pywebview`, dan `pypdf` di dalam `app\.venv` *(dan khusus `build_exe.ps1`, menjalankan `unittest discover -s app/tests -v`)*.
5. Menjalankan PyInstaller (`--onefile --windowed --specpath build --collect-all webview --add-data app\web\dist;web/dist`) untuk menghasilkan `dist\LearnHarness.exe` (atau `--onedir` default pada `scripts/build_exe.py` tanpa `--onefile`).

---

## 5. Alur Kerja Git & Sinkronisasi GitHub

- **Remote:** `origin` (`main`).
- **Auto-push Hook:** `core.hooksPath` dikonfigurasi ke `.githooks`, di mana `.githooks/post-commit` otomatis melakukan push saat commit dijalankan di luar lingkungan sandbox.
- **Sync Script Cepat:**
  ```powershell
  .\scripts\sync_github.ps1 "feat: describe your change"
  ```
  Script `scripts/sync_github.ps1` akan memeriksa status perubahan, melakukan `git add -A`, commit (dengan menonaktifkan sementara double-push hook via `LH_SKIP_AUTO_PUSH=1`), lalu menjalankan `git push origin HEAD`.
