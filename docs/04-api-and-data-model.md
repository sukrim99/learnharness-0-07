# 04 — Referensi API Lokal, SSE Events & Data Model

Backend LearnHarness menjalankan server HTTP + *Server-Sent Events* (SSE) berbasis Python stdlib (`ThreadingHTTPServer`) yang terikat eksklusif pada `http://127.0.0.1:<port>`.

---

## 1. Aturan Umum Request & Validasi

- **Content-Type:** JSON (`application/json`).
- **Validasi ID (`chat_id`, `target_id`, `set_id`, `job_id`, `card_id`):** Harus memenuhi regex `^[A-Za-z0-9_-]{1,64}$`.
- **Batas Ukuran Body HTTP:** Maksimum `20 MiB` (`_MAX_BODY_BYTES`).
- **Batas Ukuran File Ekstraksi (`/api/notes/extract-file`):** Maksimum `25 MiB` per file (`MAX_EXTRACT_BYTES`), maksimum `60` file per scan folder, dan maksimum `120` halaman untuk file `.pdf`.
- **Timeout Grading Practice:** `90` detik (`_GRADE_TIMEOUT_SECONDS`).

---

## 2. Daftar Endpoint HTTP API

### 2.1 Sistem, Health & Realtime Events

| Method | Path | Fungsi & Payload Ringkas |
|---|---|---|
| `GET` | `/api/health` | Status kesehatan server (`ok`, `agyBinary`, `codegraphBinary`, `webDistReady`). |
| `GET` | `/api/bootstrap` | Payload lengkap inisialisasi UI (`chats`, `practiceSets`, `graph`, `settings`, `renderSettings`, `models`, `usage`, `jobs`, `agyReady`, `runningChatIds`, `folders`, `flashcards`, `prompts`, `learnerProfile`). |
| `GET` | `/api/events` | Stream **SSE (`text/event-stream`)** dengan heartbeat tiap `15` detik. |

**Event SSE yang dipancarkan broker:**
- `stream_delta` — `{chatId, delta}` potongan teks streaming dari `agy`.
- `turn_started` — `{chatId}` saat giliran agent dimulai.
- `turn_finished` — `{chatId}` saat giliran agent selesai.
- `turn_error` — `{chatId, error}` saat terjadi error turn (kecuali abort).
- `chat_updated` — `{chatId}` atau `{chatId, deleted: true}`.
- `graph_updated` — `{}` saat node/chain/posisi Knowledge Graph berubah.
- `practice_updated` — `{practiceSet}` atau `{error}`.
- `flashcards_updated` — `{added}` / `{reviewed}` / `{deleted}`.
- `jobs_changed` — `{jobs: [...]}` daftar background jobs terkini.
- `agy_refreshed` — `{models, usage, ok}` hasil refresh `agy models` & `agy usage`.
- `learner_profile_updated` — `{profile, chatId?}` saat profil adaptif lintas-sesi diperbarui atau di-reset.

### 2.2 Sesi Belajar (Chats & Side Thread)

| Method | Path | Body / Query & Respons |
|---|---|---|
| `GET` | `/api/chats` | Mengembalikan `{"chats": [...]}` (masing-masing diperkaya `derivedPhase`, `derivedPlanStatuses`, `derivedPlanOrder`). |
| `POST` | `/api/chats` | Membuat sesi baru dan langsung memulai turn pertama. Body: `{topic, modelId?, effort?, repoPath?, codegraphContext?, folder?}` -> `201 {"chat": ...}`. |
| `GET` | `/api/chats/{chat_id}` | Detail sesi + status berjalan: `{"chat": ..., "isRunning": bool}` (dengan `derivedPhase`, `derivedPlanStatuses`, `derivedPlanOrder`). |
| `PATCH` | `/api/chats/{chat_id}` | Ubah metadata sesi (`title`, `folder`, `modelId`, `effort`, `repoPath`). |
| `DELETE` | `/api/chats/{chat_id}` | Hapus sesi dan riwayat retry turn terkait. |
| `POST` | `/api/chats/{chat_id}/messages` | Kirim pesan user baru (`{text, codegraphContext?}`). Mengembalikan `409 Conflict` jika turn sedang berjalan. |
| `POST` | `/api/chats/{chat_id}/answer` | Kirim jawaban kuis / `ask_user_question` (`{toolCallId, verdict}`). Backend menjalankan `grade_quiz` otoritatif untuk `tool-quiz` serta merekam sinyal ke `LearnerProfile`, lalu melanjutkan turn agent. |
| `POST` | `/api/chats/{chat_id}/retry` | Mengulang turn terakhir yang tersimpan di sesi. |
| `POST` | `/api/chats/{chat_id}/abort` | Membatalkan proses `agy` yang sedang berjalan pada sesi tersebut. |
| `POST` | `/api/chats/{chat_id}/extract` | Memulai background job ekstraksi Knowledge Graph dari transkrip sesi -> `{"jobId": ...}`. |
| `POST` | `/api/chats/{chat_id}/side` | Menjalankan **Side Conversation + Cite** (`{question, citedText?}`) -> `{"entry": ..., "chat": ...}`. |
| `GET` | `/api/folders` | Daftar nama folder unik dari seluruh sesi (`{"folders": [...]}`). |

