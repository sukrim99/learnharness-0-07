# 02 — Panduan Pengguna Lengkap

Panduan ini menjelaskan seluruh workspace, tombol, pintasan keyboard, dan alur kerja di antarmuka modern **LearnHarness v0.7.0** (React + PyWebView).

---

## 1. Navigasi Utama & Pintasan Keyboard

Antarmuka dibagi menjadi **Sidebar** di kiri dan area kerja utama di kanan yang dapat berpindah di antara empat workspace (`WorkspaceView`):
- **Knowledge Graph** (`graph`) — Peta konsep interaktif, tabel rantai implikasi, dan composer sesi baru.
- **Classroom Session** (`session`) — Ruang belajar interaktif bersama agent (`Probe -> Plan -> Teach`).
- **Practice** (`practice`) — Latihan soal terbuka berbasis proposisi graph + koreksi AI.
- **Flashcards** (`flashcards`) — Review spaced repetition FSRS-6 offline.

Dari Sidebar maupun bilah akses cepat, Anda juga bisa membuka modal **CodeGraph Explorer**, **Drawing Pad**, **Command Palette**, dan **Settings**.

| Pintasan | Aksi |
|---|---|
| `Ctrl + K` (atau `Cmd + K`) | Membuka / menutup **Command Palette** untuk melompat cepat ke aksi, sesi chat, atau node Knowledge Graph. |
| `Ctrl + B` (atau `Cmd + B`) | Melipat / membuka **Sidebar** kiri. |

Di bagian bawah Sidebar terdapat status **AGY CLI** (indikator kesiapan `agy`, ringkasan kuota `usage`) dan daftar **Background Jobs** (proses ekstraksi graph, impor catatan, atau generate soal latihan) lengkap dengan tombol abort jika ingin membatalkan job yang sedang berjalan.

---

## 2. Memulai Sesi Belajar Baru

Anda dapat memulai sesi dari composer di **Knowledge Graph** atau menekan **New Teaching Session** (`Ctrl+K` -> *New Teaching Session*):

1. **Tulis topik atau pertanyaan belajar** yang ingin dipelajari.
2. **Pilih Model & Thinking Effort:** Secara default menggunakan slot `strong` dari Settings (default bawaan `gemini-4-neon-high` dengan effort `high`). Pilihan level effort mengikuti `THINKING_LEVELS`: `off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max` (untuk eksekusi turn chat, `off` otomatis diturunkan aman menjadi `low`).
3. **Tautkan Repositori CodeGraph (opsional):** Jika ingin belajar berdasarkan codebase tertentu, pilih folder repositori agar Prober dan Teacher dapat menelusuri kode secara langsung. *(Catatan: pengelompokan `folder` pada sesi juga tersedia di level API lewat `PATCH /api/chats/{chat_id}` dan `GET /api/graph?folder=...`, belum melalui dropdown khusus di Web UI).*

---

## 3. Classroom Session (`SessionWorkspace`)

Workspace ini adalah tempat berlangsungnya dialog adaptif dengan agent:

### 3.1 Phase Indicator & Plan Tree (`PlanTreeSvg`)
- **Phase Pill:** Menampilkan fase aktif sesi saat ini secara real-time: **Probe** -> **Plan** -> **Teach**.
- **Plan Tree DAG:** Saat Teacher memanggil `plan_init`, peta belajar tampil sebagai graf berarah interaktif. Setiap node menampilkan status warna:
  - `done` (emerald) — konsep telah diverifikasi lewat kuis/penjelasan.
  - `current` (amber) — topik yang sedang dipelajari.
  - `next` — langkah berikutnya yang prasyaratnya sudah siap.
  - `upcoming` — topik lanjutan di peta belajar.

### 3.2 Kartu Pertanyaan & Kuis (`QuizCard`)
- **Pertanyaan Pilihan Terarah (`ask_user_question`):** Digunakan Prober untuk menyepakati tujuan belajar Anda.
- **Kuis Pemahaman (`quiz`):**
  - Urutan opsi diacak secara deterministik menggunakan PRNG berbasis `toolCallId` (sehingga tidak berubah-ubah saat UI dirender ulang). Anda juga dapat menekan tombol angka `[1]`–`[9]` pada keyboard untuk memilih opsi dengan cepat.
  - Tersedia tombol **"I don't know yet"** bila Anda belum yakin dan tidak ingin menebak asal.
  - **Confidence Slider (`0%..100%`):** Mengukur tingkat keyakinan Anda sebelum mengirim jawaban.
  - **Kolom `"YOUR THINKING"`:** Tempat menuliskan penalaran Anda—sangat membantu Prober dan Teacher memahami cara berpikir Anda.
  - Di fase **Teach**, kuis baru dimulai dalam kondisi terlipat di balik tombol **"Check your understanding"** agar alur membaca tetap nyaman.

