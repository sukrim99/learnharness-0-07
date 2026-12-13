# Audit Pengalaman Pemakaian (UX) & Arsitektur Adaptasi Nada Berkelanjutan — LearnHarness (`app/`)

- **Tanggal:** 2026-12-06
- **Status:** Terimplementasi & Terverifikasi (`UX1`–`UX6`, `AT1`–`AT6` di Wave 1–3; `test_wave2_adaptive_and_worker.py` & `test_wave4_ssot_and_personas.py` lulus)
- **Relasi:** [token-usage-audit.md](token-usage-audit.md)
- **Ruang Lingkup:** `app/engine/`, `app/core/`, `app/server/`, `app/store/`, `app/ui/`, `app/web/`, dan data sesi di `app/data/chats/`

---

## Bagian 1 — Audit Pengalaman Pemakaian (`UX1`–`UX6`)

Analisis langsung terhadap alur sesi di `app/engine/orchestrator.py`, komponen Web UI (`app/web/src/components/`), dan jejak sesi nyata di `app/data/chats/` menunjukkan 6 friksi utama yang memutus pengalaman belajar:

### [x] `UX1` — Dead-End Setelah `probe_done` (Sesi Terhenti Sebelum Mengajar)
- **Lokasi:** [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L528-L549), [chat_40e7bc65a0.json](file:///d:/CODE-REPO/learn-harnes-0-07/app/data/chats/chat_40e7bc65a0.json#L370-L408)
- **Akar Masalah:**
  - Ketika Prober memanggil `probe_done`, `orchestrator.py` hanya menyimpan part `tool-probe_done` ke riwayat pesan, lalu `if not need_codegraph_hop: break` keluar dari loop turn.
  - Tidak ada handoff otomatis ke fase `plan` / `teach` untuk memanggil Teacher agar segera menyusun `plan_init` dan mulai menjelaskan fondasi pertama.
- **Bukti Empiris:** Pada `chat_40e7bc65a0.json`, Prober menutup turn ke-7 dengan kalimat *"Saya selesaikan tahap pemetaan awal sekarang dan siapkan jalur belajarmu."* + `probe_done`, namun `planTree.nodes` tetap kosong (`[]`) dan sesi berhenti menunggu user mengetik manual agar Teacher jalan.
- **Dampak:** Alur belajar terasa macet tepat di momen transisi paling penting; user bingung harus membalas apa setelah fase probe selesai.
- **Arah Perbaikan:** Saat `probe_done` terdeteksi dalam loop turn, langsung lanjutkan 1 hop otomatis (auto-handoff) ke Teacher untuk mengeksekusi `plan_init` dan membuka materi langkah pertama (atau tampilkan preview roadmap ringkas siap jalan).

### [x] `UX2` — Bocoran Raw ` ```lh-tool ` JSON & Spoiler `correctAnswer` Saat Live Streaming
- **Lokasi:** [App.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/App.tsx#L31-L37), [SessionWorkspace.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/SessionWorkspace.tsx#L539)
- **Akar Masalah:**
  - Fungsi `stripTrailingToolFence()` hanya memotong blok ` ```lh-tool ` yang **belum tertutup** (`!after.includes("```")`).
  - Begitu penutup ` ``` ` tiba di stream sementara turn masih berjalan (atau saat prose/tool lain menyusul, atau pada hop CodeGraph), seluruh payload JSON mentah—termasuk `"correctAnswer"` dan `"explanation"` kuis—tampil telanjang di preview `ProseMarkdown`.
- **Dampak:** Jawaban kuis bocor sebelum kartu `QuizCard` muncul, dan tampilan UI terlihat teknis/berantakan selama streaming.
- **Arah Perbaikan:** Saring seluruh blok ` ```lh-tool ... ``` ` (baik yang sudah tertutup maupun yang masih terbuka di akhir stream) dari teks preview streaming, lalu tampilkan indikator ringan seperti *"Menyiapkan kuis / menyusun rencana belajar…"* saat blok tool sedang diterima.

### [x] `UX3` — Probing Terlalu Panjang & Tidak Adaptif Terhadap `dont_know` Beruntun
- **Lokasi:** [chat_40e7bc65a0.json](file:///d:/CODE-REPO/learn-harnes-0-07/app/data/chats/chat_40e7bc65a0.json#L47-L368), [prompts.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/prompts.py#L9-L32)
- **Akar Masalah:**
  - `DEFAULT_PROBER_PROMPT` tidak membatasi jumlah pertanyaan klarifikasi (`ask_user_question`) maupun diagnostik (`quiz`), dan tidak memberi aturan eskalasi mundur ketika user menjawab `"I don't know yet"`.
  - Di `chat_40e7bc65a0.json`, user harus melewati **6 kartu berturut-turut** (3× `ask_user_question` + 3× `quiz`) selama ~34 menit (15:57–16:31). Meski user sudah memilih `dont_know` sejak kuis ke-1 dan ke-2, Prober tetap menanyakan kuis ke-3 sebelum akhirnya selesai.
- **Dampak:** Learner cepat lelah, merasa diuji berlebihan sebelum mendapat nilai belajar apa pun, dan boros token output/thinking (`T3`).
- **Arah Perbaikan:** Batasi fase `probe` maksimal 2–3 pertanyaan total; jika `dont_know` terjadi 2 kali berturut-turut (atau sejak awal user menyatakan pemula), segera hentikan probing dan turunkan level awal ke fondasi paling konkret via `probe_done`.

### [x] `UX4` — Friksi Interaksi pada `QuizCard` (Kalibrasi Confidence Bias & Re-bind Shortcut)
- **Lokasi:** [QuizCard.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/QuizCard.tsx#L43), [QuizCard.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/QuizCard.tsx#L60-L82), [QuizCard.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/QuizCard.tsx#L250-L293)
- **Akar Masalah:**
  - State awal `confidence` adalah `65` dan slider `CONFIDENCE` tetap aktif serta nilainya ikut dikirim saat user memilih `"I don't know yet"` (`dontKnow = true`). Dalam `chat_40e7bc65a0.json`, setiap `dont_know` tercatat memiliki `confidence: 67` atau `50`.
  - `useEffect` untuk keyboard shortcut `[1]`–`[9]` tidak memiliki dependency array, sehingga listener `window.addEventListener("keydown", ...)` dilepas-pasang di setiap render komponen.
  - Kolom `YOUR THINKING` selalu kosong di seluruh sesi nyata (`thinking: ""`), karena label dan placeholder terasa seperti kewajiban formal alih-alih pancingan cepat sesuai konteks pertanyaan.
- **Dampak:** Data confidence menjadi noise (merusak sinyal kalibrasi kemampuan user), performa render tidak efisien, dan sinyal penalaran user (`thinking`) jarang terisi.
- **Arah Perbaikan:** Nonaktifkan/sembunyikan slider confidence saat `dontKnow` aktif (kirim `0` atau `null` yang jelas menandakan tidak tahu), tambahkan dependency array yang tepat pada `useEffect` shortcut, dan perhalus UX `YOUR THINKING` dengan prompt/chip opsional yang ringan.

### [x] `UX5` — Bahasa & Register Tidak Konsisten (Prompt Inggris vs User Indonesia)
- **Lokasi:** [SessionWorkspace.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/SessionWorkspace.tsx#L232-L239), [prompts.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/prompts.py#L9-L77), [chat_91cad56e80.json](file:///d:/CODE-REPO/learn-harnes-0-07/app/data/chats/chat_91cad56e80.json#L33-L75)
- **Akar Masalah:** Seluruh system prompt default (`prober`, `teacher`, `side`) berbahasa Inggris dan tidak memiliki instruksi pencocokan bahasa, register, maupun gaya komunikasi user. Teks UI (placeholder, label kartu, header phase) juga statis berbahasa Inggris.
- **Dampak:** Pengajar AI sering kaku, terlalu formal/akademis atau malah mencampur gaya tanpa konsistensi, serta tidak menyesuaikan kerumitan istilah dengan tingkat kemampuan user.
- **Arah Perbaikan:** Tambahkan deteksi bahasa & register otomatis serta injeksi panduan nada bahasa dinamis pada semua role interaktif (`AT1`–`AT4`), sambil merapikan label/placeholder agar selaras.

### [x] `UX6` — Umpan Balik Latensi Tidak Transparan Saat Thinking / CodeGraph Hop
- **Lokasi:** [SessionWorkspace.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/SessionWorkspace.tsx#L525-L529), [api.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/server/api.py#L1101-L1125)
- **Akar Masalah:** Saat model sedang reasoning (`thinkingLevel: high`) atau menjalankan loop `codegraph_explore` di background sebelum teks pertama keluar, UI hanya menampilkan status statis `"Thinking and streaming…"` tanpa tahu sedang di fase apa atau apakah CodeGraph sedang berjalan.
- **Dampak:** User merasa aplikasi hang/lambat (terutama pada model high effort atau multi-hop) tanpa kejelasan progres.
- **Arah Perbaikan:** Emit event SSE status tahap aktif (`probing`, `codegraph_exploring`, `planning`, `teaching`, `compacting`) dari `orchestrator.py` dan tampilkan di indikator status streaming UI.

---

## Bagian 2 — Arsitektur Identifikasi & Adaptasi Nada Bahasa Berkelanjutan (`AT1`–`AT6`)

Tujuan utama: Agent mampu mengidentifikasi nada bahasa yang paling sesuai dengan **kemampuan** dan **sifat belajar** user, serta **tidak pernah berhenti menganalisa dan beradaptasi** sepanjang sesi maupun lintas-sesi agar selalu nyaman dipakai user.

### [x] `AT1` — Skema `LearnerProfile` Dual-Layer (Global + Per-Sesi)
- **Lokasi Target:** `app/core/learner_profile.py` (baru), [fs_store.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/store/fs_store.py)
- **Desain Data:**
  - **Layer Global (`app/data/learner-profile.json`):** Menyimpan preferensi dan kecenderungan gaya belajar lintas-sesi yang terakumulasi perlahan melalui `AppStorage` (thread-safe `RLock` + atomic write).
  - **Layer Sesi (`chat["learnerState"]`):** Menyimpan kondisi dinamis sesi aktif (karena kemampuan & mood user bisa berbeda antara topik *Kalkulus* vs *System Design*).
  - **6 Dimensi Profil Adaptif:**
    1. `language` & `formality`: bahasa utama (`id` / `en` / `mixed`), sapaan & tingkat keformalan (`santai-akrab` / `netral-jelas` / `formal-akademis`).
    2. `masteryLevel` & `jargonDensity`: tingkat penguasaan saat ini pada topik (`pemula-nol` / `menengah` / `mahir`) dan toleransi istilah teknis (`analogi-sehari-hari` / `istilah-bertahap` / `langsung-teknis`).
    3. `learningStyle`: preferensi pendekatan (`intuisi-analogi` / `contoh-konkret-dulu` / `langkah-demi-langkah` / `teori-matematis-rigorous`).
    4. `pacing` & `verbosity`: panjang & kepadatan jawaban (`ringkas-poin` / `seimbang` / `mendalam`).
    5. `feedbackStyle`: cara memberi koreksi/dorongan (`hangat-suportif` / `netral-langsung` / `socratic-menantang`).
    6. `currentMomentum` & `confidenceScore`: kondisi momen saat ini (`bingung` / `ragu` / `mengalir` / `terlalu-mudah`) + skor keyakinan profil (tidak pernah dikunci `1.0` permanen, selalu menyisakan ruang adaptasi).

### [x] `AT2` — Ekstraktor Sinyal Perilaku Deterministik di Python (0 Extra Token LLM)
- **Lokasi Target:** `app/core/learner_profile.py` (baru), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py), [api.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/server/api.py#L472-L509)
- **Mekanisme:** Sebelum memanggil model pada tiap turn, Python menganalisa sinyal objektif dari input user tanpa panggilan LLM tambahan:
  - **Sinyal Linguistik & Register:** deteksi bahasa (`id`/`en`/campur), sapaan/partikel santai (*"aku/kamu"*, *"gue/lo"*, *"dong/nih/ya"*, *"mas/kak"* vs *"saya/Anda"* vs kalimat singkat padat), serta panjang/kompleksitas pesan user.
  - **Sinyal Eksplisit (Override Instan):** frasa seperti *"jelaskan lebih sederhana"*, *"langsung ke intinya"*, *"pakai analogi dong"*, *"terlalu cepat"*, *"lebih teknis aja"*, *"gaya santai aja"* langsung memperbarui bobot dimensi terkait dengan prioritas tinggi.
  - **Sinyal Kuis & Kalibrasi (`QuizVerdict`):**
    - `dont_know` beruntun → turunkan `jargonDensity` & `masteryLevel`, naikkan `encouragement` + `contoh-konkret-dulu`.
    - `incorrect` dengan `confidence >= 75%` → tanda *high-confidence misconception* → arahkan Teacher memakai nada `socratic` + contoh tandingan (*counter-example*) yang tidak menggurui.
    - `correct` beruntun + `confidence >= 80%` → percepat `pacing`, kurangi pengulangan dasar, naikkan tantangan.
  - **Sinyal Interaksi Sesi:** frekuensi pertanyaan di **Side Conversation** (indikator butuh jembatan pemahaman tambahan), pemakaian tombol **Stop/Abort** (indikator respon kepanjangan/terlalu lambat), serta pola balasan super-singkat (`"lanjut"`, `"ok"`, `"skip"`).

### [x] `AT3` — Continuous Micro-Calibration Loop (*"Never Stop Adapting"*)
- **Lokasi Target:** [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py), [prompts.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/prompts.py)
- **Mekanisme Berkelanjutan (Tanpa Berhenti Setelah Merasa Cocok):**
  1. **Cold Start Cepat (Turn 1–2):** Mulai dari profil global + deteksi langsung kalimat pertama user; hindari interogasi preferensi belajar yang kaku.
  2. **Injeksi `[LEARNER ADAPTATION BRIEF]` Ringkas (~60–90 token):** Disisipkan ke prompt aktif secara terstruktur, berisi bahasa, register, level jargon, gaya penjelasan, panjang ideal, dan sinyal momentum terakhir. Pada mode delta (`conv_id` aktif), brief hanya disisipkan ulang bila terjadi **pergeseran profil/momentum** (*delta-only injection*).
  3. **Sinyal Kualitatif Zero-Extra-Call (`learner_signal`):** Opsional pada blok ` ```lh-tool ` yang menumpang di turn normal Teacher/Prober (0 extra LLM call), agent dapat melaporkan pengamatan halus (mis. user tampak nyaman dengan analogi visual tapi ragu di notasi sigma, atau user mulai lebih percaya diri) sehingga profil terus ter-update meski tidak ada kuis.
  4. **Pembaruan Berbobot Waktu (EMA / Decay):** Preferensi global & sesi diperbarui dengan *exponential moving average* sehingga **profil tidak pernah membeku**—jika selera, kemampuan, atau mood user berubah di tengah sesi atau minggu berikutnya, nada bahasa ikut bergeser secara halus dan natural.
  5. **Micro Check-In Berkala (Ringan & Non-Intrusif):** Setiap ~5–6 turn pengajaran (atau saat terdeteksi pergeseran momentum tajam), Teacher menyelipkan 1 baris ringan atau membiarkan tombol mikro UI menangkap apakah ritme & bahasa sudah pas.

### [x] `AT4` — Penyelarasan Nada Lintas Role Agent
- **Lokasi Target:** [prompts.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/core/prompts.py), [orchestrator.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/engine/orchestrator.py#L777-L970)
- **Masalah yang Diselesaikan:** Agar nada bahasa tidak "berubah kepribadian" ketika user berpindah dari Prober → Teacher → Side Conversation → Practice.
- **Rancangan:**
  - Terapkan `[LEARNER ADAPTATION BRIEF]` secara konsisten pada: `Prober`, `Teacher`, `Side Conversation`, `Practice Generator`, dan `Practice Grader`.
  - **Pengecualian:** `Extractor` dan `Auditor` tetap murni objektif-netral (JSON proposisi dunia nyata) agar tidak tercampur gaya percakapan dan hemat token.

### [x] `AT5` — Transparansi & Kendali Ringan di UI (Web + API)
- **Lokasi Target:** [SessionWorkspace.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/SessionWorkspace.tsx), [SettingsModal.tsx](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/components/SettingsModal.tsx), [api.py](file:///d:/CODE-REPO/learn-harnes-0-07/app/server/api.py), [types/api.ts](file:///d:/CODE-REPO/learn-harnes-0-07/app/web/src/types/api.ts)
- **Fitur UI yang Direkomendasikan:**
  1. **Badge Status Nada Aktif di Header/Composer Sesi:** Contoh ringkas `Gaya: Santai · Pemula · Analogi` yang bila diklik membuka popover koreksi 1-klik (`Lebih santai` / `Lebih formal` / `Lebih ringkas` / `Lebih pelan` / `Lebih teknis`) — langsung menjadi sinyal override ke `LearnerProfile`.
  2. **Tombol Mikro Ritme di Bawah Pesan Teacher:** Pilihan ringan sekali klik (`Pas` / `Terlalu rumit` / `Kepanjangan` / `Bisa lebih cepat`) untuk memberi umpan balik instan tanpa mengetik.
  3. **Panel "Learner Profile & Adaptive Tone" di Settings:** Menampilkan profil terbaca saat ini, toggle `Auto-Adapt Tone` (on by default), pilihan preferensi awal manual, dan tombol `Reset Profile`.

### [x] `AT6` — Guardrail Hemat Token (Sinergi dengan `T1`–`T10`)
- **Prinsip Wajib:** Fitur adaptasi nada **tidak boleh** memicu pembengkakan token baru:
  - **0 Extra LLM Calls:** Deteksi sinyal dan update EMA dijalankan deterministik di Python (`app/core/learner_profile.py`); sinyal kualitatif menumpang di turn aktif (`lh-tool`) yang sudah ada.
  - **Strict Brief Budget:** `[LEARNER ADAPTATION BRIEF]` dibatasi ketat maksimal ~60–120 token dan **hanya dikirim ulang saat terjadi perubahan dimensi** (*delta-only*) ketika `conv_id` aktif.
  - **Net Token Reduction:** Pembatasan turn Prober (`UX3`), penyesuaian `verbosity`, dan pengurangan friksi kebingungan justru menurunkan total `inputTokens` dan `outputTokens` per sesi.

---

## Bagian 3 — Peta Integrasi dengan Perbaikan Token (`T1`–`T10`)

Urutan implementasi terpadu agar pengerjaan efisien dan minim konflik antarfile:

1. **Fondasi Data & Config (Bersama `T8`–`T10` + `AT1`):**
   - `app/core/settings.py`, `app/store/fs_store.py`, `app/core/prompts.py`, `app/core/learner_profile.py`.
2. **Engine & Pipeline Sesi (Bersama `T1`, `T3`, `T4`, `T5`, `T6`, `T7` + `UX1`, `UX3`, `AT2`, `AT3`, `AT4`, `AT6`):**
   - `app/engine/orchestrator.py`, `app/engine/agy_client.py`, `app/server/api.py`.
3. **Frontend Web & Desktop UX (Bersama `T7` + `UX2`, `UX4`, `UX5`, `UX6`, `AT5`):**
   - `app/web/src/App.tsx`, `app/web/src/components/SessionWorkspace.tsx`, `app/web/src/components/QuizCard.tsx`, `app/web/src/components/SettingsModal.tsx`, `app/web/src/types/api.ts`, serta sinkronisasi seperlunya di `app/ui/session_view.py`.
4. **Persistent Worker (`T2`):**
   - `app/engine/agy_client.py` (`--input-format stream-json --output-format stream-json`) setelah kontrak prompt, delta, dan usage accounting stabil.

---

## Bagian 4 — Daftar Investigasi Lanjutan (UX & Pedagogi)

Topik yang masih perlu diperdalam pada sesi analisa berikutnya sebelum masuk fase coding:
1. **Audit Sisa Komponen Web & Desktop:** Memeriksa `app/ui/session_view.py` (Tkinter parity), `app/web/src/components/PracticeWorkspace.tsx`, `app/web/src/components/CodeGraphModal.tsx`, dan `app/core/pdf_obsidian.py` untuk memastikan tidak ada dead-end UX, bocoran token, atau inkonsistensi bahasa lainnya.
2. **Kalibrasi Daftar Sinyal & Bobot EMA (`AT2`–`AT3`):** Menentukan ambang batas pasti kapan profil bergeser (mis. jumlah `dont_know` atau koreksi cepat agar tidak terlalu sensitif namun tetap responsif).
3. **Format Pasti `[LEARNER ADAPTATION BRIEF]` & `learner_signal`:** Merancang template teks seminimal mungkin (<= 90 token) yang efektif diikuti oleh model ringan (`cheap`) maupun kuat (`strong`).
4. **Uji Live `agy` CLI (`T1`–`T2`):** Menjalankan uji nyata di luar sandbox untuk memastikan perilaku `--input-format stream-json`, `--conversation`, dan opsi pengurangan context bawaan CLI.
