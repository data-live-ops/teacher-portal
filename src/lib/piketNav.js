// Helper murni untuk konfigurasi grup/tabel Piket Schedule.
// Satu "tabel" di halaman = pasangan (group_name, subject). Subject kosong ('') = piket_schedule.subject NULL.

export const GROUP_COLORS = [
    { value: 'red-400', label: 'Merah' },
    { value: 'red-300', label: 'Merah muda' },
    { value: 'tango-300', label: 'Oranye' },
    { value: 'yellow-500', label: 'Kuning' },
    { value: 'yellow-300', label: 'Kuning muda' },
    { value: 'green-300', label: 'Hijau' },
    { value: 'inchworm-300', label: 'Hijau limau' },
    { value: 'aqua-300', label: 'Aqua' },
    { value: 'blue-300', label: 'Biru' },
    { value: 'blue-500', label: 'Biru tua' },
    { value: 'violet-300', label: 'Ungu' },
    { value: 'gray-300', label: 'Abu-abu' },
];

export const DEFAULT_GROUP_COLOR = 'yellow-300';

export const norm = (s) => (s == null ? '' : String(s).trim());
export const tableKey = (group, subject) => `${group}|||${norm(subject)}`;

export const colorVar = (color) => `var(--cl-${color || DEFAULT_GROUP_COLOR})`;
export const textColorVar = (textColor) => (textColor === 'white' ? 'var(--cl-text-invert)' : 'var(--cl-text-primary)');

/**
 * Gabungkan config tersimpan dengan isi piket_schedule.
 * (grade, subject) yang ada di data tapi belum ada di config tetap ditampilkan (jadi data tidak pernah
 * "hilang" dari halaman) dan ikut tersimpan saat editor menyimpan.
 * Setiap tabel membawa orig_group/orig_subject = kunci saat ini di piket_schedule.
 */
export function buildEffectiveConfig(config, piketData) {
    const groups = (config?.groups || []).map((g) => ({
        name: g.name,
        position: g.position ?? 0,
        color: g.color || DEFAULT_GROUP_COLOR,
        text_color: g.text_color || 'dark',
        is_active: g.is_active !== false,
        show_pod: !!g.show_pod,
    }));
    const tables = (config?.tables || []).map((t) => ({
        group_name: t.group_name,
        subject: norm(t.subject),
        source_grades: t.source_grades || [],
        source_subjects: t.source_subjects || [],
        position: t.position ?? 0,
        orig_group: t.group_name,
        orig_subject: norm(t.subject),
    }));

    const groupNames = new Set(groups.map((g) => g.name));
    const tableKeys = new Set(tables.map((t) => tableKey(t.group_name, t.subject)));

    const orphans = new Map();
    (piketData || []).forEach((row) => {
        if (row.grade == null) return;
        const key = tableKey(row.grade, row.subject);
        if (!tableKeys.has(key) && !orphans.has(key)) orphans.set(key, { grade: row.grade, subject: norm(row.subject) });
    });

    [...orphans.values()]
        .sort((a, b) => a.grade.localeCompare(b.grade, undefined, { numeric: true }) || a.subject.localeCompare(b.subject))
        .forEach(({ grade, subject }) => {
            if (!groupNames.has(grade)) {
                groups.push({
                    name: grade,
                    position: groups.length,
                    color: DEFAULT_GROUP_COLOR,
                    text_color: 'dark',
                    is_active: true,
                    show_pod: false,
                });
                groupNames.add(grade);
            }
            const pos = tables.filter((t) => t.group_name === grade).length;
            tables.push({
                group_name: grade,
                subject,
                source_grades: [],
                source_subjects: [],
                position: pos,
                orig_group: grade,
                orig_subject: subject,
            });
        });

    groups.sort((a, b) => a.position - b.position);
    tables.sort((a, b) => a.position - b.position);
    return { groups, tables };
}

/** Grup aktif (urut) dan tabel milik grup aktif (urut grup lalu urut tabel) untuk ditampilkan. */
export function getVisible(effective) {
    const groups = effective.groups.filter((g) => g.is_active);
    const order = new Map(groups.map((g, i) => [g.name, i]));
    const tables = effective.tables
        .filter((t) => order.has(t.group_name))
        .sort((a, b) => order.get(a.group_name) - order.get(b.group_name) || a.position - b.position);
    return { groups, tables };
}

