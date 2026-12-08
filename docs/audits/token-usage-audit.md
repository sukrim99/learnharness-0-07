# Audit Pemakaian Token & Pipeline AI — LearnHarness (`app/`)

- **Tanggal:** 2026-12-06
- **Status:** Terimplementasi & Terverifikasi (`T1`–`T10` aktif; benchmark live Wave 1 memangkas input baseline `~21,5K -> 2,9K` token (`-86%`) via `app/runtime_agents/` terisolasi; benchmark live Wave 2 worker `T2` memangkas latensi Turn 2 `6.53s -> 3.77s` (`-42%`) dengan `825` `cache_read_tokens`)
- **Relasi:** [ux-and-adaptive-tone-audit.md](ux-and-adaptive-tone-audit.md)
- **Ruang Lingkup:** `app/engine/`, `app/core/`, `app/server/`, `app/ui/`, `app/web/`, dan data sesi di `app/data/`

---

## 1. Ringkasan Eksekutif & Bukti Empiris

Dari pemeriksaan langsung berkas sesi nyata di `app/data/chats/` dan `app/data/graph/coverage.jsonl`, pemakaian token membludak drastis bahkan sebelum sesi belajar benar-benar masuk ke tahap pengajaran (`teach`):

| Berkas Sesi | Jumlah Turn / Status | `inputTokens` | `outputTokens` | Total Tercatat di Chat | Catatan Observasi |
|---|---|---:|---:|---:|---|
| [chat_91cad56e80.json](file:///d:/CODE-REPO/learn-harnes-0-07/app/data/chats/chat_91cad56e80.json#L16-L35) | 1 turn (1 kalimat awal) | 21.499 | 1.106 | 22.605 | Hanya 1 `ask_user_question` pada fase `probe`. |
| [chat_72dce5d089.json](file:///d:/CODE-REPO/learn-harnes-0-07/app/data/chats/chat_72dce5d089.json#L17-L20) | 2 turn (masih `probe`) | 44.909 | 3.105 | 48.014 | Sekitar ~22K input token/turn pada fase awal. |
| [chat_40e7bc65a0.json](file:///d:/CODE-REPO/learn-harnes-0-07/app/data/chats/chat_40e7bc65a0.json#L16-L19) | 7 turn (`probe` hingga `probe_done`) | 256.045 | 21.981 | 278.026 | Belum masuk `plan`/`teach`; teks visible ke user hanya ~2,5K token (~8,5× lebih kecil dari `outputTokens`). |
| [coverage.jsonl](file:///d:/CODE-REPO/learn-harnes-0-07/app/data/graph/coverage.jsonl#L1-L5) | 5 pesan terekstrak (`chat_40e7bc65a0`) | *(tidak dicatat ke chat)* | *(tidak dicatat ke chat)* | *(tersembunyi)* | Memicu background extraction (Extractor + Auditor) yang ikut memotong kuota `agy` di luar counter UI. |

---

## 2. Master Issue Register (`T1`–`T10`)

### A. P0 — Sumber Boros Token Terbesar

#### [x] `T1` — Overhead Sistem `agy` CLI (~20K–21K input/call) & Bocornya `cwd` Repo
- **Lokasi:** [agy_client.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/agy_client.py#L208-L233), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L428), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L726), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L744)
- **Akar Masalah:**
  - `agy_client.run_prompt_stream()` mengeksekusi binary `agy` penuh (agent coding lengkap) via `--output-format stream-json --disable-slash-commands --print=...`.
  - Setiap proses `agy` otomatis memuat system prompt bawaan, daftar built-in tools, katalog skills lokal, rules global/plugin (`~/.gemini/GEMINI.md`, `plugins/*/rules/AGENTS.md`), serta katalog MCP server. Flag `--disable-slash-commands` hanya menonaktifkan ekspansi `/` pada prompt, tidak mematikan context agentic tersebut.
  - Saat `repo_path` kosong (`cwd=None`), `subprocess.Popen` mewarisi working directory proses aplikasi (repo LearnHarness sendiri), sehingga `GEMINI.md` proyek ikut terbaca pada sesi non-kode maupun job background (`Extractor`, `Auditor`, `Practice`, `Side`).
- **Dampak:** Setiap pemanggilan baru membayar overhead dasar ~20K–21K input token dan berisiko tercampur instruksi workspace LearnHarness.
- **Arah Perbaikan:** Arahkan `cwd` ke direktori kosong terisolasi ketika `repo_path` kosong dan pada seluruh job non-repo (`Extractor`, `Auditor`, `Practice`, `Side`), serta gabungkan dengan persistent session (`T2`) dan evaluasi opsi `--agent` minimal pada Deep-Dive Queue.

#### [x] `T2` — Spawn Proses `agy --print=...` Baru di Setiap Turn (Tidak Persistent)
- **Lokasi:** [agy_client.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/agy_client.py#L185-L233)
- **Akar Masalah:** Setiap turn selalu memulai proses OS baru dengan flag `--print=` dan `--conversation`, alih-alih mempertahankan sesi hangat menggunakan protokol streaming dua arah (`--input-format stream-json --output-format stream-json`).
- **Dampak:** Terjadi cold-start CLI dan inisialisasi MCP berulang di setiap turn; peluang pemanfaatan `cache_read_tokens` pada sesi aktif tidak optimal dan latensi antar-turn tinggi.
- **Arah Perbaikan:** Implementasikan pool worker persistent per `chat_id` aktif memakai `agy --input-format stream-json --output-format stream-json` dengan idle timeout dan fallback aman ke `--conversation` jika worker mati/terputus.

#### [x] `T3` — Model & Thinking Effort Default Terlalu Berat untuk Semua Fase + Prober Tidak Dibatasi
- **Lokasi:** [settings.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/settings.py#L42-L46), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L175-L182), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L360-L366), [prompts.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/prompts.py#L9-L32)
- **Akar Masalah:**
  - `DEFAULT_AGY_SLOTS["strong"]` memakai `gemini-4-neon-high` dengan `thinkingLevel: "high"`.
  - Fase `probe` ikut memakai slot `strong` + `high` untuk sekadar menyusun 1 pertanyaan pendek, menghasilkan 1K–3K+ thinking/output token per turn (terlihat pada `chat_40e7bc65a0.json`: 7 turn probing menghabiskan `21.981` output token).
  - `orchestrator.py` memaksa `effort == "off"` naik menjadi `"low"`, sehingga opsi `"off"` di UI/settings tidak pernah diteruskan sebagai minimal/off.
  - `DEFAULT_PROBER_PROMPT` belum membatasi jumlah turn probing (bisa berlarut hingga 5–7+ turn).
- **Dampak:** Pembengkakan masif `output_tokens`/`thinking_tokens` dan kuota model `strong` pada fase awal yang ringan.
- **Arah Perbaikan:** Terapkan routing model & effort per fase (`cheap`/`low` untuk `probe`, `side`, dan background jobs; `strong`/`medium` untuk `plan`/`teach` bila tidak dioverride user per sesi), hormati level thinking paling ringan, dan batasi probing maksimal 2–3 turn di prompt.

---

### B. P1 — Duplikasi Konteks & Panggilan Tersembunyi

#### [x] `T4` — `can_use_delta` Jatuh ke Full Prompt + Transkrip 9K Char di `conv_id` yang Sama
- **Lokasi:** [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L383-L421), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L487-L504)
- **Akar Masalah:**
  - Syarat `can_use_delta` mewajibkan `hop == 0 and last_phase == phase and bool(latest_delta_input)`.
  - Akibatnya, setiap kali fase berganti (`probe -> plan -> teach`) atau saat terjadi CodeGraph hop ke-2/ke-3 (`hop >= 1`), aplikasi jatuh ke `_build_full_prompt()` dan mengirim ulang `sys_prompt`, `plan_json`, `extra_cg` (hingga 4.500 char), dan `_render_transcript_for_prompt()` (hingga 9.000 char) ke dalam `conv_id` yang sudah menyimpan histori percakapan yang sama.
  - Selain itu, pada loop `for tc in tool_calls`, jika ada lebih dari 1 `codegraph_explore` dalam 1 turn, `extra_cg = snippet` menimpa hasil query sebelumnya.
- **Dampak:** Duplikasi konteks riwayat percakapan di dalam conversation yang sudah stateful, serta hingga 3 panggilan LLM berurutan dalam satu turn user.
- **Arah Perbaikan:** Selama `conv_id` aktif: pada transisi fase kirim delta instruksi fase baru + plan ringkas (tanpa `TRANSCRIPT SO FAR`); pada `hop >= 1` kirim hanya hasil `CODEGRAPH EXPLORATION RESULT`; gabungkan seluruh hasil `codegraph_explore` dalam satu turn (tidak saling menimpa) dan batasi hop lebih ketat.

#### [x] `T5` — Background Extraction (2 Call Stateless/Chunk) + Side/Practice Stateless
- **Lokasi:** [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L562), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L571-L583), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L706-L749), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L777-L955)
- **Akar Masalah:**
  - Di akhir tiap turn (`run_chat_turn`), `_maybe_trigger_extraction()` otomatis memicu ekstraksi ke Knowledge Graph saat batch teks melewati `extractionChunkTokens` (`4096`).
  - `_extract_text_into_graph()` mengeksekusi **2 panggilan `agy` stateless** per chunk: Stage 1 (`Extractor` + dump hingga 40 node JSON) dan Stage 2 (`Auditor` + dump hingga 80 node JSON). Setiap call terkena overhead ~21K lagi (contoh: import catatan 5 chunk = 10 call ≈ 210K token overhead).
  - `run_side_turn()`, `generate_practice_set()`, dan `grade_practice_answer()` juga stateless (tanpa `conversation_id`), sehingga setiap klik/tanya membayar ulang full overhead ~21K + konteks.
- **Dampak:** Pengurasan kuota besar-besaran di latar belakang yang tidak terlihat pada meteran token sesi utama.
- **Arah Perbaikan:** Gabungkan Extractor + Auditor menjadi 1 pass (atau jalankan Auditor hanya jika pre-filter kemiripan lokal di Python menemukan kandidat duplikat) dengan daftar node ringkas (`id: name`); beri opsi kontrol auto-extraction; simpan `agySideConversationId` per chat untuk Side Conversation.

---

### C. P1/P2 — Compaction Mati & Akuntansi Meteran Token

#### [x] `T6` — Auto-Compaction (`150.000` Token) Belum Diimplementasikan
- **Lokasi:** [settings.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/settings.py#L69), [SessionWorkspace.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/SessionWorkspace.tsx#L628-L630), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py)
- **Akar Masalah:** `compaction.thresholdTokens` (default `150_000`, floor `32_000`) ada di schema settings dan ditampilkan di UI sebagai pembagi meteran token, tetapi tidak ada logika compaction di `LearningOrchestrator`.
- **Dampak:** Sesi panjang tidak pernah diringkas atau di-reset `agyConversationId`-nya; context window terus membengkak tanpa batas.
- **Arah Perbaikan:** Tambahkan mekanisme auto-compaction saat context size melewati `compaction.thresholdTokens` (ringkas histori + pertahankan `planTree` dan beberapa pesan terakhir, lalu mulai `agyConversationId` baru).

#### [x] `T7` — Akuntansi Token Mencampur Total Kumulatif vs Context Window & Mengabaikan Cache/Thinking/Background
- **Lokasi:** [agy_client.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/agy_client.py#L312-L322), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L463-L465), [SessionWorkspace.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/SessionWorkspace.tsx#L192-L193), [session_view.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/ui/session_view.py#L729-L733)
- **Akar Masalah:**
  - `orchestrator.py` melakukan `+=` terhadap `res.usage.get("input_tokens")` dan `output_tokens` di setiap turn.
  - UI (`SessionWorkspace.tsx` dan `session_view.py`) menjumlahkan `inputTokens + outputTokens` kumulatif dan membandingkannya dengan `compactionThreshold` (yang seharusnya dibandingkan dengan ukuran context window aktif, bukan akumulasi lintas-turn).
  - Field `cache_read_tokens`, `thinking_tokens`, serta token pemakaian background (`Extractor`, `Auditor`, `Side`, `Practice`) tidak dicatat terpisah atau sama sekali hilang.
- **Dampak:** Meteran UI cepat menembus threshold secara semu, tidak membedakan token baru vs cache hit, dan menyembunyikan konsumsi background job.
- **Arah Perbaikan:** Pisahkan struktur `chat.usage` menjadi metrik jelas: `contextTokens` (ukuran konteks turn terakhir untuk bar threshold/compaction), `inputTokens`, `cacheReadTokens`, `outputTokens`, `thinkingTokens`, dan `backgroundTokens`, lalu tampilkan secara akurat di Web UI & Tkinter UI.

---

### D. Bug Konfigurasi & Pipeline Terkait

#### [x] `T8` — Override `prompts` & `plugins` Hilang Saat Save/Resolve Settings
- **Lokasi:** [settings.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/settings.py#L160-L170), [settings.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/settings.py#L189-L194), [settings.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/settings.py#L296-L328)
- **Akar Masalah:** Sanitasi `plugins` dan `prompts` diletakkan di dalam `_sanitize_role_override()` (yang hanya dipanggil untuk `models[slot]`), bukan di top-level `sanitize_user_settings()`. Selain itu `resolve_settings()` hanya menggabungkan `("general", "dictation", "graph", "compaction")`, `models`, `agent`, dan `appearance` — sehingga `prompts` dan `plugins` tidak ikut ter-merge dengan benar.
- **Dampak:** User tidak bisa menyimpan atau memakai prompt yang lebih ringkas via Settings, dan konfigurasi plugin tidak ter-resolve konsisten.
- **Arah Perbaikan:** Pindahkan sanitasi `prompts` dan `plugins` ke level root `sanitize_user_settings()` dan tambahkan merge logic-nya di `resolve_settings()`.

#### [x] `T9` — Extractor & Auditor Mengabaikan Prompt Override User
- **Lokasi:** [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L721-L744)
- **Akar Masalah:** `_extract_text_into_graph()` memakai konstanta hardcoded `EXTRACTOR_SYSTEM` dan `AUDITOR_SYSTEM`, tidak membaca `resolve_prompts(cfg.get("prompts"))`.
- **Dampak:** Kustomisasi prompt untuk `extractor` dan `auditor` tidak pernah berlaku.
- **Arah Perbaikan:** Gunakan `resolve_prompts(cfg.get("prompts"))` pada `_extract_text_into_graph()`.

#### [x] `T10` — Salah Nama Method Saat Import File PDF / Notes
- **Lokasi:** [api.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/server/api.py#L888)
- **Akar Masalah:** Endpoint `/api/notes/extract-file` memanggil `orch.start_notes_import(...)`, padahal method yang tersedia di `LearningOrchestrator` adalah `import_text_into_graph(...)`.
- **Dampak:** Import file notes/PDF ke Knowledge Graph gagal dengan `AttributeError` saat `importToGraph=True`.
- **Arah Perbaikan:** Ubah pemanggilan ke `orch.import_text_into_graph(...)` dengan signature argumen yang sesuai (`source_id`, `title`, `text`, `kind="notes-import"`).

---

## 3. Rencana Urutan Implementasi (3 Gelombang)

1. **Gelombang 1 (Quick Wins — Dampak Besar & Risiko Rendah):**
   - `T1` (isolasi `cwd` kosong untuk sesi non-repo & background jobs)
   - `T3` (routing model/effort per fase + hormati thinking minimal + batas turn Prober)
   - `T4` (perbaikan `can_use_delta` untuk transisi fase & CodeGraph hop + akumulasi `extra_cg`)
   - `T8`–`T10` (perbaikan settings `prompts`/`plugins`, prompt override extractor/auditor, method import notes)
2. **Gelombang 2 (Background Pipeline, Compaction & Accounting):**
   - `T5` (single-pass / pre-filtered extraction + reuse `agySideConversationId` + toggle auto-extract)
   - `T6` (implementasi auto-compaction sesuai `compaction.thresholdTokens`)
   - `T7` (pemisahan `contextTokens`, `cacheReadTokens`, `thinkingTokens`, `backgroundTokens` di backend & UI)
3. **Gelombang 3 (Persistent Streaming Engine):**
   - `T2` (worker persistent `agy --input-format stream-json --output-format stream-json` per sesi + fallback aman ke `--conversation`)

---

## 4. Daftar Investigasi Lanjutan (Deep-Dive Queue)

Hal-hal teknis yang masih perlu dicek sebelum atau saat implementasi dimulai:

1. **Perilaku Riil `agy --conversation` vs `--input-format stream-json` (Live Test di luar sandbox):**
   - Memastikan arti persis field `usage` (`input_tokens`, `cache_read_tokens`, `output_tokens`, `thinking_tokens`, `total_tokens`) saat memakai `--print --conversation <id>` pada versi `agy` lokal vs mode persistent `stream-json` (di docs CLI `stream-json` tertulis `result.usage` bersifat kumulatif sepanjang sesi).
2. **Uji Flag/Konfigurasi Minimal untuk Mengurangi Baseline ~20K `agy` CLI:**
   - Mengecek apakah `agy --agent <minimal-agent>` atau konfigurasi tertentu dapat memangkas jumlah tools/skills/MCP yang dimuat saat mode headless non-coding, atau apakah opsi alternatif seperti `GEMINI_API_KEY` / direct provider dibutuhkan untuk background tasks ringan (`Extractor`, `Auditor`, `Side`).
3. **Audit Lanjutan Area Aplikasi yang Belum Dibaca Penuh:**
   - Memeriksa [app/core/pdf_obsidian.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/pdf_obsidian.py), [app/ui/settings_dialog.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/ui/settings_dialog.py), [app/web/src/components/SettingsModal.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/SettingsModal.tsx), dan [app/web/src/components/CodeGraphModal.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/CodeGraphModal.tsx) untuk memastikan tidak ada trigger LLM tersembunyi, retry loop otomatis, atau sinkronisasi UI yang memicu pemanggilan ganda.
4. **Dampak ke `app/MECHANICS.md` & `app/mechanics.json`:**
   - Memverifikasi nilai default slot model/thinking atau threshold apa saja yang perlu tetap selaras dengan kontrak di [MECHANICS.md](file:///d:/CODE-REPO/learn-harnes-0-07/app/MECHANICS.md) dan [mechanics.json](file:///d:/CODE-REPO/learn-harnes-0-07/app/mechanics.json) jika default diubah.
