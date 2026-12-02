# Teacher Portal — panduan untuk Claude

React 19 (CRA) + Supabase + Firebase Auth. UI berbahasa Indonesia/Inggris campuran; tim Live Ops Colearn.

## UI: wajib ikuti design system lokal
Sebelum membuat atau mengubah UI, **baca `docs/design-system/README.md`** (token, komponen, aturan, checklist).
Jangan mempelajari repo `colearn_id_frontend` lagi kecuali polanya belum ada di `docs/design-system/reference/`;
kalau ada pola baru dari sana, catat di README itu.

Ringkas:
- Pakai `var(--cl-*)` dari `src/styles/tokens.css`; jangan menulis hex baru.
- Tab → `src/components/TabBar.js`; dropdown → `src/components/Select.js` (tidak ada `<select>` native);
  tombol/badge/input/tabel → kelas di `src/styles/ui.css` (`.cl-*`, dimuat paling akhir di `src/index.js`).
- Font: Overpass (isi), Poppins bold (heading/tombol/tab/header tabel).
- Elemen interaktif harus `<button>`/`<a>`; gambar punya `alt`.

## Perintah
- `npm start` — dev server. `npm run build` — build (pakai `BUILD_PATH=/tmp/tp-build` agar tidak menimpa `build/`).
- Login Firebase membatasi domain `@colearn.id`, jadi halaman terproteksi sulit dicek otomatis; cek visual manual.
