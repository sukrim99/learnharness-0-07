# 03 — Arsitektur & Engine

Dokumen ini membedah struktur teknis **LearnHarness v0.7.0**, bagaimana mode runtime dipilih, bagaimana turn AI dan CodeGraph dieksekusi, serta invariant konkurensi dan keamanan yang dijaga di seluruh kode.

---

## 1. Gambaran Umum Arsitektur Sistem

LearnHarness adalah aplikasi desktop *local-first* dengan arsitektur Python backend + Web SPA frontend:

```mermaid
flowchart TD
    Entry["app/main.py (Entrypoint & CLI Flags)"] --> ModeDesktop["Mode Utama: app/desktop.py (PyWebView EdgeChromium)"]
    Entry --> ModeServe["Mode Dev/Headless: --serve-only (127.0.0.1:18421)"]
    Entry --> ModeTk["Mode Fallback/Uji: --legacy-tk / --screenshot"]

    ModeDesktop --> HTTP["app/server/api.py (ThreadingHTTPServer 127.0.0.1 + SSE EventBroker)"]
    ModeServe --> HTTP
    HTTP -->|"Serve static SPA"| WebUI["app/web/dist (React 19 + TypeScript + Tailwind v4 + KaTeX)"]
    WebUI -->|"REST JSON + EventSource /api/events"| HTTP

    HTTP --> Orch["app/engine/orchestrator.py (LearningOrchestrator)"]
    HTTP --> Store["app/store/fs_store.py (AppStorage: RLock + Atomic .tmp/os.replace)"]

    Orch --> Core["app/core/ (Pure Domain Logic: phases, plan_tree, graph, layout, flashcards, prompts, settings)"]
    Orch --> Agy["app/engine/agy_client.py (agy.EXE NDJSON stream-json)"]
    Orch --> CG["app/engine/codegraph_bridge.py (codegraph CLI + fallback-scan)"]
    Orch --> Store

    Store --> DataDir["Data Lokal: app/data atau %APPDATA%\\LearnHarness\\data"]
```

### Tiga Mode Runtime (`app/main.py`)

1. **PyWebView EdgeChromium (Default):** Aktif otomatis apabila `app/web/dist/index.html` tersedia dan `pywebview` terpasang (dan `--legacy-tk` tidak diberikan). Server HTTP/SSE berjalan pada `127.0.0.1:0` (*ephemeral port*), lalu `app/desktop.py` membuka jendela WebView2 (`1340x860`, min `980x660`, warna dasar `#141414`) dan mengaktifkan dark titlebar Windows 11 via `DwmSetWindowAttribute` (`DWMWA_USE_IMMUTABLE_DARK_MODE = 20`).
2. **Server API Standalone (`--serve-only`):** Menjalankan `LearnHarnessServer` pada `127.0.0.1:18421` (atau `--port <port>`). Berguna saat mengembangkan frontend dengan Vite dev server (`npm run dev`).
3. **Tkinter Fallback & Screenshot (`--legacy-tk` / `--screenshot`):** Jika WebView2/build frontend belum tersedia atau flag `--legacy-tk` diberikan, aplikasi membuka UI Tkinter (`app/ui/`). Flag `--screenshot <out.png> --view <graph|session|practice> --frames 120` menjalankan render *unfocused* memakai Win32 `PrintWindow` (`WS_EX_NOACTIVATE` + `HWND_BOTTOM`) dan memverifikasi bahwa hasilnya tidak blank.

---

## 2. Alur Eksekusi Turn AI & Streaming SSE

Setiap kali pengguna mengirim pesan atau menjawab `QuizCard`, backend menjalankan orkestrasi bertingkat dengan batas maksimal 3 hop (`for hop in range(3)`) untuk mendukung pemanggilan `codegraph_explore` otomatis sebelum jawaban final dikirim ke pengguna:

