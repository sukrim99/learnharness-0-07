# LearnHarness v0.7.0 — Local Antigravity CLI + CodeGraph Rebuild

**Workbench belajar desktop adaptif** yang berjalan 100% lokal di perangkat Anda, ditenagai langganan **Antigravity CLI (`agy`)** dan **CodeGraph (`codegraph`)**—tanpa perlu membayar atau mengelola API key cloud terpisah.

LearnHarness dibangun dengan satu tujuan utama: menghadirkan **agent pembelajaran yang terus beradaptasi menyesuaikan kemampuan Anda**, memahami letak kekuatan dan celah pemahaman Anda secara presisi, mengurangi beban kognitif saat mempelajari topik baru maupun codebase nyata, dan menjaga Anda tetap aktif serta bersemangat untuk terus belajar.

---

## Mengapa LearnHarness?

Belajar lewat chat AI biasa sering terasa pasif dan melelahkan: Anda mendapat penjelasan panjang yang terlalu dasar atau justru terlalu melompat, topik mudah melebar tanpa arah, dan poin pentingnya tenggelam dalam riwayat chat.

LearnHarness mengubah pengalaman itu menjadi alur belajar terstruktur dan adaptif:

```mermaid
flowchart LR
    A["Topik / Repo CodeGraph / PDF & Catatan"] --> B["1. Prober: Ukur Tujuan & Batas Pemahaman"]
    B --> C["2. Plan Tree (DAG): Peta Belajar Bertahap"]
    C --> D["3. Teacher: Penjelasan Terarah & Quiz Interaktif"]
    D -->|"Pertanyaan sampingan"| S["Side Chat + Cite (Tidak Merusak Plan)"]
    D -->|"Ekstraksi Proposisi"| E["4. Knowledge Graph & Reasoning Chains"]
    E --> F["5. Practice AI Grader"]
    E --> G["6. FSRS-6 Flashcards (Review Offline)"]
    G -->|"Retensi Jangka Panjang"| A
```

1. **Adaptif terhadap kemampuan Anda:** Fase **Probe** memetakan lantai (*floor*) dan batas atas (*ceiling*) pengetahuan Anda lewat kuis diagnostik singkat serta alasan berpikir (*"YOUR THINKING"*), sehingga materi dimulai tepat di titik yang Anda butuhkan.
2. **Terarah tanpa membuat kewalahan:** Fase **Plan** menyusun peta belajar berbentuk DAG (*Directed Acyclic Graph*), lalu **Teacher** mengajarkan satu simpul demi satu simpul secara berprinsip (*core truths first* & *motivate every step*).
3. **Tetap fokus saat ingin bertanya hal sampingan:** Fitur **Side Conversation + Cite** memungkinkan Anda menyorot teks tertentu dan bertanya di panel samping tanpa mengacaukan alur utama pelajaran.
4. **Ilmu tidak menguap begitu saja:** Penjelasan dan catatan (termasuk PDF & Markdown) diekstrak menjadi **Knowledge Graph** berisi proposisi atomik (`n_*`) dan rantai penalaran (`arg_*`), lalu diperkuat dengan **Practice Drills** dan **FSRS-6 Flashcards** offline (nol panggilan LLM saat review).
5. **Belajar dari codebase nyata:** Integrasi lokal **CodeGraph** memberi agent kemampuan menelusuri simbol, call path, dan source code verbatim—dengan fallback pemindaian file read-only jika repositori belum diindeks.

---

## Fitur Utama

