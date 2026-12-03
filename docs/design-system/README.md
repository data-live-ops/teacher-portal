# Teacher Portal Design System (local reference)

Teacher Portal mengikuti design system Colearn dari repo `colearn_id_frontend`
(`src/design-system`, snapshot commit `070f2566`, 2 Des 2026). Dokumen ini adalah **sumber rujukan lokal**:
sebelum membangun UI baru, baca ini — tidak perlu membuka repo lain.

Portal adalah CRA + CSS biasa (bukan Next + styled-components), jadi design system diterjemahkan menjadi
**CSS variable** dan **kelas `.cl-*`**, bukan komponen styled-components.

## Peta file

| File | Peran |
|---|---|
| `src/styles/tokens.css` | Semua token `--cl-*` (warna, radius, spacing, shadow, stroke, font). Di-generate dari `foundation/colors.ts`. **Jangan edit warna primitif manual.** |
| `src/styles/ui.css` | Lapisan UI bersama, di-import **paling akhir** di `src/index.js` sehingga menang atas CSS halaman. Berisi tombol, badge, infobox, input, TabBar, Select, tabel, navbar. |
| `src/components/TabBar.js` | Port `design-system/components/tab-bar`. |
| `src/components/Select.js` | Dropdown kustom (opsi native tidak bisa di-style). |
| `src/components/Checkbox.js` | Port `design-system/components/checkbox`; gaya `.cl-checkbox*` di `ui.css`. |
| `docs/design-system/reference/` | Salinan sumber asli dari repo Colearn (token, tab-bar, button, badge, tabel jadwal). Hanya untuk dibaca, tidak di-import. |

Urutan import (`src/index.js`): `index.css` → `tokens.css` → `App` (CSS halaman) → `ui.css`.

## Aturan utama

1. **Jangan tulis hex baru.** Pakai `var(--cl-...)`. Pengecualian: nilai yang harus berupa hex asli
   (atribut SVG, `react-sparklines`, Google Sheets exporter, `utils/heatmapColor.js`) — pakai hex dari palet DS.
2. **Pakai token semantik dulu**, primitif hanya jika tidak ada padanannya (lihat tabel di bawah).
3. **Font:** Overpass untuk isi/body, Poppins **bold** untuk heading, tombol, tab, header tabel. Monospace hanya untuk ID/kode.
4. **Radius** dari skala (`--cl-radius-xs` 6px … `5xl` 40px). Pil: `--cl-radius-pill`. Tombol/tabel: `xs`; input/dropdown: `sm`; kartu: `lg`.
5. **Shadow** hanya `--cl-shadow-xs…xl`. Fokus pakai ring biru (`0 0 0 3px rgba(30,90,246,.16)`) + `border-color: var(--cl-border-focus)`.
6. **Status** selalu lima: `neutral | information | warning | success | error` (+ `disabled` untuk badge). Jangan membuat warna status baru.
7. **Merah/error pakai keluarga `red`**, bukan `yellow-800+` (rampa kuning 800–1000 itu oranye-merah — jebakan pemetaan warna otomatis).
8. **Interaktif = elemen yang benar.** `<button>`, bukan `<div onClick>`. Gambar punya `alt`. Ikon dekoratif `aria-hidden`.
9. **Tidak ada `<select>` native** dan tidak ada `<button class="tab-button">`. Pakai `Select` dan `TabBar`.
10. Nama kelas generik (`.header`, `.tab-button`, `.primary-button`, `.filter-select`) pernah bertabrakan antar file CSS
    (CSS CRA bersifat global). Untuk komponen baru pakai prefix (`.cl-*` untuk bersama, atau prefix halaman seperti `.tm-*`).

## Token

### Warna semantik (pakai ini)

| Kebutuhan | Variabel |
|---|---|
| Latar halaman / kartu | `--cl-bg-default` (putih) |
| Latar tipis / disabled / zebra | `--cl-bg-disabled` (`gray-50`) |
| Aksi utama (tombol, tab aktif, header tabel, navbar) | `--cl-bg-primary` / `--cl-bg-brand-bold` (`blue-500`) |
| Hover aksi utama | `--cl-bg-brand-bold-2` (`blue-400`) |
| Latar brand lembut | `--cl-bg-brand-soft` (`blue-100`), `--cl-bg-brand-soft-2` (`blue-50`, hover baris) |
| Status lembut | `--cl-bg-{information,warning,success,error}-soft` dan `-soft-2` |
| Status tegas | `--cl-bg-{warning,success,error}-bold`, `--cl-bg-error-bold-2` |
| Teks utama / sekunder / nonaktif | `--cl-text-primary` / `--cl-text-secondary` / `--cl-text-disabled` |
| Teks brand, hover brand | `--cl-text-brand`, `--cl-text-brand-hover` |
| Teks di atas biru | `--cl-text-invert` |
| Teks error / sukses / peringatan | `--cl-text-destructive`, `--cl-text-positive`, `--cl-text-warning` |
| Border default / hover / fokus | `--cl-border-default` (`gray-200`) / `--cl-border-hover` (`blue-300`) / `--cl-border-focus` (`blue-500`) |
| Overlay modal | `--cl-overlay` |

