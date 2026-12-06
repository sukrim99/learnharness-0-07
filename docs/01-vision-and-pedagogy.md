# 01 — Visi, Filosofi Belajar Adaptif, Evolusi & Roadmap

## 1. Maksud & Tujuan Pembuatan Proyek

LearnHarness v0.7.0 dibuat sebagai **workbench belajar pribadi** sekaligus sistem belajar yang rapi untuk dibagikan dan dipakai siapa saja, dengan memanfaatkan **langganan lokal Antigravity CLI (`agy`)** dan **CodeGraph (`codegraph`)** tanpa ketergantungan API key cloud terpisah.

Di balik pilihan teknis tersebut, ada maksud inti yang jauh lebih penting daripada sekadar membungkus LLM ke dalam aplikasi desktop:

> **Menciptakan agent pembelajaran yang terus beradaptasi menyesuaikan kemampuan belajar penggunanya—membentuk versi tutor terbaik untuk user tersebut dalam memahami suatu hal—sehingga beban belajar terasa ringan, terarah, dan membuat pembelajar selalu aktif serta bersemangat untuk terus belajar.**

### Masalah yang Diselesaikan

Ketika belajar topik baru atau membedah codebase kompleks dengan chat AI umum, beberapa masalah hampir selalu muncul:

1. **Penjelasan tidak terkalibrasi (terlalu dangkal atau terlalu melompat):** AI tidak mengukur dulu apa yang sudah Anda kuasai dan di mana letak miskonsepsinya, sehingga beban kognitif meningkat.
2. **Belajar terasa pasif:** Membaca dinding teks panjang membuat pembelajar cepat lelah, merasa "paham sementara", lalu lupa beberapa hari kemudian.
3. **Alur mudah terdistraksi:** Satu pertanyaan sampingan di tengah sesi sering menggeser konteks utama hingga arah belajar menjadi kabur.
4. **Pengetahuan tidak terstruktur:** Insight berharga terkubur di riwayat chat, terpisah dari catatan pribadi, latihan soal, maupun pengulangan berkala (*spaced repetition*).
5. **Biaya & privasi:** Mengandalkan API berbayar per token sering membuat pengguna ragu bereksperimen, sementara riwayat belajar lebih nyaman tersimpan 100% lokal.

---

## 2. Siklus Pedagogis Adaptif LearnHarness

Untuk menjawab masalah tersebut, LearnHarness menerapkan alur pedagogis bertahap yang memaksa kolaborasi aktif antara tutor AI dan pembelajar:

```mermaid
flowchart TD
    Start["Input Belajar: Topik / Repo CodeGraph / PDF & Catatan"] --> Probe["1. Fase PROBE (Prober Agent)"]
    Probe -->|"ask_user_question + quiz diagnostik + YOUR THINKING"| Bracket["Petakan Tujuan, Floor & Ceiling Pemahaman"]
    Bracket -->|"tool: probe_done"| Plan["2. Fase PLAN (Plan Tree DAG)"]
    Plan -->|"tool: plan_init (nodes & edges asiklik)"| Teach["3. Fase TEACH (Teacher Agent)"]
    Teach -->|"Principle I & II + quiz ber-nodeId"| Check{"Paham atau Perlu Tanya?"}
    Check -->|"Pertanyaan sampingan"| Side["Side Chat + Cite (Jalur Paralel Aman)"]
    Side --> Teach
    Check -->|"Lanjut ke node berikutnya"| Teach
    Teach -->|"Ekstraksi Otomatis / Manual"| Extract["4. Extractor + Auditor Agent"]
    Extract --> KG["Knowledge Graph (n_* Proposisi & arg_* Chains)"]
    KG --> Practice["5. Practice Strengthening (AI Grader)"]
    KG --> Flash["6. FSRS-6 Flashcards (Zero-LLM Review)"]
    Flash -->|"Jadwal Retensi Optimal (R = 0.9)"| Mastery["Pemahaman Terkonsolidasi & Berkelanjutan"]
```

### 2.1 Fase 1 — `Probe` (Mengukur Titik Awal Anda)

Sebelum mengajar satu kalimat pun, peran **Prober** melakukan dua pengukuran:
- **Klarifikasi tujuan konkret** menggunakan `ask_user_question` (dengan pilihan terarah agar Anda tidak bingung merumuskan prompt dari nol).
- **Kalibrasi batas pengetahuan (*floor* & *ceiling*)** menggunakan `quiz` diagnostik satu per satu (belum terikat `nodeId`).