```mermaid
sequenceDiagram
    participant U as "User (React UI)"
    participant API as "LearnHarnessServer (127.0.0.1)"
    participant Orch as "LearningOrchestrator"
    participant CG as "codegraph_bridge"
    participant AGY as "agy.EXE (CLI)"
    participant FS as "AppStorage"

    U->>API: POST /api/chats/{id}/messages
    API->>Orch: run_chat_turn(chat_id, user_text)
    API-->>U: SSE turn_started
    Orch->>FS: Simpan pesan user & muat state chat
    Orch->>AGY: Spawn agy --output-format stream-json --model ... --print=...
    loop Streaming NDJSON
        AGY-->>Orch: init / step_update deltas
        Orch-->>API: on_delta(chunk)
        API-->>U: SSE stream_delta
    end
    AGY-->>Orch: result (response + conversationId + usage)
    Orch->>Orch: parse_tool_blocks (ekstrak blok lh-tool)
    alt Ada lh-tool codegraph_explore (dan hop < 2)
        Orch->>CG: explore(repo_path, query)
        CG-->>Orch: Simbol & cuplikan file (CLI atau fallback-scan)
        Orch->>AGY: Lanjut hop berikutnya dengan konteks kode
    end
    Orch->>FS: Update messages, planTree, agyConversationId (atomic)
    Orch-->>API: chat_updated + turn_finished
    API-->>U: SSE chat_updated & turn_finished
```

### Detail Penting Engine `agy` (`app/engine/agy_client.py`)

- **Penemuan biner:** Mencari `agy` / `agy.EXE` di `PATH` dan `%LOCALAPPDATA%\agy\bin\agy.EXE`.
- **Perintah non-interaktif:**
  `agy --output-format stream-json --model <model> --effort <effort> --disable-slash-commands --print=<prompt>`
  (disertai `--conversation <id>` untuk melanjutkan konteks; jika ID percakapan kedaluwarsa/stale, orchestrator otomatis melakukan *fallback* sekali tanpa `--conversation` dengan transcript penuh).
- **Guard Windows command-line:** Prompt dipotong aman pada `20_000` karakter agar tidak menabrak batas `CreateProcess` Windows 32 KB.
- **Delta Prompt Optimization:** Jika `conversationId`, `phase`, dan kondisi turn cocok di `hop == 0`, orchestrator mengirim delta prompt ringkas; bila berubah fase atau `hop > 0`, orchestrator mengirim full prompt beserta system prompt peran aktif (`prober` atau `teacher`).

### Dual-Plane `agy` Isolation Architecture

LearnHarness memisahkan agen pengembangan repositori dari agen runtime pembelajaran pengguna akhir melalui dua plane terisolasi:

- **Dev Plane (`.agents/`):** Digunakan saat pengembangan repositori (`lh-orchestrator`, `lh-backend-engine`, dll., beserta plugin lokal `lh-superpowers` dan `lh-ponytail`).
- **App Runtime Plane (`app/runtime_agents/.agents/`):** Dibundel ke dalam `LearnHarness.exe` (diakses melalui `sys._MEIPASS / "runtime_agents" / ".agents"`), disinkronkan ke `isolated_empty_cwd()` (`%TEMP%\learnharness_empty_cwd`) dengan pengecualian global dinamis, dan dirutekan per fase/job (`lh-app-prober`, `lh-app-teacher`, `lh-app-coach`, `lh-app-kg-worker`) dengan alat pembelajaran *read-only* yang dikendalikan oleh `agent.learningTools`.

---

## 3. Lapisan Modul Backend & Frontend

### Backend (`app/`)
- **`app/core/` (Pure Domain Logic, bebas I/O jaringan):**
  - `phases.py` — Mesin transisi fase sekuensial (`probe` -> `plan` -> `teach`).
  - `plan_tree.py` — Validasi DAG `planTree` (anti-siklus, unik, tanpa self-loop) dan derivasi status node.
  - `question_core.py` — Validasi input kuis dan pengacakan opsi deterministik berbasis `toolCallId`.
  - `graph.py` — Folding event JSONL (`nodes.jsonl`, `chains.jsonl`, `coverage.jsonl`), `merge_findings`, `simplify_chains`, `cascade_delete`, serta `derive_view`.
  - `layout.py` — Force-directed layout & Tarjan SCC inference depth (`settle_layout`).
  - `flashcards.py` — Implementasi pure-Python **FSRS-6** (21 bobot standar `FSRS6_WEIGHTS`, `REQUESTED_RETENTION = 0.9`, kurva lupa *power-law*, `build_cards_from_nodes`).
  - `pdf_obsidian.py` — Ekstraksi PDF (`pypdf`, maks 120 halaman, 25 MiB), pengumpulan file batch (`collect_extractable_files`), dan generator bundle Obsidian (`export_graph_to_markdown`).
  - `prompts.py` — System prompt default untuk 5 peran (`prober`, `teacher`, `extractor`, `auditor`, `side`) dan merger override pengguna.
  - `settings.py` — Nilai default, clamp batas, dan tangga render graph (`app/MECHANICS.md` & `app/mechanics.json`).
  - `session_filters.py` & `seed_data.py` — Filter sesi dan seeding awal ketika `data/` kosong.
