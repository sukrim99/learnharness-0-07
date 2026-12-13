# 06 — Troubleshooting

Daftar masalah yang paling sering ditemui saat menjalankan atau membangun LearnHarness v0.7.0 beserta solusinya.

---

## 1. `Antigravity CLI (agy.EXE) was not found` atau Daftar Model Fallback Muncul

- **Gejala:** Banner status menunjukkan AGY belum siap, atau `/api/health` mengembalikan `"agyBinary": null`, sehingga daftar model hanya menampilkan `FALLBACK_AGY_MODELS`.
- **Penyebab:** Biner `agy` tidak ada di `PATH` maupun di lokasi standar `%LOCALAPPDATA%\agy\bin\agy.EXE`.
- **Solusi:**
  1. Pastikan Antigravity CLI sudah terinstal dan Anda sudah login dari terminal (`agy models` dan `agy usage` berjalan normal).
  2. Tambahkan direktori biner `agy` ke `PATH` Windows atau letakkan di `%LOCALAPPDATA%\agy\bin\agy.EXE`, lalu klik tombol **Refresh** di Settings atau restart aplikasi.

---

## 2. CodeGraph Selalu Berjalan dalam Mode `fallback-scan`

- **Gejala:** Modal CodeGraph menampilkan `mode: "fallback-scan"` alih-alih `"codegraph"`.
- **Penyebab:** Ada dua kemungkinan:
  1. Biner `codegraph` tidak ditemukan di `PATH` atau `%LOCALAPPDATA%\codegraph\current\bin\codegraph.cmd`.
  2. Folder repositori target belum memiliki direktori indeks `.codegraph/`.
- **Solusi:**
  1. Jika repositori hanya belum diindeks, tekan tombol **Index / Sync** di modal CodeGraph (memanggil `/api/codegraph/sync` -> menjalankan `codegraph init` bila `.codegraph/` belum ada, atau `codegraph sync` bila sudah ada).
  2. Jika `codegraph` CLI memang belum terpasang, mode `fallback-scan` tetap aman dipakai—ia memindai file teks sumber secara read-only dengan melewati `.git`, `node_modules`, `dist`, `.venv`, dan `__pycache__`.

---

## 3. Aplikasi Terbuka dalam Tampilan Tkinter Lama (`--legacy-tk`), Bukan Web UI Modern

- **Gejala:** Saat menjalankan `python app/main.py`, yang terbuka adalah jendela Tkinter alih-alih jendela PyWebView modern.
- **Penyebab:** Salah satu syarat di `app/main.py` tidak terpenuhi: `app/web/dist/index.html` belum dibuild, atau library `pywebview` belum terpasang di environment Python yang sedang aktif.
- **Solusi:**
  1. Jalankan build frontend di `app/web`: `npm install` lalu `npm run build`.
  2. Pastikan Anda menjalankan dari virtualenv yang memiliki `pywebview` (misalnya `.\app\run_learnharness.cmd`).

---

## 4. Ekstraksi PDF Gagal (`PDF extraction requires pypdf`)

- **Gejala:** Mengimpor file `.pdf` gagal dengan pesan bahwa `pypdf` belum terinstal.
- **Penyebab:** Lingkungan Python aktif belum memiliki paket `pypdf` (yang memang opsional untuk core engine & unit test ringan, namun wajib untuk membaca `.pdf`).
- **Solusi:** Pasang `pypdf` ke virtualenv aplikasi (`.\app\.venv\Scripts\pip.exe install pypdf`) atau jalankan ulang `.\scripts\build_exe.ps1` jika memakai `.exe`.
- **Catatan tambahan:** Hanya PDF dengan **selectable text** yang diekstrak (maksimum **120 halaman** pertama dan ukuran file `<= 25 MiB`). PDF hasil scan gambar murni tanpa lapisan teks akan menghasilkan teks kosong.

---

## 5. Data Sesi atau Graph Terlihat "Hilang" Saat Berpindah Mode

- **Gejala:** Sesi yang dibuat saat menjalankan dari source (`python app/main.py`) tidak muncul di `dist/LearnHarness.exe` (atau sebaliknya).
- **Penyebab:** Lokasi penyimpanan default berbeda antara mode source dan mode frozen `.exe`:
  - **Mode source:** `<repo>\app\data`
  - **Mode `.exe` (`sys.frozen`):** `%APPDATA%\LearnHarness\data`
- **Solusi:** Set environment variable `LH_DATA_DIR` ke satu folder data yang sama jika Anda ingin berbagi data antara versi dev dan `.exe`, atau salin isi folder `data/` antar kedua lokasi tersebut.

---

## 6. File atau Request Ditolak (`413` / `400` / File Dilewati)

- **Batas Ukuran HTTP Body:** Request JSON ke API dibatasi maksimal `20 MiB`.
- **Batas File Notes/PDF:** File lebih dari `25 MiB` akan ditolak (`ValueError`) atau dilewati saat batch scan folder (`collect_extractable_files`, batas maksimal 60 file per scan).
- **Ekstensi yang Didukung:** `.pdf`, `.md`, `.markdown`, `.txt`, `.org`, `.rst`, `.tex`, `.adoc`.

---

## 7. Tombol Pilih Folder / Pilih File Tidak Muncul Saat Mode `--serve-only`

- **Gejala:** Mengakses aplikasi melalui browser biasa pada mode `--serve-only` membuat `/api/pick-folder` atau `/api/pick-file` mengembalikan `{"unsupported": true}`.
- **Penyebab:** Dialog picker native diimplementasikan melalui handle jendela `pywebview` (`self._webview_window`), yang hanya aktif pada mode desktop.
- **Solusi:** Jalankan dalam mode desktop (`.\app\run_learnharness.cmd` / `LearnHarness.exe`), atau masukkan path folder/file secara manual di input UI yang disediakan sebagai fallback.