Di setiap kuis, LearnHarness tidak hanya mencatat opsi yang Anda pilih, melainkan juga:
- **Confidence Slider (`0%..100%`)** — seberapa yakin Anda dengan jawaban tersebut.
- **Kotak `"YOUR THINKING"`** — alasan berpikir Anda dengan kata-kata sendiri.
- **Opsi `"I don't know"`** — jalur aman agar Anda tidak perlu menebak secara acak.

Prober menimbang teks `"YOUR THINKING"` sangat serius untuk mengetahui *mengapa* Anda berpikir demikian sebelum memanggil `probe_done` dengan daftar `strands` (`name`, `floor`, `ceiling`).

### 2.2 Fase 2 — `Plan` (Peta Belajar DAG)

Begitu `probe_done` selesai (`state == "output-available"` dan `output.ok != false`), sesi berpindah dari `probe` ke `plan`. Teacher kemudian menyusun **Plan Tree** berbentuk **DAG (*Directed Acyclic Graph*)** lewat blok `plan_init`:
- Setiap simpul (`{id, title}`) merepresentasikan satu unit konsep.
- Setiap sisi berarah (`{from, to}`) menyatakan prasyarat: `from` harus dipahami sebelum `to`.
- Sistem memvalidasi bahwa semua `id` tidak kosong dan unik, endpoint valid, tidak ada *self-loop*, tidak ada duplikasi edge, dan tidak ada siklus (*acyclic*).
- Status tiap simpul (`done`, `current`, `next`, `upcoming`) diturunkan secara otomatis dari kuis/penjelasan yang sudah ditandai `nodeId`.

### 2.3 Fase 3 — `Teach` (Mengajar Secara Terstruktur & Aktif)

Pada pemanggilan pertama `quiz` atau `explain` yang membawa `nodeId` valid, sesi resmi masuk ke fase `teach`. Peran **Teacher** mengikuti dua prinsip utama (lihat `DEFAULT_TEACHER_PROMPT` di `app/core/prompts.py`):
- **Principle I:** Tegakkan kebenaran inti yang tanpa syarat dan bebas pengecualian terlebih dahulu sebelum membangun langkah turunan.
- **Principle II:** Beri motivasi di setiap langkah (*"how could the learner have discovered this?"*)—agar konsep terasa masuk akal secara intuitif, bukan sekadar hafalan aturan.

Agar beban kognitif tetap terjaga:
- **Quiz terlipat rapi:** Di fase `teach`, kuis pemeriksaan pemahaman dimulai dalam keadaan terlipat di balik tombol *"Check your understanding"* sehingga tidak memutus fokus membaca.
- **Side Conversations + Cite (`side`):** Jika muncul istilah asing atau pertanyaan selingan, Anda dapat menyorot teks lalu bertanya di panel samping. Sistem memakai prompt `side` khusus yang menjawab singkat tanpa memancarkan `lh-tool` dan tanpa menggeser progres `planTree`.
- **CodeGraph Auto-Loop:** Bila repositori terpasang, Prober maupun Teacher dapat memancarkan `codegraph_explore` agar agent membaca simbol dan alur panggilan kode nyata secara verbatim sebelum menjawab.

### 2.4 Fase 4 — `Consolidate` (Knowledge Graph & Reasoning Chains)

Materi sesi atau catatan yang sudah dibahas diekstrak oleh **Extractor** dan ditautkan oleh **Auditor** ke dalam **Knowledge Graph** persisten:
- **Proposisi (`n_<12hex>`):** Klaim objektif yang berdiri sendiri tentang dunia/topik (bukan meta-kalimat seperti *"guru berkata..."*), lengkap dengan `name` (2–5 kata), `statement`, dan `aliases`.
- **Rantai Penalaran (`arg_<12hex>`):** Hubungan implikasi dari satu atau lebih premis menuju kesimpulan, dideduplikasi lewat kunci `sorted(premises).join("+") + ">" + conclusion` dan disederhanakan otomatis melalui `simplify_chains` (`app/core/graph.py`; disebut `simplifyChains` di `app/MECHANICS.md`).
- **Birth-Session Clusters & Inference Depth:** Node dikelompokkan secara visual berdasarkan sesi kelahirannya (`provenance[0].chatId`), dan kedalaman inferensinya dapat dihitung menggunakan kondensasi Tarjan SCC + *longest path*.

