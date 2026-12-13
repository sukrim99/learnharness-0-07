# Audit Efektivitas, Efisiensi & Arsitektur Menyeluruh — LearnHarness (`app/`)

* **Tanggal:** 2026-12-06

* **Status:** Living Audit / Pra-Implementasi

* **Relasi:** [token-usage-audit.md](https://www.google.com/search?q=token-usage-audit.md) (`T1`–`T10`), [ux-and-adaptive-tone-audit.md](https://www.google.com/search?q=ux-and-adaptive-tone-audit.md) (`UX1`–`UX6`, `AT1`–`AT6`)

* **Ruang Lingkup:** Seluruh codebase LearnHarness v0.7.0 (`app/core/`, `app/engine/`, `app/server/`, `app/store/`, `app/ui/`, `app/web/`, `scripts/build_exe.py`, dan `app/tests/`)

## 1. Ringkasan Eksekutif

Secara desain pedagogis dan fondasi teknis lokal, **LearnHarness v0.7.0 sudah berada di jalur yang sangat tepat**—alur `Probe -> Plan DAG -> Teach -> Knowledge Graph -> Practice -> FSRS-6` jauh lebih terstruktur dibanding chat AI biasa, dan seluruh 32 unit test (`app/tests/`) lulus tanpa error.

Namun, audit menyeluruh terhadap \~23.486 baris codebase menunjukkan bahwa **efektivitas belajar terpotong di titik transisi penting** dan **efisiensi sistem bocor di tiga lapisan sekaligus**:

1. **Efisiensi Token & Latensi AI** (sudah terpetakan akurat di `token-usage-audit.md` `T1`–`T10`): overhead cold-start `agy` \~20K–21K input/call, default `strong/high` di semua fase, dan background extraction 2-call stateless.

2. **Efisiensi Codebase & Runtime**: pajak *dual-UI* (4.570 baris Tkinter legacy di `app/ui/` di samping React 19), duplikasi logika domain di `domain.ts`, ketiadaan read cache di `fs_store.py`, dan cold-start lambat akibat PyInstaller `--onefile`.

3. **Kesenjangan Backend vs UI**: beberapa fitur bernilai tinggi yang sudah matang di backend (ekstraksi PDF hingga 120 halaman dan ekspor bundle Obsidian) belum disambungkan ke React UI, sementara Flashcards belum memiliki keyboard shortcut untuk review cepat.

### Matriks Penilaian Kondisi Saat Ini

| Dimensi | Kondisi | Akar Masalah Utama | 
| ----- | ----- | ----- | 
| **Efektivitas Pedagogis** | Kuat di konsep, macet di eksekusi | Dead-end setelah `probe_done` (`UX1`), probing kepanjangan (`UX3`), dan fitur PDF/Obsidian backend belum bisa dipakai dari UI (`UX7`). | 
| **Efisiensi Token & Latensi** | Lemah (bottleneck utama) | Cold-start `agy` tiap turn (`T1`, `T2`), model/thinking terlalu berat untuk fase ringan (`T3`), fallback full-prompt (`T4`), background extraction 2-call (`T5`). | 
| **User Experience (UX)** | Baik, ada friksi mikro | Spoiler `correctAnswer` saat streaming (`UX2`), Flashcards tanpa shortcut/Undo (`UX8`), Drawing Pad terputus dari sesi (`UX9`). | 
| **User Interface (UI)** | Rapi, namun berat dirawat | 3 komponen React monolit (`GraphWorkspace`, `SettingsModal`, `App.tsx`) dan inkonsistensi bahasa UI vs bahasa sesi (`UI1`, `UI2`). | 
| **Efisiensi Sistem & Codebase** | Solid di core, boros di duplikasi | Pajak *dual-UI* 4.570 baris Tkinter (`S1`), duplikasi `domain.ts` 451 baris (`S2`), tanpa cache di `fs_store.py` (`S3`), dan overhead `--onefile` (`S4`). | 

## 2. Daftar Komponen yang WAJIB Dipertahankan (`K1`–`K6`)

Agar iterasi berikutnya tetap fokus dan tidak terjebak *over-engineering* atau refactor yang merusak hal yang sudah bekerja baik, enam keputusan arsitektur berikut **harus dipertahankan**:

### `K1` — Arsitektur 100% Lokal + Keamanan Loopback & Atomic JSON/JSONL

* **Lokasi:** `app/server/api.py`, `app/store/fs_store.py`

* **Alasan Dipertahankan:** Binding ketat ke `127.0.0.1`, validasi `Origin` untuk mencegah cross-origin mutation, serta penulisan atomik (`os.replace`) dengan `RLock` sudah solid dan terverifikasi unit test. Penyimpanan JSON/JSONL mudah di-backup, human-readable, dan bebas migrasi skema.

* **Batas Perubahan:** Jangan migrasi ke SQLite/PostgreSQL selama skala pemakaian masih personal (<500 sesi / <5.000 node). Cukup tambahkan read cache di memori (`S3`).

### `K2` — Stack Desktop PyWebView EdgeChromium + React 19 + Tailwind CSS v4

* **Lokasi:** `app/desktop.py`, `app/web/package.json`

* **Alasan Dipertahankan:** Jauh lebih ringan di RAM dan ukuran distribusi dibanding Electron, sekaligus tidak memerlukan rewrite backend ke Rust seperti Tauri. Integrasi dark titlebar Windows 11 (`DwmSetWindowAttribute`) juga sudah rapi.

* **Batas Perubahan:** Pertahankan stack ini sebagai satu-satunya jalur UI utama.

### `K3` — Mesin Spaced Repetition FSRS-6 Pure-Python (Offline, 0 Token LLM)

* **Lokasi:** `app/core/flashcards.py` (252 baris)

* **Alasan Dipertahankan:** Implementasi 21 bobot standar FSRS-6 (`schedule_fsrs6`, `preview_intervals`, target retensi `0.9`) berjalan lokal tanpa satu pun panggilan LLM saat review. Ini adalah fondasi retensi jangka panjang paling efisien di aplikasi.

* **Batas Perubahan:** Jangan ubah algoritma intinya; perbaikan cukup di lapisan UX review (`UX8`).

### `K4` — Canvas Rendering Knowledge Graph di Web UI

* **Lokasi:** `app/web/src/components/GraphWorkspace.tsx`

* **Alasan Dipertahankan:** Sudah menangani HiDPI (`devicePixelRatio`), *4-anchor collision-avoidant node labels* (`rectsOverlap` + `placedLabels`), navigasi keyboard, dan drag-and-save posisi node.

* **Batas Perubahan:** Jangan ganti ke library berat seperti D3/Cytoscape kecuali jumlah node aktif menembus ribuan dan performa frame turun nyata. Refactor cukup memecah struktur file (`UI1`).

### `K5` — Side Conversation + Cite & CodeGraph Fallback Scan

* **Lokasi:** `app/engine/orchestrator.py`, `app/engine/codegraph_bridge.py` (290 baris)

* **Alasan Dipertahankan:** Memisahkan pertanyaan sampingan di Side Chat agar tidak merusak `Plan Tree` adalah keputusan desain belajar yang sangat efektif. Begitu juga `_fallback_scan` read-only di `codegraph_bridge.py` yang membuat eksplorasi repo tetap berjalan mulus meski `.codegraph/` belum diindeks.

* **Batas Perubahan:** Pertahankan konsepnya; cukup optimalkan reuse `agySideConversationId` (`T5`) agar Side Chat lebih hemat token.

### `K6` — Renderer `ProseMarkdown.tsx` (GFM + KaTeX + Copy Code)

* **Lokasi:** `app/web/src/components/ProseMarkdown.tsx` (106 baris)

* **Alasan Dipertahankan:** Ringan, bersih, sudah mendukung tabel GFM, formula LaTeX via `remark-math` + `rehype-katex`, dan tombol salin kode per blok.

* **Batas Perubahan:** Tidak perlu diganti.

## 3. Audit Sistem, Arsitektur & Efisiensi Codebase (`S1`–`S5`)

*(Melengkapi `T1`–`T10` di `token-usage-audit.md`)*

### [x] `S1` — Pajak Pemeliharaan Dual-UI (4.570 Baris Legacy Tkinter)

* **Lokasi:** `app/ui/` (`session_view.py` 1.271L, `app_window.py` 1.074L, `graph_canvas.py` 824L, `theme.py` 418L, `settings_dialog.py` 350L, `codegraph_panel.py` 324L, `practice_view.py` 309L)

* **Akar Masalah:** Aplikasi memelihara dua antarmuka penuh secara paralel (\~4.570 baris Tkinter + \~6.600 baris React). Setiap perubahan fitur (mis. akuntansi token `T7`, adaptasi nada `AT5`, atau perbaikan alur sesi) menuntut pekerjaan ganda atau berakhir tidak sinkron.

* **Dampak:** Memperlambat kecepatan pengembangan, memperbesar area permukaan bug, dan mengaburkan fokus kualitas UI utama.

* **Rekomendasi:** Tetapkan `app/ui/` berstatus **frozen / deprecated** (hanya dipertahankan sebagai emergency fallback bila WebView2 bermasalah) dan hentikan kewajiban *feature parity* di Tkinter. Pertimbangkan penghapusan penuh setelah distribusi WebView2 stabil.

### [x] `S2` — Duplikasi Logika Domain antara Python (`app/core/`) dan TypeScript (`domain.ts`)

* **Implementasi Wave 4:** [api.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/server/api.py) kini menyertakan `derivedPhase`, `derivedPlanStatuses`, dan `derivedPlanOrder` dari Python SSOT pada respons chat/bootstrap serta menjalankan `grade_quiz` di server saat `/api/chats/{id}/answer` dipanggil; `PlanTreeSvg.tsx` dan `SessionWorkspace.tsx` memprioritaskan state dari server (`domain.ts` menjadi fallback lokal).

* **Lokasi:** `app/web/src/lib/domain.ts` (451 baris) vs `app/core/` (`phases.py`, `plan_tree.py`, `question_core.py`, `settings.py`)

* **Akar Masalah:** Logika inti seperti `phaseAt3`, `topologicalOrder`, `derivePlanStatuses`, `seededShuffle`, `gradeQuiz`, dan konstanta ladder diimplementasikan ulang di TypeScript.

* **Dampak:** Risiko *drift* (perbedaan hasil antara backend dan frontend) setiap kali aturan mekanik berubah, serta beban update ganda.

* **Rekomendasi:** Jadikan backend Python sebagai *single source of truth* untuk state turunan (status plan DAG, hasil grading kuis, fase aktif) dan sertakan langsung dalam respons API, sehingga `domain.ts` hanya menyimpan utilitas format/UI murni.

### [x] `S3` — Tidak Ada In-Memory Read Cache di `AppStorage`

* **Lokasi:** `app/store/fs_store.py` (350 baris)

* **Akar Masalah:** Setiap panggilan API membaca ulang file JSON/JSONL langsung dari disk tanpa cache memori.

* **Dampak:** Saat ini masih cepat untuk data kecil, tetapi akan mulai terasa lambat saat daftar sesi, node Knowledge Graph, dan kartu FSRS bertambah banyak (terutama saat endpoint bootstrap atau filter dipanggil berulang).

* **Rekomendasi:** Tambahkan cache memori sederhana di dalam `AppStorage` (dilindungi `RLock` yang sudah ada) dengan invalidasi otomatis pada setiap operasi write/delete.

### [x] `S4` — Overhead Cold-Start Packaging PyInstaller `--onefile`

* **Lokasi:** `scripts/build_exe.py` (baris 88–106)

* **Akar Masalah:** Flag `--onefile` membungkus seluruh runtime Python, `pywebview`, `pypdf`, dan `app/web/dist` ke satu executable yang harus diekstrak ulang ke direktori temporer `_MEI*` setiap kali aplikasi dijalankan.

* **Dampak:** Menambah latensi startup 2–5 detik di setiap peluncuran dan lebih sering memicu pemindaian ulang Windows Defender.

* **Rekomendasi:** Sediakan mode build `--onedir` (folder portable siap pakai dengan shortcut `.exe`) untuk pemakaian harian yang instan; simpan `--onefile` hanya jika benar-benar butuh distribusi satu file tunggal.

### [x] `S5` — Penanganan Reconnect & Resync SSE di Frontend Belum Eksplisit

* **Lokasi:** `app/web/src/App.tsx`, `app/server/api.py`

* **Akar Masalah:** Backend sudah mengirim heartbeat SSE, tetapi `EventSource` di frontend belum memiliki mekanisme *reconnect backoff* dan sinkronisasi ulang state (`bootstrap` / active chat refresh) saat koneksi lokal sempat terputus (mis. setelah laptop sleep/wake).

* **Dampak:** UI berpotensi berhenti menerima update background job (ekstraksi graph/flashcard) secara diam-diam sampai halaman di-refresh manual.

* **Rekomendasi:** Tambahkan handler `onerror` dengan indikator status koneksi ringan dan resync otomatis saat SSE tersambung kembali.

## 4. Audit UX Lanjutan (`UX7`–`UX10`)

*(Melanjutkan `UX1`–`UX6` di `ux-and-adaptive-tone-audit.md`)*

### [x] `UX7` — Fitur Backend PDF Import & Obsidian Bundle Export Belum Tersambung ke React UI

* **Lokasi:** `app/server/api.py` (`/api/notes/extract-file`, `/api/obsidian/export`), `app/core/pdf_obsidian.py` (195 baris), `app/web/src/`

* **Akar Masalah:** Backend sudah mendukung ekstraksi file `.pdf` (via `pypdf`, hingga 120 halaman / 25 MiB), `.tex`, `.rst`, `.adoc`, serta ekspor bundle Obsidian lengkap dengan `[[wikilinks]]`. Namun hasil pemeriksaan `app/web/src/` menunjukkan frontend **tidak pernah memanggil** `/api/notes/extract-file` maupun `/api/obsidian/export` (ditambah bug `orch.start_notes_import` di `api.py:888` / `T10`).

* **Dampak:** Nilai belajar dari sumber nyata (materi kuliah PDF, catatan Markdown panjang, integrasi vault Obsidian) terkunci di backend dan tidak bisa dimanfaatkan pengguna lewat UI.

* **Rekomendasi:** Perbaiki `T10` terlebih dahulu, lalu sambungkan tombol `Import Notes / PDF` dan `Export Obsidian Vault` di React UI ke kedua endpoint tersebut.

### [x] `UX8` — Friksi Kecepatan Review di `FlashcardsWorkspace.tsx`

* **Lokasi:** `app/web/src/components/FlashcardsWorkspace.tsx` (278 baris)

* **Akar Masalah:** Belum ada keyboard shortcut (`Space` untuk flip jawaban, `1`–`4` untuk rating `Again`/`Hard`/`Good`/`Easy`), belum ada tombol `Undo` jika salah pencet rating, belum ada fitur edit teks kartu, dan belum ada filter deck berdasarkan folder/topik.

* **Dampak:** Review spaced repetition terasa jauh lebih lambat dibanding Anki karena semua interaksi bergantung pada klik mouse, dan kesalahan klik rating langsung merusak jadwal interval FSRS-6 kartu tersebut.

* **Rekomendasi:** Tambahkan keyboard shortcut standar (`Space`, `1`–`4`), tombol `Undo` 1-langkah untuk rating terakhir, edit inline kartu, dan filter per folder/topik.

### [x] `UX9` — Kesenjangan Ekspektasi pada `DrawingPadModal.tsx`

* **Lokasi:** `app/web/src/components/DrawingPadModal.tsx` (185 baris), `app/web/src/components/SessionWorkspace.tsx`

* **Akar Masalah:** Kanvas coretan hanya memiliki aksi lokal (`Clear` dan `Download PNG`), belum bisa melampirkan gambar ke chat untuk dibahas AI tutor maupun menyimpannya ke histori sesi.

* **Dampak:** Saat mempelajari matematika, graf, atau arsitektur, pengguna berekspektasi coretan bisa langsung dievaluasi tutor; ketiadaan integrasi membuat fitur terasa seperti modal terpisah.

* **Rekomendasi:** Tentukan salah satu arah secara tegas: (a) integrasikan ekspor PNG sebagai lampiran ke prompt/catatan sesi, atau (b) posisikan secara jelas sebagai *Scratchpad* (papan coret cepat) agar ekspektasi pengguna akurat.

### [x] `UX10` — Guardrail Anti-Overengineering untuk Arsitektur Adaptive Tone (`AT1`–`AT6`)

* **Lokasi:** `docs/audits/ux-and-adaptive-tone-audit.md` (Bagian 2)

* **Akar Masalah:** Rancangan `AT1`–`AT6` (dual-layer profile + EMA decay + `learner_signal` via `lh-tool` + micro check-in + popover override UI) sangat komprehensif, namun jika langsung dibangun penuh sebelum `UX1`–`UX4` dan `T1`–`T4` stabil, kompleksitas prompt dan state bisa menyulitkan debugging.

* **Dampak:** Risiko menunda perbaikan masalah fundamental sambil menambah permukaan bug baru pada instruksi sistem.

* **Rekomendasi:** Terapkan bertahap (**MVP dulu**): mulai dengan deteksi bahasa otomatis (`id`/`en`) + 1 preferensi gaya ringkas di Settings + aturan bahasa di prompt. Baru naikkan ke EMA/continuous loop jika versi ramping terbukti belum cukup adaptif dalam pemakaian nyata.

## 5. Audit UI & Keterawatan Frontend (`UI1`–`UI2`)

### [x] `UI1` — 3 Komponen React Monolit Berisiko Memicu Re-render Luas

* **Implementasi Wave 4:** Logika state & SSE diekstrak ke [useLearnHarnessApp.ts](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/hooks/useLearnHarnessApp.ts), tab pengaturan dipecah ke `app/web/src/components/settings/*.tsx`, panel inspektor dipisah ke [GraphInspectorPanel.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/graph/GraphInspectorPanel.tsx) (`React.memo`), dan `PlanTreeSvg` / `ProseMarkdown` dibungkus `React.memo`.

* **Lokasi:** `app/web/src/components/GraphWorkspace.tsx` (1.383 baris), `app/web/src/components/SettingsModal.tsx` (1.017 baris), `app/web/src/App.tsx` (690 baris dengan **28 `useState`**)

* **Akar Masalah:** State global, orkestrasi SSE, manajemen dialog, dan logika render kanvas terkumpul dalam file yang sangat besar.

* **Dampak:** Perubahan state kecil (mis. update chunk streaming teks) mudah memicu re-render berlebih, dan penambahan fitur baru di Settings/Graph makin rawan regresi.

* **Rekomendasi:** Pecah tanpa perlu menambah library state berat (Redux/Zustand): pisahkan custom hooks (`useAppBootstrap`, `useSessionStream`, `useGraphCanvas`) serta pecah `SettingsModal.tsx` per tab (`GeneralTab`, `ModelsTab`, `PromptsTab`, `GraphTab`).

### [x] `UI2` — Inkonsistensi Bahasa UI & Pemotongan Judul Sidebar

* **Lokasi:** `app/web/src/components/Sidebar.tsx` (661 baris), `app/web/src/components/SessionWorkspace.tsx` (764 baris)

* **Akar Masalah:** Label UI statis berbahasa Inggris (`"What do you want to learn?"`, `"Waiting for your answer"`) sementara sesi aktif pengguna banyak berbahasa Indonesia. Selain itu, judul sesi di sidebar terpotong cukup tajam (`Expected Value &..`) saat lebar panel terbatas.

* **Dampak:** Terasa kurang menyatu saat belajar dalam bahasa Indonesia, dan sesi dengan awalan judul mirip sulit dibedakan cepat di sidebar.

* **Rekomendasi:** Tambahkan tooltip `title` penuh (atau *2-line clamp* yang rapi) pada item sesi sidebar, serta siapkan pemetaan label UI bilingual/ringkas selaras dengan bahasa sesi (`UX5`).

## 6. Peta Prioritas & Urutan Eksekusi Terpadu

Urutan ini menyatukan `token-usage-audit.md`, `ux-and-adaptive-tone-audit.md`, dan temuan baru di dokumen ini berdasarkan **ROI tertinggi vs risiko terendah**:

### Fase 1 — Perbaikan Kritis & Quick Wins (Wajib Duluan)

1. `UX1` — Auto-handoff otomatis setelah `probe_done` ke Teacher (`plan_init` + materi awal).

2. `UX2` — Filter penuh blok ```` ```lh-tool ```` selama live streaming agar `correctAnswer` tidak bocor.

3. `T1`, `T3`, `T4` — Isolasi `cwd` kosong, routing model `cheap`/`low` untuk `probe` & background + batas turn Prober (`UX3`), dan perbaikan `can_use_delta`.

4. `T8`, `T9`, `T10` — Perbaikan save/resolve `prompts`/`plugins` di `settings.py`, prompt override extractor/auditor, dan bug `start_notes_import` di `api.py:888`.

5. `UX4` — Perbaikan bias slider `confidence` saat `dontKnow` aktif + dependency array `useEffect` di `QuizCard.tsx`.

### Fase 2 — Unlock Nilai Tersembunyi & Potong Beban Maintenance

1. `UX7` — Sambungkan `/api/notes/extract-file` (PDF/Markdown) dan `/api/obsidian/export` ke React UI.

2. `UX8` — Tambahkan keyboard shortcuts (`Space`, `1`–`4`), tombol `Undo`, edit kartu, dan filter folder di `FlashcardsWorkspace.tsx`.

3. `S1` — Bekukan `app/ui/` (Tkinter) sebagai emergency fallback tanpa kewajiban parity.

4. `T5`, `T6`, `T7`, `UX6` — Optimasi background extraction, auto-compaction, pemisahan akuntansi token (`contextTokens` vs kumulatif), dan status tahap aktif di SSE.

### Fase 3 — Efisiensi Jangka Panjang & Polish

1. `UI1`, `S2` — Pecah 3 komponen monolit React dan kurangi duplikasi logika domain di `domain.ts`.

2. `S3`, `S4`, `S5` — Tambahkan in-memory cache di `fs_store.py`, opsi build `--onedir` di `scripts/build_exe.py`, dan SSE reconnect/resync di `App.tsx`.

3. `T2` — Evaluasi & implementasi worker persistent `agy --input-format stream-json`.

4. `UX10` (`AT1`–`AT6` versi ramping), `UX9`, `UI2` — Mulai dari adaptasi bahasa/gaya versi MVP, perjelas peran `DrawingPadModal`, dan rapikan tooltip/label sidebar.