- **`app/store/fs_store.py`:** `AppStorage` sebagai pemilik tunggal seluruh pembacaan dan penulisan ke disk.
- **`app/engine/`:** `agy_client.py`, `codegraph_bridge.py`, dan `orchestrator.py`.
- **`app/server/api.py`:** `LearnHarnessServer` (`ThreadingHTTPServer`) + `EventBroker` (SSE fan-out).
- **`app/ui/`:** Komponen desktop Tkinter (`app_window.py`, `graph_canvas.py`, `session_view.py`, `practice_view.py`, `codegraph_panel.py`, `settings_dialog.py`, `theme.py`) untuk mode `--legacy-tk` dan `--screenshot`.

### Frontend SPA (`app/web/`)
- Dibangun dengan **React 19**, **TypeScript 5.7**, **Vite 6**, **Tailwind CSS v4**, **lucide-react** (ikon SVG), **react-markdown** + **remark-gfm** + **remark-math** + **rehype-katex** + **katex** (rendering prose dan rumus matematika).
- Komponen utama di `app/web/src/components/`: `Sidebar.tsx`, `GraphWorkspace.tsx`, `ChainsTable.tsx`, `SessionWorkspace.tsx`, `PlanTreeSvg.tsx`, `QuizCard.tsx`, `ProseMarkdown.tsx`, `PracticeWorkspace.tsx`, `FlashcardsWorkspace.tsx`, `CodeGraphModal.tsx`, `DrawingPadModal.tsx`, `SettingsModal.tsx`, `CommandPalette.tsx`, `NativeDialog.tsx`, `InlineConfirmDelete.tsx`.

---

## 4. Invariant Arsitektur, Konkurensi & Keamanan

1. **Loopback-Only Binding:** `LearnHarnessServer` menolak host selain `127.0.0.1` sehingga API lokal dan file pengguna tidak terekspos ke jaringan luar.
2. **Single-Owner Atomic Persistence:** Seluruh akses `data/` melalui `AppStorage` yang dilindungi `threading.RLock()`. File JSON dan penulisan ulang JSONL ditulis ke file sementara `.tmp` terlebih dahulu sebelum dipindahkan secara atomik dengan `os.replace`.
3. **Import Root (`app/`):** `app/main.py` dan `app/tests/` menambahkan `app/` ke `sys.path`. Modul internal selalu mengimpor via `core.*`, `engine.*`, `store.*`, `server.*`, `ui.*` (bukan `app.*`).
4. **Thread Safety untuk Tkinter:** Pada mode `--legacy-tk`, seluruh callback worker dari background thread harus di-marshal ke main thread via `root.after(...)` dan memeriksa `widget.winfo_exists()` sebelum memodifikasi widget.
5. **Isolasi Data Uji:** `AppStorage` mendukung parameter `data_dir` (seperti `tempfile.TemporaryDirectory()`) serta environment variable `LH_DATA_DIR` agar pengujian tidak mengotori data live pengguna.
6. **Batas Direktori Editable vs Read-Only:**
   - **Editable Application Root:** `app/`, `scripts/` (`build_exe.py`, `build_exe.ps1`, `sync_github.ps1`), `setup.cmd`, `setup.ps1`, `README.md`, `docs/`.
   - **Read-Only Harness Outputs (jangan dimodifikasi manual):** `capture/`, `checks/`, `inbox/`, `investigation.cany/`, `pinned/`, `reference/`, `craft.json`, `feed.json`, `usage.json`, `build-activity.log`.
