// Mesin template reminder piket (versi browser, untuk pratinjau langsung).
// SALINAN LOGIKANYA ada di supabase/functions/piket-reminder/template.ts — ubah keduanya bersamaan.

export const MESSAGE_VARIABLES = [
    { name: 'class_date', desc: 'Tanggal kelas, mis. Rabu, 02 Desember 2026', sample: 'Rabu, 02 Desember 2026' },
    { name: 'class_time', desc: 'Jam kelas, mis. 16:00 - 17:00 WIB', sample: '16:00 - 17:00 WIB' },
    { name: 'start_time', desc: 'Jam mulai, mis. 16:00', sample: '16:00' },
    { name: 'end_time', desc: 'Jam selesai, mis. 17:00', sample: '17:00' },
    { name: 'total_classes', desc: 'Jumlah semua kelas pada slot ini', sample: '21' },
    { name: 'minutes_before', desc: 'Menit sebelum kelas (dari pengaturan)', sample: '15' },
    { name: 'piket_list', desc: 'Daftar guru piket per grup (diformat oleh "Format baris grup")', sample: null },
    { name: 'math_club_label', desc: 'Berisi " for *Math Club*" bila catatan piket = Math Club, selain itu kosong', sample: '' },
];
export const GROUP_LINE_VARIABLES = [
    { name: 'group', desc: 'Nama grup pada jadwal', sample: 'SMP' },
    { name: 'teachers', desc: 'Daftar guru di grup ini (diformat oleh "Format guru")', sample: null },
];
export const TEACHER_VARIABLES = [
    { name: 'mention', desc: 'Mention Slack (<@ID>); nama guru bila Slack ID tidak ada', sample: '<@U01ABC>' },
    { name: 'name', desc: 'Nama guru seperti tertulis di jadwal piket', sample: 'Mei' },
    { name: 'email', desc: 'Email guru', sample: 'mei.rahma@colearn.id' },
    { name: 'pod', desc: 'Main POD (kosong bila tidak ada)', sample: '9 Math SMP' },
    { name: 'pod_suffix', desc: 'Berisi " (POD)" hanya jika grup memakai "Tampilkan POD" atau guru ada di daftar khusus', sample: ' (9 Math SMP)' },
    { name: 'slack_id', desc: 'Slack ID mentah', sample: 'U01ABC' },
];

const VAR_RE = /\{\{\s*(\w+)\s*\}\}/g;

/** Ganti {{var}}; variabel tak dikenal dibiarkan apa adanya. */
export function renderTemplate(template, vars) {
    return String(template ?? '').replace(VAR_RE, (m, name) => (
        Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name] ?? '') : m
    ));
}

/** Nama variabel di template yang tidak ada di daftar yang diizinkan. */
export function findUnknownVariables(template, allowed) {
    const ok = new Set(allowed.map((v) => v.name));
    const bad = new Set();
    String(template ?? '').replace(VAR_RE, (m, name) => { if (!ok.has(name)) bad.add(name); return m; });
    return [...bad];
}

/** Pecah template pesan: baris "---" = divider, sisanya = blok section mrkdwn. */
export function templateToBlocks(text) {
    const blocks = [];
    let buf = [];
    const flush = () => {
        const t = buf.join('\n').trim();
        if (t) blocks.push({ type: 'section', text: { type: 'mrkdwn', text: t.slice(0, 3000) } });
        buf = [];
    };
    String(text ?? '').split('\n').forEach((line) => {
        if (line.trim() === '---') { flush(); blocks.push({ type: 'divider' }); } else buf.push(line);
    });
    flush();
    return blocks;
}

/** Pratinjau dengan data contoh. */
export function renderSample({ message_template, group_line_template, teacher_template, minutes_before }) {
    const sampleVars = (list) => Object.fromEntries(list.filter((v) => v.sample !== null).map((v) => [v.name, v.sample]));
    const teacherLine = (extra) => renderTemplate(teacher_template, { ...sampleVars(TEACHER_VARIABLES), ...extra });
    const groups = [
        { group: '4', teachers: [teacherLine({ mention: '<@U01AAA>', pod_suffix: '' })] },
        { group: 'SMP', teachers: [teacherLine({}), teacherLine({ mention: '<@U01DEF>', pod: '8 Math SMP', pod_suffix: ' (8 Math SMP)' })] },
    ];
    const piket_list = groups
        .map((g) => renderTemplate(group_line_template, { group: g.group, teachers: g.teachers.join(', ') }))
        .join('\n');
    const text = renderTemplate(message_template, {
        ...sampleVars(MESSAGE_VARIABLES),
        minutes_before: String(minutes_before ?? 15),
        piket_list,
    });
    return templateToBlocks(text);
}
