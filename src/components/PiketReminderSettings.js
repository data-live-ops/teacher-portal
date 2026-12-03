import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../lib/supabaseClient.mjs';
import TabBar from './TabBar';
import Checkbox from './Checkbox';
import {
    MESSAGE_VARIABLES,
    GROUP_LINE_VARIABLES,
    TEACHER_VARIABLES,
    findUnknownVariables,
    renderSample,
} from '../lib/piketReminderTemplate';
import '../styles/PiketNavEditor.css';
import '../styles/PiketReminderSettings.css';

const TABS = [
    { value: 'settings', label: 'Pengaturan' },
    { value: 'template', label: 'Template Pesan' },
    { value: 'pod', label: 'Data POD' },
    { value: 'log', label: 'Riwayat' },
];

const STATUS_TONE = { sent: 'success', failed: 'error', sending: 'warning' };

/** Parse tempelan dari spreadsheet (TSV) atau CSV sederhana. Butuh kolom "Email" dan "Main POD". */
export function parsePodText(text) {
    const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return { rows: [], error: 'Tempel minimal header + 1 baris.' };
    const sep = lines[0].includes('\t') ? '\t' : ',';
    const header = lines[0].split(sep).map((h) => h.trim().toLowerCase());
    const ei = header.indexOf('email');
    const pi = header.indexOf('main pod');
    if (ei < 0 || pi < 0) return { rows: [], error: 'Header harus memuat kolom "Email" dan "Main POD".' };
    const map = new Map();
    lines.slice(1).forEach((line) => {
        const cols = line.split(sep);
        const email = (cols[ei] || '').trim().toLowerCase();
        const pod = (cols[pi] || '').trim();
        if (email && pod && !map.has(email)) map.set(email, pod); // pertama menang, seperti Apps Script
    });
    return { rows: [...map].map(([email, main_pod]) => ({ email, main_pod })), error: null };
}

const VariableChips = ({ variables, onInsert }) => (
    <div className="prs-chips">
        {variables.map((v) => (
            <button key={v.name} type="button" className="prs-chip" title={v.desc} onClick={() => onInsert(`{{${v.name}}}`)}>
                {`{{${v.name}}}`}
            </button>
        ))}
    </div>
);

const BlocksPreview = ({ blocks }) => (
    <div className="prs-slack">
        {blocks.map((b, i) => (b.type === 'divider'
            ? <hr key={i} />
            : <div key={i} className="prs-slack-text">{b.text.text}</div>))}
    </div>
);