/** Validasi draft editor; kembalikan array pesan error (kosong = valid). */
export function validateDraft(draft) {
    const errors = [];
    const names = new Set();
    draft.groups.forEach((g) => {
        const n = norm(g.name);
        if (!n) errors.push('Ada grup tanpa nama.');
        else if (names.has(n.toLowerCase())) errors.push(`Nama grup "${n}" dipakai lebih dari sekali.`);
        names.add(n.toLowerCase());
    });
    const keys = new Set();
    draft.tables.forEach((t) => {
        const k = `${norm(t.group_name).toLowerCase()}|||${norm(t.subject).toLowerCase()}`;
        if (keys.has(k)) errors.push(`Grup "${t.group_name}" punya subject "${norm(t.subject) || '(tanpa subject)'}" lebih dari sekali.`);
        keys.add(k);
    });
    return [...new Set(errors)];
}

/** Hitung dampak penyimpanan ke baris piket_schedule (untuk dialog konfirmasi). */
export function diffImpact(draft, deleted, piketData) {
    const count = (g, s) => (piketData || []).filter((r) => r.grade === g && norm(r.subject) === norm(s)).length;
    let renamedRows = 0;
    draft.tables.forEach((t) => {
        if (t.orig_group == null) return;
        if (t.orig_group !== norm(t.group_name) || norm(t.orig_subject) !== norm(t.subject)) {
            renamedRows += count(t.orig_group, t.orig_subject);
        }
    });
    const deletedRows = deleted.reduce((sum, d) => sum + count(d.grade, d.subject), 0);
    return { renamedRows, deletedRows };
}

// ---------------------------------------------------------------------------------------------------------------
// Layout: hari & slot waktu pada tabel
// ---------------------------------------------------------------------------------------------------------------
export const DAY_ORDER = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
export const DEFAULT_DAYS = DAY_ORDER.slice(0, 6);
export const TIME_SLOT_RE = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;

const dayRank = (d) => { const i = DAY_ORDER.indexOf(d); return i < 0 ? 99 : i; };

/**
 * Gabungkan layout tersimpan dengan isi piket_schedule. Hari/slot yang ada di data tapi belum ada di config
 * tetap ditampilkan (data tidak "hilang"). Tanpa config sama sekali: hari default + semua jam di data.
 * days: string[]; times: [{ value, orig }] (orig = nilai saat ini di piket_schedule).
 */
export function buildEffectiveLayout(layout, piketData) {
    const rows = piketData || [];
    const dataDays = [...new Set(rows.map((r) => r.day).filter(Boolean))];
    const dataTimes = [...new Set(rows.map((r) => r.time).filter(Boolean))];

    const days = layout?.days?.length ? [...layout.days] : [...DEFAULT_DAYS];
    dataDays.filter((d) => !days.includes(d)).forEach((d) => days.push(d));
    days.sort((a, b) => dayRank(a) - dayRank(b));

    // Urutan slot = urutan tersimpan (diatur manual di editor). Slot di data yang belum ada di config
    // ditaruh di akhir (terurut jam); tanpa config sama sekali, semua slot diurutkan berdasarkan jam.
    const times = layout?.time_slots?.length ? [...layout.time_slots] : [];
    dataTimes.filter((t) => !times.includes(t)).sort().forEach((t) => times.push(t));

    return { days, times: times.map((value) => ({ value, orig: value })) };
}

/** Validasi draft layout; kembalikan array pesan error. */
export function validateLayout({ days, times }) {
    const errors = [];
    if (!days.length) errors.push('Pilih minimal satu hari.');
    if (!times.length) errors.push('Tambahkan minimal satu slot waktu.');
    const seen = new Set();
    times.forEach((t) => {
        const v = norm(t.value);
        if (!TIME_SLOT_RE.test(v)) errors.push(`Slot "${v || '(kosong)'}" harus berformat HH:MM-HH:MM, mis. 16:00-17:00.`);
        else if (seen.has(v)) errors.push(`Slot "${v}" dipakai lebih dari sekali.`);
        seen.add(v);
    });
    return [...new Set(errors)];
}
