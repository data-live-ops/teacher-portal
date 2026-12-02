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
