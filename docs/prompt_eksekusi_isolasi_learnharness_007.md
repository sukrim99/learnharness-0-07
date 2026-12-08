# Prompt Eksekusi: Isolasi Total & Pembangunan Ekosistem Mandiri `D:\CODE-REPO\learn-harnes-0-07`

> **Cara Pakai:** Buka terminal PowerShell di `D:\CODE-REPO\learn-harnes-0-07`, jalankan `agy` (Antigravity CLI) atau buka folder tersebut di Antigravity IDE, lalu salin-tempel seluruh prompt di bawah ini.

Kamu bertugas merancang, membangun, dan memverifikasi **isolasi total sekaligus ekosistem 100% mandiri** di dalam proyek **`D:\CODE-REPO\learn-harnes-0-07`** (LearnHarness v0.7.0 — Python 3 + PyWebView + React 19 + Tailwind CSS v4 + local `agy` CLI + CodeGraph).

Ekosistem yang dibangun wajib mencakup **dua pilar secara seimbang**:

1. **Pilar Engineering, Maintenance, Patch & Release** (backend Python, frontend React 19, token tuning `agy`, QA, dependency patch, packaging `LearnHarness.exe`).

2. **Pilar Pembelajaran & Pedagogi Inti Aplikasi** (keseluruhan siklus belajar di dalam LearnHarness: `Probe -> Plan DAG -> Teach -> Side Chat + Cite -> Knowledge Graph -> PDF/Obsidian -> Practice Grader -> FSRS-6 Flashcards -> Codebase Study Mode -> Cross-Session Adaptive Learner Profile`).

## 1. Prinsip Non-Negotiable (Search-First + Strict Isolation + High-Quality Authoring)

1. **Search-First, Adopt-Before-Build (Wajib Cari & Verifikasi di Internet Dulu):**

   * **Sebelum menulis skill, agent, plugin, MCP, atau rule dari nol**, periksa terlebih dahulu katalog open-source terverifikasi di bawah ini (serta lakukan pencarian web singkat bila perlu untuk memastikan versi/paket terbaru):

     * **MCP Servers resmi/terverifikasi untuk diadopsi lokal (prefix `lh-*`):**
       * `lh-chrome-devtools` -> `npx -y chrome-devtools-mcp` (`github.com/mcp/chromedevtools/chrome-devtools-mcp`)
       * `lh-context7` -> `npx -y @upstash/context7-mcp`
       * `lh-pdf-docling` -> `uvx --from docling-mcp docling-mcp-server` (`github.com/docling-project/docling-mcp`) atau adaptasi dari `dockling`/`pdfcraft` yang sudah terpasang di mesin
       * `lh-obsidian-vault` -> `uvx --from trsdn-obsidian-mcp obsidian-mcp` (`github.com/trsdn/obsidian-mcp`, dengan `OBSIDIAN_VAULT_PATH` diarahkan ke folder uji/export lokal repo dan `OBSIDIAN_READ_ONLY=1`)
       * `lh-fetch-docs` -> `uvx mcp-server-fetch` (`github.com/modelcontextprotocol/servers/tree/main/src/fetch`)
       * `lh-codegraph` -> adaptasi lokal dari binary `codegraph` di mesin yang dikunci ke `D:\CODE-REPO\learn-harnes-0-07`
       * *(Referensi desain KG/Spaced Repetition)*: `github.com/zcsabbagh/knowledge-graph-mcp`

     * **Skills & Toolkit open-source untuk diadopsi/diadaptasi (cherry-pick ke `.agents/skills/`, JANGAN mengimpor massal ratusan skill yang tidak relevan):**
       * React 19 / Web A11y / Component Composition: `github.com/vercel-labs/agent-skills` (`react-best-practices`, `web-design-guidelines`)
       * Engineering Discipline: `github.com/obra/superpowers` (`systematic-debugging`, `verification-before-completion`)
       * Active-Recall Tutor & Mistake Log Lintas Sesi: `github.com/ZeKaiNie/universal-examprep-skill` (diadaptasi menjadi `exam-prep-active-recall`)
       * Referensi struktur Antigravity `.agents/` & hooks: `github.com/vudovn/ag-kit` & `github.com/affaan-m/ECC` (`docs/ANTIGRAVITY-GUIDE.md`)

   * **Hanya buat kustom** untuk komponen spesifik LearnHarness yang memang belum ada di internet, dan **wajib** ikuti Standar Penulisan Berkualitas pada Bagian 2.