### 2.3 Knowledge Graph, Catatan & Obsidian Export

| Method | Path | Body / Query & Respons |
|---|---|---|
| `GET` | `/api/graph` | Mengambil graph terproses (`view`, `positions`, `renderSettings`, `sourceTitles`). Mendukung query `?folder=<nama>`. |
| `PUT` | `/api/graph/positions` | Menyimpan posisi koordinat node `{positions: {<id>: {x, y}}}`. |
| `POST` | `/api/graph/relayout` | Menghitung ulang tata letak force-directed dan mengembalikan `{positions, view}`. |
| `DELETE` | `/api/graph/targets/{target_id}` | Menghapus target: jika `n_*`, melakukan cascade delete node + chain terkait; jika `arg_*`, hanya menghapus chain tersebut. |
| `POST` | `/api/graph/import` | Mengimpor teks catatan ke Knowledge Graph via job ekstraksi (`{title, text, kind?: "notes-import" \| "codegraph-import"}`) -> `{"jobId": ...}`. |
| `POST` | `/api/notes/extract-file` | Mengekstrak file tunggal atau folder (`{path, importToGraph?: true}`) untuk `.pdf` dan file teks yang didukung -> `{"files": [...], "count": N}`. |
| `GET` | `/api/graph/export-markdown` | Menghasilkan bundle Markdown Obsidian (`{"moc", "files", "nodeCount", "chainCount"}`). |

### 2.4 Practice & FSRS-6 Flashcards

| Method | Path | Body / Respons |
|---|---|---|
| `GET` | `/api/practice` | Daftar seluruh set latihan (`{"practiceSets": [...]}`). |
| `POST` | `/api/practice/generate` | Membuat set soal latihan dari array proposisi (`{title, propositions: [{id?, name, statement}]}`) -> `{"jobId": ...}`. |
| `POST` | `/api/practice/{set_id}/grade` | Menilai jawaban soal terbuka (`{problemId, answer}`) secara sinkron (maks 90s) -> `{"practiceSet": ...}`. |
| `GET` | `/api/flashcards` | Mengembalikan `{"cards": [...]}` dengan tiap item diperkaya `isDue` dan `intervalPreviews` (estimasi interval untuk rating `1..4`). |
| `POST` | `/api/flashcards` | Membuat flashcard manual (`{front, back, deck?, sourceNodeId?, tags?}`). |
| `POST` | `/api/flashcards/generate` | Membuat flashcard otomatis dari node Knowledge Graph yang belum memiliki kartu (`{limit?: 12}`, dibatasi `1..50`). |
| `POST` | `/api/flashcards/{card_id}/review` | Menjadwalkan ulang kartu via FSRS-6 (`{rating: 1 \| 2 \| 3 \| 4}`, tanpa panggilan LLM). |
| `DELETE` | `/api/flashcards/{card_id}` | Menghapus flashcard berdasarkan ID. |

### 2.5 CodeGraph, Settings, Prompts, AGY, Jobs & Pickers

| Method | Path | Body / Respons |
|---|---|---|
| `POST` | `/api/codegraph/status` | Cek status repositori (`{repoPath}`) -> `{ok, indexed, summary}`. |
| `POST` | `/api/codegraph/sync` | Menjalankan `codegraph init` jika `.codegraph/` belum ada, atau `codegraph sync` jika sudah terindeks, pada `{repoPath}`. |
| `POST` | `/api/codegraph/explore` | Menelusuri kode (`{repoPath, query, mode?: "explore" \| "query"}`). Otomatis fallback ke read-only scan jika `.codegraph/` atau `codegraph` CLI tidak ada. |
| `GET` | `/api/settings` | Mengambil `{settings, renderSettings}` yang sudah di-resolve & clamp. |
| `PUT` | `/api/settings` | Menyimpan sebagian atau seluruh `{settings?, renderSettings?}`. |
| `GET` | `/api/prompts` | Mengambil `{defaults, overrides, resolved}` untuk peran `prober`, `teacher`, `extractor`, `auditor`, `side`. |
| `PUT` | `/api/prompts` | Memperbarui override prompt (`{prompts: {role: string \| null}}`); nilai `null`/kosong menghapus override peran tersebut. |
| `POST` | `/api/prompts/reset` | Mengosongkan seluruh custom prompt dan kembali ke `DEFAULT_PROMPTS`. |
| `GET` | `/api/learner-profile` | Mengambil global Adaptive Learner Profile (`{"profile": ...}`). |
| `PATCH` | `/api/learner-profile` | Memperbarui `autoAdapt`, `dimensions`, `preset` 1-klik, `microFeedback`, atau `explicitOverrides` (opsional `chatId` untuk state sesi) -> `{"profile": ..., "chat"?: ...}`. |
| `POST` | `/api/learner-profile/reset` | Mengembalikan global Adaptive Learner Profile ke nilai default. |
| `POST` | `/api/agy/refresh` | Menjalankan ulang probe `agy models` dan `agy usage`. |
| `GET` | `/api/jobs` | Daftar seluruh job ekstraksi/impor/practice. |
| `POST` | `/api/jobs/{job_id}/abort` | Membatalkan background job tertentu. |
| `POST` | `/api/pick-folder` | Membuka dialog native pemilih folder (hanya aktif di PyWebView desktop; mengembalikan `{"unsupported": true}` di `--serve-only`). |
| `POST` | `/api/pick-file` | Membuka dialog native pemilih file teks (membaca isi file jika ukuran `<= 2 MiB`). |

