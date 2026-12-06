# Dokumentasi LearnHarness v0.7.0

Selamat datang di pusat dokumentasi **LearnHarness v0.7.0 (Local Antigravity CLI + CodeGraph Rebuild)**. Seluruh dokumen di folder ini disusun berdasarkan implementasi aktual di `app/`, ditujukan agar mudah dipahami baik untuk penggunaan pribadi sehari-hari maupun untuk pengembangan lanjutan.

---

## Daftar Dokumen

| Dokumen | Isi Utama |
|---|---|
| [01 — Visi, Filosofi & Pedagogi](01-vision-and-pedagogy.md) | Maksud & tujuan proyek, cara kerja agent adaptif (`Probe -> Plan -> Teach -> Graph -> Practice/FSRS-6`), sejarah 0.4.0 -> 0.7.0, dan Roadmap profil pembelajar lintas sesi. |
| [02 — Panduan Pengguna](02-user-guide.md) | Panduan langkah demi langkah seluruh workspace dan fitur UI: Session, Knowledge Graph, Practice, Flashcards FSRS-6, CodeGraph, PDF/Obsidian, Drawing Pad, Settings, dan Editable Prompts. |
| [03 — Arsitektur & Engine](03-architecture.md) | Arsitektur backend Python & frontend React, 3 mode runtime (`PyWebView`, `--serve-only`, `--legacy-tk`/`--screenshot`), aliran turn `agy` + SSE, serta invariant keamanan. |
| [04 — API & Data Model](04-api-and-data-model.md) | Referensi lengkap endpoint HTTP `127.0.0.1`, event SSE, protokol blok `lh-tool`, dan struktur file penyimpanan lokal (`AppStorage`). |
| [05 — Pengembangan, Pengujian & Build](05-development-and-build.md) | Panduan setup dev (backend + Vite), menjalankan unit test & compile check, membuild standalone `LearnHarness.exe`, dan sinkronisasi GitHub. |
| [06 — Troubleshooting](06-troubleshooting.md) | Solusi cepat untuk error umum seputar `agy.EXE`, `codegraph`, `pypdf`, `pywebview`, lokasi data `.exe` vs dev, dan batas ukuran file. |

---

## Navigasi Cepat Berdasarkan Kebutuhan

- **Baru pertama kali memakai LearnHarness?**
  Mulai dari [Visi & Filosofi](01-vision-and-pedagogy.md), lalu lanjut ke [Panduan Pengguna](02-user-guide.md).
- **Ingin memahami cara kerja internal atau menambah fitur baru?**
  Baca [Arsitektur & Engine](03-architecture.md) dan [API & Data Model](04-api-and-data-model.md).
- **Ingin menjalankan dari source, mengetes perubahan, atau membuild `.exe`?**
  Ikuti [Pengembangan, Pengujian & Build](05-development-and-build.md).
- **Menemui kendala saat menjalankan aplikasi?**
  Cek langsung [Troubleshooting](06-troubleshooting.md).

---

## Spesifikasi Teknis Bawaan Repositori

Selain dokumen di `docs/`, repositori ini memiliki dua dokumen spesifikasi teknis otoritatif di bawah `app/` yang wajib menjadi rujukan sebelum mengubah konstanta domain atau token desain UI:

- [app/MECHANICS.md](../app/MECHANICS.md) & [app/mechanics.json](../app/mechanics.json) — Konstanta warna, ukuran tipografi, batas settings, skala render graph, parameter fisika force-directed layout, dan aturan phase/DAG/quiz/chain.
- [app/web/DESIGN.md](../app/web/DESIGN.md) — Sistem desain UI modern React + Tailwind CSS v4.

---

## Catatan Audit Teknis (`docs/audits/`)

- [app-effectiveness-efficiency-audit.md](audits/app-effectiveness-efficiency-audit.md) — Audit efektivitas & efisiensi codebase serta roadmap optimasi.
- [token-usage-audit.md](audits/token-usage-audit.md) — Audit pemakaian token dan pipeline AI.
- [ux-and-adaptive-tone-audit.md](audits/ux-and-adaptive-tone-audit.md) — Audit pengalaman pengguna (UX) dan desain adaptasi nada.