### 3.3 Kontrol Sesi, Side Chat + Cite & Drawing Pad
- **Streaming, Retry & Abort:** Balasan agent mengalir live via SSE. Jika terjadi kendala atau ingin menghentikan respons, gunakan tombol **Abort** atau **Retry**.
- **Side Conversation + Cite:** Masukkan atau tempel kutipan teks di kolom `"Optional cited excerpt..."` pada panel **Side Chat**, lalu ajukan pertanyaan lanjutan. Prompt `side` menjawab secara ringkas tanpa mengubah `planTree` atau memicu perpindahan fase.
- **Drawing Pad (`DrawingPadModal`):** Kanvas coret-coretan gelap (`#141414`) dengan pilihan `pen` / `eraser`, 5 warna pena (`#e6e6e6`, `#e8b84b`, `#5bb98c`, `#e06c75`, `#7aa2f7`), pengatur ketebalan garis, tombol hapus, dan unduh gambar untuk membantu Anda memvisualisasikan konsep sendiri.
- **Extract to Knowledge Graph:** Memicu job ekstraksi manual kapan saja untuk memanen proposisi dan rantai penalaran dari percakapan sesi.

---

## 4. Knowledge Graph & Chains (`GraphWorkspace` & `ChainsTable`)

Seluruh pengetahuan yang terkumpul dari sesi chat maupun impor dokumen hidup di Knowledge Graph:

- **Node Proposisi (`n_<12hex>`) & Chain Junction (`arg_<12hex>`):** Node bulat merepresentasikan proposisi pengetahuan; junction `arg_*` menghubungkan satu atau beberapa premis menuju kesimpulan.
- **Birth-Session Cluster Halos:** Proposisi dikelompokkan menurut sesi kelahirannya (`provenance[0].chatId`) dengan 6 warna halo yang lembut (`Muted Violet`, `Muted Teal`, `Muted Olive`, `Muted Indigo`, `Muted Rose`, `Muted Copper`).
- **Navigasi & Pengaturan Tata Letak:**
  - Geser (*pan*), zoom, atau seret (*drag*) node secara manual—posisi otomatis disimpan ke server.
  - Gunakan **Relayout** untuk menghitung ulang tata letak force-directed (`LINK_DISTANCE = 40`, `CHARGE_STRENGTH = -240`, `ANCHOR_RETENTION = 0.85`).
  - Klik node untuk melihat detail proposisi di panel inspektor, melihat sumber asal, membuat latihan Practice khusus node tersebut, atau menghapus target: menghapus node `n_*` akan menghapus node beserta seluruh chain yang merujuknya (*cascade delete*), sedangkan menghapus `arg_*` hanya menghapus rantai tersebut. *(Filter graph berdasarkan `folder` juga tersedia lewat endpoint `GET /api/graph?folder=<nama>`).*
- **Chains Table:** Tampilan tabular untuk menelusuri seluruh hubungan premis -> kesimpulan secara cepat.

---

## 5. Practice Strengthening (`PracticeWorkspace`)

Workspace Practice membantu menguji penguasaan aktif dengan soal terbuka:

1. Pilih **Knowledge Cluster** target atau **"All Graph Propositions"** (Anda juga bisa memicu latihan untuk satu node spesifik langsung dari panel inspektor node di Knowledge Graph).
2. Klik **Generate Problem Set** untuk membuat satu set soal terbuka (dijalankan sebagai background job).
3. Tulis jawaban Anda dengan kata-kata sendiri, lalu kirim untuk dinilai oleh **AI Grader** (batas timeout grading 90 detik).

---

## 6. Flashcards FSRS-6 (`FlashcardsWorkspace`)

Workspace Flashcards menerapkan algoritma **FSRS-6** pure-Python untuk menjaga retensi memori jangka panjang:

- **Generate dari Graph atau Buat Manual:**
  - Klik **Generate from Graph** untuk membuat kartu otomatis (default hingga 12 kartu baru, maksimal 50 per permintaan) dari node graph yang belum memiliki flashcard.
  - Atau buat kartu manual dengan mengisi `front`, `back`, dan `deck`.
- **Review Offline (0 Panggilan LLM):**
  - Antarmuka menampilkan jumlah kartu yang jatuh tempo (*due*) dan preview interval untuk setiap rating.
  - Klik salah satu dari 4 tombol rating di UI:
    - **Again** (rating `1`) — lupa / perlu diulang segera.
    - **Hard** (rating `2`) — ingat dengan usaha berat.
    - **Good** (rating `3`) — ingat dengan baik sesuai target retensi (`0.9`).
    - **Easy** (rating `4`) — sangat mudah diingat.