---

## 3. Protokol Blok `lh-tool`

Karena LearnHarness memanggil `agy` CLI dalam mode `--print`, komunikasi pemanggilan tool antara agent dan backend menggunakan fenced code block berlabel `lh-tool` berisi JSON valid:

````markdown
```lh-tool
{"tool": "ask_user_question", "question": "Apa tujuan utama Anda?", "options": [{"label": "Paham konsep dasar", "value": "basics", "description": "Fokus intuisi"}]}
```

```lh-tool
{"tool": "quiz", "nodeId": "slug-1", "kind": "PREDICTION", "question": "...", "options": [{"label": "Opsi A", "value": "a"}], "correctAnswer": "a", "explanation": "..."}
```

```lh-tool
{"tool": "probe_done", "goal": "Memahami ownership Rust", "strands": [{"name": "Move semantics", "floor": "paham stack/heap", "ceiling": "belum paham borrowing"}]}
```

```lh-tool
{"tool": "plan_init", "nodes": [{"id": "slug-1", "title": "Konsep Inti"}], "edges": [{"from": "slug-1", "to": "slug-2"}]}
```

```lh-tool
{"tool": "codegraph_explore", "query": "LearningOrchestrator run_chat_turn"}
```
````

---

## 4. Skema Penyimpanan Lokal (`AppStorage`)

Prioritas penentuan direktori data oleh `default_data_dir()` (`app/store/fs_store.py`):
1. Environment variable `LH_DATA_DIR` (jika diisi).
2. Jika berjalan sebagai executable PyInstaller (`sys.frozen == True`): `%APPDATA%\LearnHarness\data`.
3. Mode development dari source: `<repo>/app/data`.

Jika direktori `chats/` dan `graph/nodes.jsonl` sama-sama kosong saat inisialisasi (`seed_if_empty=True`), `AppStorage` otomatis mengisi data starter awal dari `app/core/seed_data.py`.

| Path Relatif dalam `data/` | Format | Isi |
|---|---|---|
| `chats/<chat_id>.json` | JSON | Transcript pesan, `planTree`, `sideThreads`, `agyConversationId`, `repoPath`, `folder`, usage token. |
| `graph/nodes.jsonl` | JSONL (append delta + atomic rewrite saat hapus) | Log proposisi (`n_<12hex>`); saat `delete_graph_target`, file ditulis ulang secara atomik tanpa entri yang dihapus. |
| `graph/chains.jsonl` | JSONL (atomic rewrite) | Log rantai implikasi (`arg_<12hex>`); ditulis ulang secara atomik setelah `simplify_chains` (`append_graph_delta`) atau penghapusan (`delete_graph_target`). |
| `graph/coverage.jsonl` | Append-only JSONL | Fingerprint pesan/sumber yang sudah diekstrak agar tidak diekstrak ulang secara duplikat. |
| `graph/positions.json` | JSON | Koordinat `{x, y}` tersimpan untuk tiap node dan junction. |
| `graph/sources.json` | JSON | Peta judul sumber belajar (`sourceId -> title`). |
| `practice/<set_id>.json` | JSON | Set latihan terbuka, jawaban pengguna, dan feedback grading. |
| `flashcards/cards.json` | JSON | Daftar kartu FSRS-6 beserta `stability`, `difficulty`, `reps`, `lapses`, `due`. |
| `settings.json` | JSON | Konfigurasi user (`models`, `appearance`, `agent` termasuk `learningTools`, `prompts`, `compaction`). |
| `render-settings.json` | JSON | Parameter visual dan fisika Knowledge Graph. |
| `learner-profile.json` | JSON | Profil pembelajar adaptif lintas-sesi (`dimensions`, `confidenceScore <= 0.92`, `weakNodeIds`, `misconceptions`). |