const PiketReminderSettings = ({ userEmail, onClose }) => {
    const [tab, setTab] = useState('settings');
    const [cfg, setCfg] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null); // {tone, text}
    const [logs, setLogs] = useState([]);
    const [podCount, setPodCount] = useState(null);
    const [podText, setPodText] = useState('');
    const [podBusy, setPodBusy] = useState(false);
    const [live, setLive] = useState({ slot: '', date: '', time: '', busy: false, result: null, error: null });

    const msgRef = useRef(null);
    const lineRef = useRef(null);
    const teacherRef = useRef(null);

    const loadAll = async () => {
        const [c, l, p] = await Promise.all([
            supabase.from('piket_reminder_config').select('*').eq('id', 1).maybeSingle(),
            supabase.from('piket_reminder_log').select('*').order('created_at', { ascending: false }).limit(30),
            supabase.from('teacher_pods').select('email', { count: 'exact', head: true }),
        ]);
        if (c.error || !c.data) {
            setLoadError(c.error?.message || 'Config reminder belum ada. Jalankan migrasi 20261203_create_piket_reminder.sql.');
            return;
        }
        setCfg({ ...c.data, pod_always_text: (c.data.pod_always_emails || []).join('\n') });
        setLogs(l.data || []);
        setPodCount(p.count ?? null);
    };
    useEffect(() => { loadAll(); }, []);

    const set = (patch) => setCfg((c) => ({ ...c, ...patch }));

    const insertAt = (ref, field, token) => {
        const el = ref.current;
        const value = cfg[field] || '';
        if (!el) { set({ [field]: value + token }); return; }
        const start = el.selectionStart ?? value.length;
        const end = el.selectionEnd ?? value.length;
        set({ [field]: value.slice(0, start) + token + value.slice(end) });
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(start + token.length, start + token.length);
        });
    };

    const warnings = useMemo(() => {
        if (!cfg) return [];
        const w = [];
        const chk = (label, text, vars) => {
            const bad = findUnknownVariables(text, vars);
            if (bad.length) w.push(`${label}: variabel tidak dikenal ${bad.map((b) => `{{${b}}}`).join(', ')}`);
        };
        chk('Template pesan', cfg.message_template, MESSAGE_VARIABLES);
        chk('Format baris grup', cfg.group_line_template, GROUP_LINE_VARIABLES);
        chk('Format guru', cfg.teacher_template, TEACHER_VARIABLES);
        if (!/\{\{\s*piket_list\s*\}\}/.test(cfg.message_template || '')) w.push('Template pesan tidak memuat {{piket_list}} — daftar piket tidak akan tampil.');
        if (!/\{\{\s*teachers\s*\}\}/.test(cfg.group_line_template || '')) w.push('Format baris grup tidak memuat {{teachers}}.');
        return w;
    }, [cfg]);

    const preview = useMemo(() => (cfg ? renderSample(cfg) : []), [cfg]);

    const save = async () => {
        if (cfg.message_template.trim() === '') { setNotice({ tone: 'error', text: 'Template pesan tidak boleh kosong.' }); return; }
        const minutes = Number(cfg.minutes_before);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1000) { setNotice({ tone: 'error', text: 'Menit sebelum kelas harus 1–1000.' }); return; }
        if (cfg.is_enabled && !cfg.test_mode && !window.confirm('Reminder akan dikirim ke channel PRODUKSI. Lanjutkan?')) return;
        setSaving(true);
        const emails = cfg.pod_always_text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
        const { error } = await supabase.from('piket_reminder_config').upsert({
            id: 1,
            is_enabled: cfg.is_enabled,
            test_mode: cfg.test_mode,
            minutes_before: minutes,
            pod_always_emails: emails,
            message_template: cfg.message_template,
            group_line_template: cfg.group_line_template,
            teacher_template: cfg.teacher_template,
            updated_by: userEmail || null,
            updated_at: new Date().toISOString(),
        });
        setSaving(false);
        setNotice(error ? { tone: 'error', text: `Gagal menyimpan: ${error.message}` } : { tone: 'success', text: 'Tersimpan.' });
    };

    const invoke = async (action) => {
        setLive((s) => ({ ...s, busy: true, error: null, result: null }));
        const simulating = live.time.trim() !== '';
        const todayWib = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
        const { data, error } = await supabase.functions.invoke('piket-reminder', {
            body: {
                action: simulating ? 'simulate' : action,
                send: simulating ? action === 'test' : undefined,
                now: simulating ? `${live.date.trim() || todayWib} ${live.time.trim()}` : undefined,
                slot: live.slot.trim() || undefined,
                date: live.date.trim() || undefined,
                config_override: {
                    message_template: cfg.message_template,
                    group_line_template: cfg.group_line_template,
                    teacher_template: cfg.teacher_template,
                    minutes_before: Number(cfg.minutes_before),
                    pod_always_emails: cfg.pod_always_text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean),
                },
            },
        });
        let msg = error ? error.message : (data && data.ok === false ? data.error : null);
        if (error?.context?.json) {
            try { msg = (await error.context.json()).error || msg; } catch (e) { /* abaikan */ }
        }
        setLive((s) => ({ ...s, busy: false, error: msg, result: msg ? null : data }));
    };

    const sendTest = () => {
        if (window.confirm('Kirim pesan uji ke channel TESTING dengan template di layar (termasuk yang belum disimpan)?')) invoke('test');
    };

    const resultEntries = useMemo(() => {
        const r = live.result;
        if (!r) return [];
        return r.slots ? r.slots.map((x) => ({ date: r.date, ...x })) : [r];
    }, [live.result]);

    const podRows = useMemo(() => parsePodText(podText), [podText]);
    const importPods = async () => {
        if (podRows.error || !podRows.rows.length) return;
        setPodBusy(true);
        const payload = podRows.rows.map((r) => ({ ...r, updated_by: userEmail || null, updated_at: new Date().toISOString() }));
        let err = null;
        for (let i = 0; i < payload.length && !err; i += 500) {
            const { error } = await supabase.from('teacher_pods').upsert(payload.slice(i, i + 500));
            err = error;
        }
        setPodBusy(false);
        if (err) { setNotice({ tone: 'error', text: `Gagal impor POD: ${err.message}` }); return; }
        setNotice({ tone: 'success', text: `${payload.length} guru diimpor/diperbarui.` });
        setPodText('');
        loadAll();
    };

    return (
        <div className="pne-overlay" role="dialog" aria-modal="true" aria-label="Pengaturan reminder piket">
            <div className="pne-modal">
                <header className="pne-header">
                    <div>
                        <h2 className="pne-title">Reminder Piket ke Slack</h2>
                        <p className="pne-sub">Dikirim otomatis sebelum kelas dimulai, satu pesan per slot jam.</p>
                    </div>
                    <button type="button" className="cl-btn cl-btn--ghost" onClick={onClose} aria-label="Tutup">
                        <X size={18} aria-hidden="true" />
                    </button>
                </header>

                {loadError && <div className="cl-infobox cl-infobox--error prs-pad">{loadError}</div>}

                {cfg && (
                    <>
                        <div className="prs-tabs">
                            <TabBar aria-label="Pengaturan reminder" items={TABS} value={tab} onChange={setTab} variant="underline" fullWidth />
                        </div>

                        <div className="pne-body prs-body">
                            {tab === 'settings' && (
                                <>
                                    <Checkbox checked={cfg.is_enabled} onChange={(checked) => set({ is_enabled: checked })}>
                                        Reminder aktif
                                    </Checkbox>
                                    <Checkbox checked={cfg.test_mode} onChange={(checked) => set({ test_mode: checked })}>
                                        Mode uji (kirim ke channel testing, bukan produksi)
                                    </Checkbox>
                                    <div className="prs-field">
                                        <label htmlFor="prs-minutes">Kirim berapa menit sebelum kelas</label>
                                        <input id="prs-minutes" type="number" min="1" max="1000" className="cl-input prs-narrow"
                                            value={cfg.minutes_before} onChange={(e) => set({ minutes_before: e.target.value })} />
                                    </div>
                                    <div className="prs-field">
                                        <label htmlFor="prs-pod-emails">Guru yang tulisan POD-nya tampil (satu email per baris)</label>
                                        <textarea id="prs-pod-emails" className="cl-input prs-area prs-area--sm" value={cfg.pod_always_text}
                                            onChange={(e) => set({ pod_always_text: e.target.value })} placeholder="nama@colearn.id" />
                                        <span className="cl-helper">POD tampil di grup yang mengaktifkan &ldquo;Tampilkan POD&rdquo; (editor grup piket), atau untuk guru di daftar ini.</span>
                                    </div>
                                </>
                            )}

                            {tab === 'template' && (
                                <>
                                    <div className="prs-field">
                                        <label htmlFor="prs-msg">Template pesan <span className="cl-helper">(baris berisi <code>---</code> = garis pembatas)</span></label>
                                        <VariableChips variables={MESSAGE_VARIABLES} onInsert={(t) => insertAt(msgRef, 'message_template', t)} />
                                        <textarea id="prs-msg" ref={msgRef} className="cl-input prs-area" value={cfg.message_template}
                                            onChange={(e) => set({ message_template: e.target.value })} spellCheck={false} />
                                    </div>
                                    <div className="prs-field">
                                        <label htmlFor="prs-line">Format baris grup (diulang per grup, hasilnya menjadi <code>{'{{piket_list}}'}</code>)</label>
                                        <VariableChips variables={GROUP_LINE_VARIABLES} onInsert={(t) => insertAt(lineRef, 'group_line_template', t)} />
                                        <input id="prs-line" ref={lineRef} className="cl-input" value={cfg.group_line_template}
                                            onChange={(e) => set({ group_line_template: e.target.value })} spellCheck={false} />
                                    </div>
                                    <div className="prs-field">
                                        <label htmlFor="prs-teacher">Format guru (diulang per guru, hasilnya menjadi <code>{'{{teachers}}'}</code>)</label>
                                        <VariableChips variables={TEACHER_VARIABLES} onInsert={(t) => insertAt(teacherRef, 'teacher_template', t)} />
                                        <input id="prs-teacher" ref={teacherRef} className="cl-input" value={cfg.teacher_template}
                                            onChange={(e) => set({ teacher_template: e.target.value })} spellCheck={false} />
                                    </div>

                                    {warnings.length > 0 && (
                                        <ul className="cl-infobox cl-infobox--warning prs-list">
                                            {warnings.map((w) => <li key={w}>{w}</li>)}
                                        </ul>
                                    )}

                                    <div className="prs-field">
                                        <span className="prs-label">Pratinjau (data contoh)</span>
                                        <BlocksPreview blocks={preview} />
                                    </div>

                                    <div className="prs-field">
                                        <span className="prs-label">Pratinjau dengan data nyata</span>
                                        <span className="cl-helper">
                                            Isi <b>Jam sekarang</b> untuk simulasi waktu (WIB): kelas yang mulai tepat
                                            {' '}{cfg.minutes_before || 15} menit setelah jam itu akan dibuatkan pesannya, persis seperti saat jadwal otomatis berjalan.
                                            Contoh: jam 14:15 → kelas pukul 14:30. Kosongkan untuk memilih slot manual.
                                        </span>
                                        <div className="prs-row">
                                            <input className="cl-input prs-narrow" placeholder="Tanggal YYYY-MM-DD (kosong = hari ini)"
                                                aria-label="Tanggal" value={live.date} onChange={(e) => setLive((s) => ({ ...s, date: e.target.value }))} />
                                            <input className="cl-input prs-narrow" placeholder="Jam sekarang HH:MM, mis. 14:15"
                                                aria-label="Jam sekarang (simulasi)" value={live.time} onChange={(e) => setLive((s) => ({ ...s, time: e.target.value }))} />
                                            <input className="cl-input" placeholder="Atau slot manual, mis. 16:00-17:00"
                                                aria-label="Slot" disabled={live.time.trim() !== ''} value={live.slot}
                                                onChange={(e) => setLive((s) => ({ ...s, slot: e.target.value }))} />
                                            <button type="button" className="cl-btn cl-btn--secondary" disabled={live.busy} onClick={() => invoke('preview')}>
                                                {live.busy ? 'Memuat...' : 'Pratinjau'}
                                            </button>
                                            <button type="button" className="cl-btn cl-btn--secondary" disabled={live.busy} onClick={sendTest}>
                                                Kirim uji
                                            </button>
                                        </div>
                                        {live.error && <div className="cl-infobox cl-infobox--error">{live.error}</div>}
                                        {live.result && resultEntries.length === 0 && (
                                            <div className="cl-infobox cl-infobox--warning">
                                                Tidak ada kelas yang mulai {live.result.minutes_before} menit setelah {live.result.now} pada {live.result.date}.
                                            </div>
                                        )}
                                        {resultEntries.map((r) => (
                                            <React.Fragment key={`${r.date}-${r.slot}`}>
                                                <div className="cl-infobox cl-infobox--information">
                                                    {r.date} {r.slot} — {r.total_classes} kelas
                                                    {r.sent ? ' — terkirim ke channel testing' : ''}
                                                </div>
                                                {r.unmapped?.length > 0 && (
                                                    <div className="cl-infobox cl-infobox--warning">
                                                        Kelas belum termapping ke tabel piket:{' '}
                                                        {r.unmapped.map((u) => `${u.grade} ${u.subject}`).join(', ')}
                                                    </div>
                                                )}
                                                <BlocksPreview blocks={r.blocks} />
                                            </React.Fragment>
                                        ))}
                                    </div>
                                </>
                            )}

                            {tab === 'pod' && (
                                <>
                                    <p className="prs-note">
                                        {podCount == null ? '' : `${podCount} guru punya data POD.`} Tempel (Ctrl/Cmd+V) isi sheet &ldquo;Pod List&rdquo;
                                        beserta barisnya. Kolom yang dipakai: <b>Email</b> dan <b>Main POD</b>. Data yang sudah ada diperbarui, bukan dihapus.
                                    </p>
                                    <textarea className="cl-input prs-area" aria-label="Tempel data POD" value={podText}
                                        onChange={(e) => setPodText(e.target.value)} spellCheck={false}
                                        placeholder={'Display Name\tEmail\t...\tMain POD\t...'} />
                                    {podText && (podRows.error
                                        ? <div className="cl-infobox cl-infobox--error">{podRows.error}</div>
                                        : <div className="cl-infobox cl-infobox--information">{podRows.rows.length} guru siap diimpor. Contoh: {podRows.rows[0]?.email} → {podRows.rows[0]?.main_pod}</div>)}
                                    <button type="button" className="cl-btn cl-btn--primary" disabled={podBusy || !podText || !!podRows.error || !podRows.rows.length} onClick={importPods}>
                                        {podBusy ? 'Mengimpor...' : 'Impor POD'}
                                    </button>
                                </>
                            )}

                            {tab === 'log' && (
                                <div className="prs-logwrap">
                                    <table className="management-table prs-log">
                                        <thead>
                                            <tr><th>Tanggal</th><th>Slot</th><th>Status</th><th>Mode</th><th>Kelas</th><th>Belum termapping</th></tr>
                                        </thead>
                                        <tbody>
                                            {logs.length === 0 && <tr><td colSpan={6}>Belum ada riwayat.</td></tr>}
                                            {logs.map((l) => (
                                                <tr key={l.id} title={l.error || ''}>
                                                    <td>{l.class_date}</td>
                                                    <td>{l.slot}</td>
                                                    <td><span className={`cl-badge cl-badge--${STATUS_TONE[l.status] || 'neutral'}`}>{l.status}</span></td>
                                                    <td>{l.mode}</td>
                                                    <td>{l.total_classes ?? '-'}</td>
                                                    <td>{(l.unmapped || []).length || '-'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        <footer className="pne-footer">
                            {notice && <div className={`cl-infobox cl-infobox--${notice.tone}`}>{notice.text}</div>}
                            <div className="pne-footer-actions">
                                <button type="button" className="cl-btn cl-btn--secondary" onClick={onClose}>Tutup</button>
                                {(tab === 'settings' || tab === 'template') && (
                                    <button type="button" className="cl-btn cl-btn--primary" onClick={save} disabled={saving}>
                                        {saving ? 'Menyimpan...' : 'Simpan'}
                                    </button>
                                )}
                            </div>
                        </footer>
                    </>
                )}
            </div>
        </div>
    );
};

export default PiketReminderSettings;