### 2.5 Fase 5 — `Retain` (Practice Strengthening & FSRS-6 Flashcards)

Pemahaman tidak berhenti saat sesi selesai:
- **Practice Sets:** Anda dapat memilih node-node dari Knowledge Graph untuk dibuatkan soal latihan terbuka, lalu jawaban Anda dinilai langsung oleh AI.
- **FSRS-6 Flashcards:** Kartu dapat dibuat otomatis dari node Knowledge Graph atau manual, lalu dijadwalkan memakai algoritma **FSRS-6** pure-Python (21 bobot standar `FSRS6_WEIGHTS`, target retensi `REQUESTED_RETENTION = 0.9`, kurva lupa *power-law*). Seluruh proses review (`Again`, `Hard`, `Good`, `Easy`) berjalan **100% offline dengan 0 panggilan LLM**.

---

## 3. Sejarah & Evolusi Proyek (`0.4.0` -> `0.7.0`)

LearnHarness v0.7.0 adalah **rebuild lokal yang terinspirasi oleh LearnHarness 0.4.0**. Konstanta desain visual, batas konfigurasi, skala render graph, fisika tata letak (*force-directed layout*), serta kontrak transisi fase, DAG, kuis, dan rantai proposisi diturunkan dari referensi 0.4.0 dan dikodifikasikan di [app/MECHANICS.md](../app/MECHANICS.md) serta [app/mechanics.json](../app/mechanics.json).

Pada **v0.7.0**, implementasinya dibangun ulang dari nol agar sepenuhnya mandiri, lokal, dan lebih kaya fitur:
- **Integrasi AI Lokal:** Berjalan langsung di atas `agy` CLI (`--output-format stream-json`) dan menampilkan kuota langganan lewat `agy usage`.
- **Integrasi Codebase Lokal:** Terhubung ke `codegraph` CLI dengan fallback pemindaian file read-only jika `.codegraph/` belum tersedia.
- **Desktop Workbench Modern:** Backend Python (`ThreadingHTTPServer` + SSE) yang dibungkus **PyWebView EdgeChromium** dan frontend **React 19 + TypeScript + Tailwind CSS v4** (dengan Tkinter dipertahankan sebagai mode fallback `--legacy-tk` dan mode screenshot otomatis `--screenshot`).
- **Ekosistem Belajar Lengkap:** Penambahan FSRS-6 Flashcards offline, Side Conversations + Cite, Drawing Pad, ekstraksi PDF (`pypdf`) & catatan teks, export Markdown Obsidian (`[[wikilinks]]`), serta kustomisasi prompt per peran agent.

---

## 4. Roadmap Pengembangan Ke Depan

Fokus pengembangan berikutnya diarahkan langsung pada visi inti proyek: menjadikan agent semakin **mengenal dan menyesuaikan diri dengan penggunanya dari waktu ke waktu**.

### Prioritas Utama: Profil Pembelajar Adaptif Lintas Sesi (*Cross-Session Adaptive Learner Profile*)

Saat ini, adaptasi agent terjadi di dalam satu sesi (lewat `Probe`, `YOUR THINKING`, confidence slider, dan `Plan Tree`). Pada iterasi berikutnya, sistem akan membangun memori adaptif lintas sesi secara lokal:

1. **Pelacakan Titik Lemah Berulang:** Menghubungkan hasil `QuizCard`, skor `Practice`, dan `lapses` pada FSRS-6 Flashcards ke node Knowledge Graph (`n_*`) untuk mendeteksi konsep yang paling sering terlupa atau mengalami miskonsepsi.
2. **Kalibrasi Kepercayaan Diri vs Akurasi:** Menganalisis pola antara nilai *confidence* (`0%..100%`) dan ketepatan jawaban sehingga Prober & Teacher tahu kapan Anda cenderung *overconfident* (perlu tantangan kontra-contoh) atau *underconfident* (perlu penguatan intuisi dasar).
3. **Preferensi Gaya Belajar & Kedalaman Penjelasan:** Menyimpan profil apakah pembelajar lebih cepat menangkap lewat analogi konseptual, contoh kode langsung dari CodeGraph, atau penurunan matematis/formal, lalu menyuntikkannya ke konteks Prober dan Teacher.
4. **Penyesuaian Kecepatan (*Pacing*):** Menyesuaikan panjang langkah pada `Plan Tree` dan jumlah soal per topik secara otomatis berdasarkan kecepatan pemahaman historis pengguna agar belajar tetap menantang tanpa terasa membebani.