Primitif tersedia sebagai `--cl-{blue,yellow,gray,green,red,tango,violet,inchworm,aqua}-{50…1000}`,
`--cl-black-{0…100}` dan `--cl-white-{0…100}` (alpha, mis. `--cl-black-40`).

### Lainnya
- Spacing: `--cl-space-2xs`(2px) `xs`(4) `sm`(6) `md`(8) `lg`(10) `xl`(12) `2xl`(16) `3xl`(20) `4xl`(24) `5xl`(32) `6xl`(40) `7xl`(48)
- Stroke: `--cl-stroke-xs` 1px, `sm` 1.5px, `md` 2px. Disabled: `--cl-opacity-disabled` (0.5).
- Font: `--cl-font-primary` (Poppins), `--cl-font-secondary` (Overpass).

### Skala tipografi (DS → ukuran)
Heading (Poppins 700): h1 48/58, h2 36/46, h3 30/42, h4 28/34, h5 22/28, h6 18/24.
Caption (Poppins 700): 1→28, 2→24, 3→22, 4→18, 5→16, 6→14, 7→12, 8→10 (px).
Body (Overpass, Regular 400 / Medium 500 / SemiBold 600 / Bold 700): 1→20, 2→18, 3→16, 4→14, 5→12, 6→10 (px).
Pemakaian umum: tombol & tab = caption6 (14px), header tabel = caption7 (12px), badge = body5Bold, isi form = body4 (14px).

## Komponen

### Tombol — `.cl-btn` (+ kelas lama yang sudah disamakan)
`.cl-btn.cl-btn--primary | --secondary | --ghost | --destructive | --destructive-soft`, ukuran `--sm | --lg`, `--block`.
`.primary-button`, `.secondary-button`, `.export-button` (hijau sukses) memakai gaya yang sama.
Padding md: `8px 16px`; radius `xs`; hover primary → `blue-400`; `:active` scale .97; disabled opacity .5.
Pasangan DS: `appearance` (general/destructive/invert) × `variant` (primary/secondary/ghost) × `size` (sm/md/lg).

### Badge / Infobox
`.cl-badge--{neutral,information,warning,success,error,disabled}` ; `.cl-infobox--{neutral,information,warning,success,error}`.

### Input
`.cl-input` (+ `aria-invalid="true"` / `.cl-input--error`), `.cl-helper`, `.cl-helper--error`. Tinggi 40–44px, radius `sm`, border `gray-200`.

### TabBar — `src/components/TabBar.js`
```jsx
<TabBar
  aria-label="Dataset"
  items={[{ value: 'a', label: 'A', icon?: <Icon/>, badge?: 3, badgeTone?: 'alert' | 'neutral', disabled?: false }]}
  value={tab}
  onChange={setTab}
  variant="underline" /* atau "button" */
  fullWidth
/>
```
- `underline`: teks caption6, indikator biru 4px yang bergeser; garis dasar 1px `gray-200`. Pakai `fullWidth` untuk tab level halaman agar garis dasar selebar halaman; bungkus dengan `.cl-tabbar-row` untuk margin.
- `button`: pil putih bergeser di atas latar `gray-50`.
- Keyboard: panah kiri/kanan (lewati yang disabled), roving tabindex. `badgeTone="alert"` = badge merah DS; pakai `neutral` untuk hitungan biasa agar tidak terlihat seperti alarm.

### Select — `src/components/Select.js`
```jsx
<Select value={v} onChange={(e) => setV(e.target.value)} aria-label="Status">
  <option value="">All Status</option>
  <option value="Open">Open</option>
</Select>
```
- Pengganti langsung `<select>`: `onChange` menerima `{ target: { value, name } }`. Bisa juga `options=[{value,label,disabled}]`.
- Panel dirender lewat portal (`position: fixed`) agar tidak terpotong modal/wrapper `overflow`; membalik ke atas jika tidak muat.
- Dalam "pil filter": bungkus `<div className="filter-dropdown"><Filter/><Select/></div>` — pembungkus menggambar border/fokus.
- Props lain: `triggerClassName` (mis. `error`, `required` → border merah), `className` (wrapper), `disabled`, `placeholder`, `align="right"`.
- Select "aksi" tanpa `value` (memicu aksi lalu kembali ke opsi pertama) berfungsi.