| Modul | Ringkasan Kemampuan |
|---|---|
| **Adaptive Classroom Session** | Siklus sekuensial `Probe -> Plan -> Teach`, diagram **Plan Tree DAG** interaktif, `QuizCard` dengan confidence slider (`0%..100%`), kotak alasan `"YOUR THINKING"`, opsi `"I don't know"`, serta **Side Chat + Cite** dan **Drawing Pad** (kanvas coretan). |
| **Knowledge Graph & Chains** | Visualisasi force-directed graph untuk proposisi (`n_<12hex>`) dan junction implikasi (`arg_<12hex>`), birth-session cluster halo (6 palet warna), mode kedalaman inferensi (`off`, `vertical`, `radial`), drag-and-save posisi, serta **Chains Table**. |
| **Practice Strengthening** | Generate latihan soal terbuka langsung dari cluster atau node Knowledge Graph yang dipilih, lengkap dengan penilaian otomatis oleh AI grader. |
| **FSRS-6 Flashcards** | Mesin spaced repetition FSRS-6 pure-Python (21 bobot standar, target retensi `0.9`), pembuatan kartu otomatis dari Knowledge Graph maupun manual, rating `Again`/`Hard`/`Good`/`Easy` tanpa memanggil LLM. |
| **CodeGraph Explorer** | Cek status `.codegraph/`, jalankan `Index / Sync` (`init`/`sync`), serta mode `explore` dan `query` langsung dari UI maupun otomatis dari agent (`codegraph_explore` via `lh-tool`), lengkap dengan fallback read-only scan. |
| **Notes/PDF Import & Obsidian Export** | Di UI tersedia `Import Notes` (`.md`, `.txt`, `.org`) dan `Export .md` (`_MOC_LearnHarness.md`); API lokal juga menyediakan ekstraksi `.pdf` (`pypdf`, hingga 120 halaman / 25 MiB) & teks (`.rst`, `.tex`, `.adoc`) serta bundle Obsidian lengkap per proposisi (`[[wikilinks]]`). |
| **Editable System Prompts** | Kustomisasi penuh prompt untuk peran `prober`, `teacher`, `extractor`, `auditor`, dan `side` lewat Settings, beserta tombol reset ke bawaan pabrik. |
| **100% Lokal & Standalone `.exe`** | Server HTTP + SSE lokal terikat ketat pada loopback `127.0.0.1`, penyimpanan atomik JSON/JSONL, antarmuka desktop **PyWebView EdgeChromium** + **React 19**, serta skrip build 1 file `dist/LearnHarness.exe`. |

---

## Quickstart

### Prasyarat

- **OS:** Windows 11 (disarankan untuk desktop WebView2 / `LearnHarness.exe`).
- **Antigravity CLI (`agy`):** Sudah terinstal dan login dengan langganan lokal Anda (tersedia di `PATH` atau `%LOCALAPPDATA%\agy\bin\agy.EXE`).
- **CodeGraph CLI (`codegraph`)** *(opsional)*: Untuk eksplorasi repositori berbasis indeks `.codegraph/` (`PATH` atau `%LOCALAPPDATA%\codegraph\current\bin\codegraph.cmd`). Jika belum tersedia, LearnHarness otomatis menggunakan mode `fallback-scan`.
- **Untuk menjalankan dari source / build ulang:** Python 3.12+ dan Node.js 20+ (untuk build `app/web`).

### Opsi 1: Menjalankan Standalone `LearnHarness.exe`

Jika `dist/LearnHarness.exe` sudah tersedia (atau setelah membuild sendiri):

1. Jalankan `dist\LearnHarness.exe` secara langsung.
2. Aplikasi otomatis membuka jendela desktop native (WebView2) dan menyimpan seluruh sesi, graph, flashcards, serta pengaturan secara permanen di `%APPDATA%\LearnHarness\data`.

Untuk membangun ulang file `.exe` dari source:

```powershell
# Via PowerShell (disarankan)
.\scripts\build_exe.ps1

# Atau via Python
python scripts/build_exe.py
```

### Opsi 2: Menjalankan dari Source

Pastikan build frontend `app/web/dist` sudah tersedia (jika belum, jalankan `npm install` dan `npm run build` di dalam `app/web`):

```powershell
# Cara tercepat (memakai virtualenv app\.venv)
.\app\run_learnharness.cmd

# Atau langsung via Python
python app/main.py
```

Mode peluncuran lain yang tersedia di `app/main.py`:

| Perintah | Fungsi |
|---|---|
| `python app/main.py` | Mode desktop utama (PyWebView EdgeChromium + frontend React). |
| `python app/main.py --serve-only` | Menjalankan hanya server HTTP/SSE lokal di `http://127.0.0.1:18421` (cocok saat dev bersama Vite). |
| `python app/main.py --serve-only --port 19000` | Menjalankan mode server API di port kustom. |
| `python app/main.py --legacy-tk` | Memaksa tampilan desktop fallback berbasis Tkinter. |
| `python app/main.py --screenshot app/shots/verify.png --view graph --frames 120` | Mengambil screenshot UI Tkinter secara *unfocused* (`WS_EX_NOACTIVATE`) untuk verifikasi visual otomatis. |

---

## Peta Dokumentasi