2. **Strict Project Isolation (Skills, Agents, Rules, Hooks):**

   * Proyek `D:\CODE-REPO\learn-harnes-0-07` **hanya** boleh menggunakan **rules, skills, agents, dan hooks** yang berada di dalam path proyek ini (root `GEMINI.md` dan folder `.agents/`).

   * **Abaikan dan jangan pernah bergantung pada** konfigurasi parent (`D:\CODE-REPO\GEMINI.md`, `D:\CODE-REPO\.agent\`) maupun global (`~/.gemini/GEMINI.md`, `~/.gemini/config/skills/`, `~/.gemini/config/rules/`).

   * **Dilarang keras memodifikasi file apa pun di luar `D:\CODE-REPO\learn-harnes-0-07`** (termasuk `D:\CODE-REPO\` atau `~/.gemini/`).

3. **Strategi MCP & Plugin (Local-First, Global-Fallback):**

   * Audit read-only `~/.gemini/config/mcp_config.json`, `~/.gemini/antigravity/mcp_config.json`, dan `~/.gemini/config/plugins/` terlebih dahulu.

   * Semua MCP lokal di `.agents/mcp_config.json` wajib memakai prefix `lh-` agar tidak bertabrakan dengan server global yang sudah berjalan.

   * Bangun plugin lokal mandiri `.agents/plugins/learnharness-ops/` memakai `${PLUGIN_ROOT}` dan validasi dengan `agy plugin validate --strict`.

   * Izinkan `github` / `graphify` dari global hanya sebagai fallback terdokumentasi di `GEMINI.md`, dan **kecualikan** injeksi aturan memori lintas-proyek global (`claude-mem` / `ai-memory`).

4. **Proteksi Artefak Read-Only & Data Pengguna:**

   * Jangan ubah artefak Craft Anything: `craft.json`, `capture/`, `checks/`, `inbox/`, `investigation.cany/`, `feed.json`, `usage.json`.

   * Jangan hapus atau merusak data live di `app/data/`.

## 2. Standar Kualitas Penulisan Wajib (Untuk Semua Komponen Kustom)

Setiap file yang dibuat kustom (karena belum tersedia di internet) wajib mematuhi standar resmi **`agentskills.io/specification`** dan **Google Antigravity 2.0+**:

* **Standar `SKILL.md` (`.agents/skills/<skill-name>/SKILL.md`):**

  * YAML frontmatter wajib:
    * `name`: 1–64 karakter, huruf kecil/angka/hyphen (`a-z`, `0-9`, `-`), tanpa `--` beruntun, **persis sama dengan nama folder induk**.
    * `description`: 1–1024 karakter, tegas menjelaskan *apa fungsinya*, *kapan dipakai (keyword pemicu)*, dan *kapan tidak dipakai*.
    * `compatibility`: syarat lingkungan singkat (maks 500 char).
    * `metadata`: `version`, `origin` (`"adapted"` atau `"custom"`), `source` (URL repo sumber jika diadaptasi).
  * Panjang body `SKILL.md` **maksimal 500 baris** (progressive disclosure: pindahkan skema/referensi panjang ke `references/`, skrip ke `scripts/`).
  * Wajib memuat 6 bagian: `## When to Use`, `## When NOT to Use`, `## Step-by-Step Procedure`, `## Input / Output Contract`, `## Edge Cases & Gotchas`, dan `## Verification Gate`.
  * Skrip pendamping dipanggil sebagai *black-box* (`--help` dulu).

* **Standar Rules (`.agents/rules/*.md`):**

  * Wajib memiliki YAML frontmatter `trigger: always_on` atau `trigger: glob` dengan `globs: [...]` (aturan tanpa `trigger:` tidak akan dimuat Antigravity).
  * Deklaratif, ringkas, langsung ke invariant proyek, tanpa narasi basa-basi.

* **Standar Custom Agents (`.agents/agents/*.md`):**

  * YAML frontmatter wajib: `name`, `description`, `inheritCustomizations: false`, `inheritMcp: true`, `skills: [...]` (hanya skill yang eksis di `.agents/skills/`).
  * Body wajib memuat: `## Role & Mission`, `## Strict Boundaries`, `## Operating Protocol`, `## Handoff Contract`, dan `## Done-Bar`.

* **Standar Plugin Lokal (`.agents/plugins/learnharness-ops/`):**

  * `plugin.json` valid sesuai skema Antigravity, path portabel via `${PLUGIN_ROOT}`, lulus `agy plugin validate --strict`.

## 3. Konteks Teknis & Pedagogis Proyek yang Harus Diakomodasi

* **Stack Engineering:** Backend Python 3.12+ (`app/`: `core/`, `engine/`, `server/`, `store/`, `ui/`, `tests/`), Frontend React 19 + TypeScript 5.7 + Vite 6 + Tailwind CSS v4 + KaTeX (`app/web/`), Desktop PyWebView EdgeChromium (`app/desktop.py`) + fallback Tkinter (`app/ui/`), packaging `PyInstaller` (`build_exe.ps1`, `build_exe.py`, `LearnHarness.spec`).

* **Arsitektur Pembelajaran Inti (`docs/01-vision-and-pedagogy.md` & `app/core/prompts.py`):**

  * 5 peran runtime: `prober`, `teacher`, `extractor`, `auditor`, `side`.
  * Siklus pedagogis: `Probe` (`ask_user_question`, diagnostic `quiz`, `YOUR THINKING`, `confidence` 0–100%, `dont_know`, `probe_done`) -> `Plan` (`plan_init` DAG asiklik) -> `Teach` (Principle I & II, `PREDICTION` quiz, `Side Chat + Cite`, `DrawingPad`, `codegraph_explore`) -> `Consolidate` (proposisi `n_*`, rantai `arg_*`, Tarjan SCC, PDF/notes ingestion, Obsidian export) -> `Retain` (`Practice Sets` AI Grader & FSRS-6 Flashcards pure-Python 21 bobot, `R = 0.9`, 0 token LLM).
  * Roadmap utama pembelajaran: **Cross-Session Adaptive Learner Profile**.

* **Invariant Wajib:**

  * Import root Python: `app/` (`core.*`, `engine.*`, `store.*`, `server.*`, `ui.*`).
  * Semua baca/tulis `app/data/` lewat `AppStorage` (`RLock` + atomic `.tmp` + `os.replace`).
  * Server HTTP/SSE hanya bind ke `127.0.0.1` dengan validasi `Origin`.
  * `app/MECHANICS.md`, `app/mechanics.json`, dan `app/core/settings.py` harus selalu sinkron.
  * Gunakan Python dari `app\.venv\Scripts\python.exe` (fallback `C:\Users\darma\.local\bin\python.exe`) untuk menghindari `os error 1920` dari WindowsApps stub.

* **Backlog Patch Aktif (`docs/Problem_note/`):** `T1`–`T10`, `UX1`–`UX9`, `AT1`–`AT6`, dan `S1`–`S4`.

## 4. Instruksi Eksekusi Bertahap

Kerjakan fase demi fase secara berurutan. Jangan melompat ke fase berikutnya sebelum verifikasi fase saat ini lulus.

### Fase 1 — Audit Read-Only Lingkungan & Verifikasi Katalog Internet

1. Verifikasi working directory adalah `D:\CODE-REPO\learn-harnes-0-07` dan memiliki `.git`.

2. Cek keberadaan dan versi: `agy`, `app\.venv\Scripts\python.exe`, `C:\Users\darma\.local\bin\python.exe`, `node`, `npm`, `npx`, `uv`/`uvx`, `codegraph`, dan `git`.

3. Baca (read-only) `~/.gemini/config/mcp_config.json`, `~/.gemini/antigravity/mcp_config.json`, dan daftar `~/.gemini/config/plugins/`.

4. Verifikasi ketersediaan paket MCP & repo skill dari katalog Bagian 1 (cek mana yang bisa langsung diunduh/diadaptasi lokal vs yang tidak tersedia atau butuh fallback). Tampilkan tabel keputusan singkat **Adopsi/Adaptasi vs Buat Kustom** sebelum menulis file.

### Fase 2 — Fondasi Isolasi (`GEMINI.md`, `.geminiignore`, `.agents/rules/`)

1. Buat `.geminiignore` di root proyek mengecualikan `app/.venv/`, `app/web/node_modules/`, `app/web/dist/`, `dist/`, `build/`, `capture/`, `checks/`, `inbox/`, `investigation.cany/`, `**/__pycache__/`, `*.pyc`, `*.tsbuildinfo`.

2. Perbarui `GEMINI.md` di root proyek berisi: **Strict Isolation Contract** di baris teratas, arsitektur dua pilar (Engineering + Pembelajaran), batas editable vs read-only, peta 9 agent, 18 skill (5 adopsi + 13 kustom), 6 MCP lokal (`lh-*`) + global fallback, perintah verifikasi resmi, dan protokol Git.

3. Buat **6 file rule** di `.agents/rules/` (semua wajib punya `trigger:` sesuai Bagian 2):

   * `00-isolation-and-boundaries.md` (`trigger: always_on`)
   * `01-python-backend.md` (`trigger: glob`, `globs: ["app/**/*.py"]`)
   * `02-react-frontend.md` (`trigger: glob`, `globs: ["app/web/**/*"]`)
   * `03-mechanics-and-pedagogy.md` (`trigger: glob`, `globs: ["app/core/**/*", "app/MECHANICS.md", "app/mechanics.json"]`)
   * `04-verification-and-git.md` (`trigger: always_on`)
   * `05-learning-and-pedagogy-quality.md` (`trigger: glob`, `globs: ["app/core/prompts.py", "app/core/flashcards.py", "app/core/graph.py", "app/core/question_core.py", "app/core/plan_tree.py", "app/engine/orchestrator.py", "docs/01-vision-and-pedagogy.md"]`)

### Fase 3 — Adopsi Skill Internet + Pembuatan 9 Agent & 13 Skill Kustom

1. **Adopsi & Adaptasi Lokal (5 Skill dari Internet):** Ambil atau adaptasi 5 skill terverifikasi berikut ke `.agents/skills/` dengan `metadata.origin: "adapted"` dan `metadata.source: "<URL>"`, sambil menyelaraskannya ke konteks LearnHarness (tanpa referensi proyek luar):

   * `react-best-practices/SKILL.md` (dari `vercel-labs/agent-skills`)
   * `web-design-guidelines/SKILL.md` (dari `vercel-labs/agent-skills`)
   * `systematic-debugging/SKILL.md` (dari `obra/superpowers`)
   * `verification-before-completion/SKILL.md` (dari `obra/superpowers`)
   * `exam-prep-active-recall/SKILL.md` (dari `ZeKaiNie/universal-examprep-skill`)

2. **Buat 13 Skill Kustom Spesifik LearnHarness** di `.agents/skills/<nama>/SKILL.md` dengan `metadata.origin: "custom"` mengikuti seluruh standar Bagian 2 (`< 500` baris, 6 section wajib):

   * *Engineering & Maintenance (7):* `lh-dev-bootstrap`, `lh-patch-cycle`, `lh-agy-token-tuning`, `lh-ui-verify`, `lh-build-release`, `lh-maintenance-audit`, `lh-docs-sync`.
   * *Pembelajaran & Pedagogi Inti (6):* `lh-pedagogy-prompt-lab`, `lh-learner-profile-engine`, `lh-kg-pdf-obsidian`, `lh-practice-fsrs-tuning`, `lh-codebase-study-mode`, `lh-session-replay-audit`.

3. **Buat 9 Custom Agent** di `.agents/agents/*.md` (`inheritCustomizations: false`, `inheritMcp: true`, terikat ke kombinasi skill adopsi + kustom di atas):

   * *Engineering & Ops (5):* `lh-orchestrator.md`, `lh-backend-engine.md`, `lh-frontend-ui.md`, `lh-qa-verifier.md`, `lh-release-maintainer.md`.
   * *Pembelajaran & Pedagogi Inti (4):* `lh-pedagogy-architect.md`, `lh-knowledge-curator.md`, `lh-assessment-coach.md`, `lh-learning-evaluator.md`.

### Fase 4 — MCP Lokal (`lh-*`), Hooks Penjaga & Plugin Mandiri

1. Buat `.agents/mcp_config.json` mengonfigurasi server lokal berprefix `lh-*` (`lh-codegraph`, `lh-chrome-devtools`, `lh-context7`, `lh-pdf-docling`, `lh-obsidian-vault`, `lh-fetch-docs`) sesuai hasil verifikasi Fase 1 untuk Windows 11, tanpa hardcoded secret.

2. Buat `.agents/hooks.json` (`PreToolUse`, `PostToolUse`, `Stop`) terhubung ke `.agents/plugins/learnharness-ops/scripts/guard_isolation.py`.

3. Buat plugin lokal mandiri `.agents/plugins/learnharness-ops/` (`plugin.json`, `README.md`, `scripts/guard_isolation.py`, `scripts/check_mechanics_sync.py`, `scripts/validate_prompts_contract.py`, `scripts/check_kg_integrity.py`, `scripts/audit_learning_sessions.py`).

4. Jalankan `agy plugin validate --strict .agents/plugins/learnharness-ops` dan catat hasilnya.

### Fase 5 — Skrip Verifikasi, Evaluasi Pembelajaran, Maintenance & Dev (`scripts/`)

Buat **5 skrip PowerShell** yang idempoten dan aman terhadap WindowsApps Python stub:

1. `scripts/verify_all.ps1`: `compileall` + `unittest discover -s app/tests -v` + `npm run build` (`app/web/`) + `check_mechanics_sync.py`.

2. `scripts/eval_learning_pipeline.ps1`: `validate_prompts_contract.py` + `check_kg_integrity.py` + `audit_learning_sessions.py` + `test_core.py` & `test_v070_parity.py`.

3. `scripts/audit_isolation.ps1`: Memvalidasi isolasi **sekaligus standar kualitas `agentskills.io`**:

   * Semua 6 rule punya `trigger:`.
   * Semua 18 `SKILL.md` punya frontmatter `name` (persis sama dengan nama folder, valid regex `^[a-z0-9]+(-[a-z0-9]+)*$`), `description` (non-empty <= 1024 char), `metadata.origin`, panjang <= 500 baris, dan section wajib hadir.
   * Semua 9 agent punya `inheritCustomizations: false` dan hanya mereferensikan skill lokal yang eksis.
   * Semua file JSON di `.agents/` valid dan seluruh nama server MCP memakai prefix `lh-`.
   * Nol referensi ke `D:\CODE-REPO\.agent`.

4. `scripts/maintenance_patch.ps1`: Mode `-CheckOnly` (`pip list --outdated`, `npm outdated`, `npm audit`, cek `.codegraph/`) dan `-BackupData` (backup ber-timestamp `app/data/` ke `backups/`).

5. `scripts/dev_session.ps1`: Launcher `-Mode dev|desktop|agy`.

### Fase 6 — Pengujian Menyeluruh & Laporan Akhir

1. Jalankan `.\scripts\audit_isolation.ps1`, `.\scripts\verify_all.ps1`, dan `.\scripts\eval_learning_pipeline.ps1`; pastikan semuanya keluar dengan exit code `0`.

2. Uji `guard_isolation.py` secara langsung dengan simulasi positif (`app/core/settings.py` -> allow) dan negatif (`craft.json` dan `D:\CODE-REPO\GEMINI.md` -> deny).

3. Jangan lakukan `git push` otomatis sebelum saya meninjau; tampilkan `git status --short` dan laporan akhir yang memuat:

   * Tabel pemisahan jelas: komponen yang **Diadopsi/Diadaptasi dari Internet** (beserta sumbernya) vs komponen **Dibuat Kustom** (beserta status lolos standar `agentskills.io`).
   * Daftar MCP lokal (`lh-*`) yang aktif vs global fallback.
   * Output nyata `audit_isolation.ps1`, `verify_all.ps1`, `eval_learning_pipeline.ps1`, `agy plugin validate`, dan uji hook guard.
   * Rekomendasi langkah berikutnya untuk mengeksekusi backlog `T1`–`T10`, `UX1`–`UX9`, dan *Cross-Session Adaptive Learner Profile*.