### Checkbox — `src/components/Checkbox.js`
```jsx
<Checkbox checked={v} onChange={(checked) => setV(checked)}>Reminder aktif</Checkbox>
<Checkbox aria-label="Pilih baris" checked={v} onChange={setV} disabled />
```
- Kotak 20px, radius `xs`, border `stroke-md` `border-default`; hover: latar `information-soft-2` + border `border-focus`;
  checked: latar `bg-primary` + centang putih (animasi `stroke-dashoffset`); `:active` scale .8; fokus: outline 2px `border-focus`, offset 3px;
  disabled: opacity `--cl-opacity-disabled` (unchecked: latar `bg-disabled`).
- Memakai `<input type="checkbox">` asli di dalam `<label>` (disembunyikan secara visual), jadi keyboard dan klik label bekerja bawaan.
  Jangan memakai `<input type="checkbox">` telanjang untuk UI baru.
- Sumber asli: `colearn_id_frontend/src/design-system/components/checkbox` (dicatat 3 Des 2026).

### Tabel (rujukan: tabel jadwal kelas 12, PR #1341 oleh Justin Valentino)
- Pembungkus: border 1px `gray-200`, radius `xs`, `overflow-x: auto`. Tanpa shadow tebal.
- Header: latar `blue-500`, teks putih, Poppins 700 12px/16px, tanpa uppercase. Teks bersarang di header harus ikut terang
  (`color: var(--cl-text-invert)` / `rgba(255,255,255,.8)` untuk teks sekunder) — warna abu-abu bawaan akan hilang di atas biru.
- Isi: Overpass, `text-primary`, garis antar-baris 1px `gray-200`, baris terakhir tanpa garis.
- Hover baris: `--cl-bg-brand-soft-2`. Baris berstatus (stuck/emergency/need-replacement) mempertahankan warnanya.
- Zebra `gray-50` hanya untuk tabel statis (mis. `.management-table`). **Jangan** untuk tabel virtualized (paritas baris berbalik saat baris di-recycle).
- Kolom sticky kiri: latar sama dengan baris, `box-shadow: 6px 0 6px rgba(24,27,37,.06)` di tepi kolom terakhir.
- Kelas tabel yang sudah tercakup di `ui.css`: `assignment-table`, `attendance-grid-table`, `management-table`, `tm-table`,
  `stickiness-*-table`, `mqm-table`, `existing-data-table`, `ica-*-table`, `test-sessions-table`, `user-clicks-table`.
  Tabel baru: tambahkan kelasnya ke daftar `:is(...)` di bagian "Tables" `ui.css`.

### Navbar & halaman
Navbar biru solid `bg-primary`, teks putih; dropdown putih, radius `lg`, shadow `lg`; "Log Out" merah. Kartu: border `gray-200`, radius `lg`, `shadow-xs`.

## Checklist sebelum menambah UI baru
- [ ] Warna/radius/shadow/spacing dari `--cl-*`, tidak ada hex baru.
- [ ] Tombol = `.cl-btn`, tab = `TabBar`, dropdown = `Select`, checkbox = `Checkbox`, status = lima status DS.
- [ ] Tabel mengikuti pola di atas; teks di header terbaca.
- [ ] Elemen interaktif memakai `<button>`/`<a>`; fokus terlihat; gambar ber-`alt`.
- [ ] Nama kelas diberi prefix; tidak memakai nama generik (`.header`, `.card`, `.title`).
- [ ] Jika perlu pola yang belum ada: cek `docs/design-system/reference/`; jika tidak ada, baru rujuk repo `colearn_id_frontend/src/design-system`, lalu **catat polanya di dokumen ini**.

## Belum dikonversi / catatan
- `src/utils/heatmapColor.js`, `stickinessUtils.js`, `googleSheetsExporter.js` memakai warna dihitung/asli (bukan token).
- Struktur markup halaman besar (`TeacherAssignment.js`, `TeacherMonitoring.js`) belum dipecah/dimigrasi ke komponen `.cl-*`; yang berubah baru warna, radius, font, tab, select, tabel.
- Hasil redesign diverifikasi lewat `react-scripts build`; pengecekan visual manual per halaman tetap diperlukan.

## Memperbarui dari repo sumber
Jika design system Colearn berubah: lihat `docs/design-system/reference/foundation/colors.ts` vs. repo sumber, jalankan ulang
generator token (nilai primitif → `tokens.css`), lalu perbarui dokumen ini dan salinan `reference/`.