| Dokumen | Fokus Bahasan |
|---|---|
| [Indeks Dokumentasi (`docs/README.md`)](docs/README.md) | Navigasi dokumentasi berdasarkan peran (Pengguna, Developer, Maintainer). |
| [01 — Visi, Filosofi & Pedagogi](docs/01-vision-and-pedagogy.md) | Tujuan pembuatan proyek, siklus `Probe -> Plan -> Teach -> Graph -> FSRS-6`, sejarah 0.4.0 -> 0.7.0, dan Roadmap adaptif lintas sesi. |
| [02 — Panduan Pengguna Lengkap](docs/02-user-guide.md) | Cara pakai semua workspace: Session, Knowledge Graph, Practice, Flashcards, CodeGraph, PDF/Obsidian, Drawing Pad, Settings & Prompts. |
| [03 — Arsitektur & Engine](docs/03-architecture.md) | Diagram arsitektur, alur eksekusi turn `agy` + SSE, struktur direktori repo, dan invariant keamanan/konkurensi. |
| [04 — Referensi API & Data Model](docs/04-api-and-data-model.md) | Daftar lengkap endpoint HTTP + event SSE, protokol blok `lh-tool`, dan struktur file penyimpanan lokal. |
| [05 — Pengembangan, Pengujian & Build](docs/05-development-and-build.md) | Setup dev (backend + Vite), test suite, build `LearnHarness.exe`, & sinkronisasi GitHub. |
| [06 — Troubleshooting](docs/06-troubleshooting.md) | Solusi cepat kendala `agy.EXE`, `codegraph`, `pypdf`, `pywebview`, & lokasi data. |
| [Catatan Audit Internal (`docs/audits/`)](docs/audits/app-effectiveness-efficiency-audit.md) | Catatan audit efisiensi token, UX, dan arsitektur adaptif. |

Daftar lengkap seluruh dokumen di `docs/`:

- [docs/README.md](docs/README.md) — Indeks dokumentasi
- [docs/01-vision-and-pedagogy.md](docs/01-vision-and-pedagogy.md) — Visi, filosofi belajar adaptif, evolusi, & roadmap
- [docs/02-user-guide.md](docs/02-user-guide.md) — Panduan fitur & alur kerja pengguna
- [docs/03-architecture.md](docs/03-architecture.md) — Arsitektur sistem, engine `agy` & CodeGraph, serta batas workspace
- [docs/04-api-and-data-model.md](docs/04-api-and-data-model.md) — Referensi API lokal, SSE events, `lh-tool`, & skema penyimpanan
- [docs/05-development-and-build.md](docs/05-development-and-build.md) — Setup pengembangan, testing, build `.exe`, & sinkronisasi GitHub
- [docs/06-troubleshooting.md](docs/06-troubleshooting.md) — Diagnosa masalah umum dan solusinya

Referensi spesifikasi teknis internal yang sudah ada di repositori:

- [app/MECHANICS.md](app/MECHANICS.md) & [app/mechanics.json](app/mechanics.json) — Konstanta desain, batas settings, fisika layout graph, serta kontrak phase/DAG/quiz/chain.
- [app/web/DESIGN.md](app/web/DESIGN.md) — Sistem desain Web UI React + Tailwind CSS v4.

---

## Asal-Usul Proyek & Roadmap

**LearnHarness v0.7.0** merupakan rebuild lokal yang terinspirasi oleh **LearnHarness 0.4.0** (yang menjadi sumber konstanta mekanik dan aturan domain di `app/MECHANICS.md`). Dalam versi rebuild ini, seluruh arsitektur dibangun ulang dengan Python 3 + PyWebView EdgeChromium + React 19/Tailwind v4 agar terhubung langsung dengan langganan lokal `agy` CLI dan `codegraph`, serta diperluas dengan FSRS-6 Flashcards, Side Conversation + Cite, Drawing Pad, PDF/Obsidian, dan editable prompts.

**Arah Roadmap Utama — Profil Pembelajar Adaptif Lintas Sesi:**
Langkah pengembangan berikutnya berfokus pada membangun *cross-session learner profile* yang melacak kelemahan berulang per konsep, kalibrasi kepercayaan diri (*confidence vs accuracy*), gaya penjelasan yang paling efektif, dan kecepatan pemahaman pengguna—sehingga setiap sesi baru otomatis menyesuaikan cara probing dan strategi mengajar dengan versi terbaik bagi Anda. Selengkapnya dibahas di [01 — Visi, Filosofi & Pedagogi](docs/01-vision-and-pedagogy.md).