---

## 7. Integrasi CodeGraph (`CodeGraphModal`)

CodeGraph memungkinkan LearnHarness mempelajari proyek kode lokal Anda secara akurat:

1. Buka **CodeGraph Explorer** dari Sidebar atau `Ctrl+K`.
2. Masukkan atau pilih path folder repositori lokal.
3. Cek status indeks (`.codegraph/`):
   - Jika belum terindeks, tekan tombol **Index / Sync** untuk menjalankan `codegraph init` (atau `codegraph sync` jika `.codegraph/` sudah ada).
   - Jika `codegraph` CLI tidak tersedia atau repo tidak diindeks, LearnHarness tetap bekerja dengan mode **`fallback-scan`** (pencarian teks read-only pada ekstensi kode seperti `.py`, `.ts`, `.tsx`, `.js`, `.rs`, `.go`, `.java`, `.c`, `.cpp`, `.md`).
4. Gunakan mode **`explore`** (penelusuran alur simbol dan kode sumber verbatim) atau **`query`** (pencarian simbol), lalu sisipkan hasilnya ke konteks sesi atau impor ke Knowledge Graph.

---

## 8. Import PDF/Catatan & Export Obsidian

- **Lewat Web UI:**
  - **Import Notes:** Mendukung pemilihan file teks (`.md`, `.txt`, `.org`) untuk langsung dikirim ke pipeline ekstraksi Knowledge Graph.
  - **Export `.md`:** Mengunduh ringkasan *Map of Content* Knowledge Graph (`_MOC_LearnHarness.md`) yang mengelompokkan proposisi per cluster dengan `[[wikilinks]]`.
- **Lewat Endpoint API Lokal (Kemampuan Penuh Backend):**
  - **`POST /api/notes/extract-file`:** Mengekstrak file tunggal maupun folder batch (maksimum `60` file, batas `25 MiB` per file, mengabaikan `.git`, `.obsidian`, `node_modules`, `.venv`) untuk ekstensi `.md`, `.markdown`, `.txt`, `.org`, `.rst`, `.tex`, `.adoc`, serta **PDF** dengan *selectable text* (`.pdf` via `pypdf`, maksimum `120` halaman).
  - **`GET /api/graph/export-markdown`:** Menghasilkan bundle lengkap berisi `moc` (`_MOC_LearnHarness.md`) sekaligus peta file per proposisi (`files`: `<slug>.md` dengan frontmatter YAML, tautan *Derived From (Premises)*, dan *Leads To (Conclusions)* dalam format `[[wikilinks]]`).

---

## 9. Settings, Kuota AGY & Editable Prompts (`SettingsModal`)

Di dalam **Settings**, Anda dapat mengatur seluruh perilaku aplikasi:

- **Model Slots & Kuota:**
  - Menetapkan model dan thinking effort untuk 3 slot: `strong` (dipakai `prober` & `teacher`), `cheap` (dipakai Extractor, Auditor, Practice Grader, dan Side Chat di `orchestrator.py`; juga menampung peran 0.4.0 seperti `researcher`/`demoBuilder` di skema settings), dan `vision` (disiapkan di skema settings).
  - Tombol **Refresh Models & Quota** memperbarui daftar model dari `agy models` dan tabel kuota dari `agy usage`.
- **Token Budgets:**
  - `extractionChunkTokens`: default `4096`, batas minimum `500`.
  - `compaction.thresholdTokens`: default `150000`, batas minimum `32000`.
- **Appearance & Typography:**
  - `proseFontSize`: `12..24` px (default `16`).
  - `mdRendering.headingWeight`: `100..900` (default `900`).
  - `sessionNameSerif`: mengaktifkan/mematikan font serif untuk judul sesi.
- **Graph Render & Layout Physics:**
  - Di Web UI tersedia pengaturan `nodeSize`, `edgeWidth`, `arrowLength`, `labelZoom`, `labelSize`, `clusterLabelSize`, **Cluster Halos** (`regions.enabled`, `dilation`, `blur`, `bitmap`, `edgeAlpha`), serta `depthMode` (`off`, `vertical`, `radial`). *(Properti `clusterLabels` juga didukung melalui `PUT /api/settings` atau `render-settings.json`)*.
- **Editable System Prompts:**
  - Mengedit system prompt untuk 5 peran (`prober`, `teacher`, `extractor`, `auditor`, `side`) sesuai gaya belajar yang Anda inginkan, atau menekan **Reset All** untuk kembali ke prompt bawaan (serta **Save Prompt** untuk menyimpan perubahan peran aktif).
