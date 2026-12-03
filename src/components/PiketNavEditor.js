import React, { useState, useMemo } from 'react';
import { ArrowUp, ArrowDown, Trash2, Plus, X, Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabaseClient.mjs';
import Select from './Select';
import Checkbox from './Checkbox';
import {
    GROUP_COLORS,
    DEFAULT_GROUP_COLOR,
    colorVar,
    textColorVar,
    norm,
    tableKey,
    validateDraft,
    diffImpact,
} from '../lib/piketNav';
import '../styles/PiketNavEditor.css';

let uid = 0;
const nextId = () => `n${++uid}`;

const splitList = (text) => String(text || '').split(/[,/;]/).map((s) => s.trim()).filter(Boolean);
// Subject dipisah koma saja ("Matematika/SNBT/Matematika Lanjut" adalah satu label, bukan tiga alias)
const splitAliases = (text) => String(text || '').split(',').map((s) => s.trim()).filter(Boolean);

function toDraft(effective) {
    return effective.groups.map((g) => ({
        id: nextId(),
        name: g.name,
        color: g.color,
        text_color: g.text_color,
        is_active: g.is_active,
        show_pod: g.show_pod,
        tables: effective.tables
            .filter((t) => t.group_name === g.name)
            .map((t) => ({
                id: nextId(),
                subject: t.subject,
                grades: t.source_grades.join(', '),
                aliases: t.source_subjects.join(', '),
                orig_group: t.orig_group,
                orig_subject: t.orig_subject,
            })),
    }));
}

/**
 * Editor skema Piket Schedule: grup (tombol "Jump to") dan tabel (grup + subject).
 * Menyimpan lewat RPC save_piket_nav_config; rename ikut mengubah piket_schedule.grade/subject.
 */
const PiketNavEditor = ({ effective, piketData, userEmail, onClose, onSaved }) => {
    const [groups, setGroups] = useState(() => toDraft(effective));
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState([]);

    const origTables = useMemo(
        () => effective.tables.map((t) => ({ grade: t.orig_group, subject: t.orig_subject })),
        [effective]
    );

    const updateGroup = (id, patch) => setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)));
    const updateTable = (gid, tid, patch) => setGroups((gs) => gs.map((g) => (
        g.id !== gid ? g : { ...g, tables: g.tables.map((t) => (t.id === tid ? { ...t, ...patch } : t)) }
    )));
    const move = (list, index, dir) => {
        const j = index + dir;
        if (j < 0 || j >= list.length) return list;
        const copy = [...list];
        [copy[index], copy[j]] = [copy[j], copy[index]];
        return copy;
    };

    const addGroup = () => setGroups((gs) => [...gs, {
        id: nextId(), name: '', color: DEFAULT_GROUP_COLOR, text_color: 'dark', is_active: true, show_pod: false,
        tables: [{ id: nextId(), subject: '', grades: '', aliases: '', orig_group: null, orig_subject: null }],
    }]);

    const removeGroup = (g) => {
        const rows = g.tables.reduce((n, t) => n + (t.orig_group == null ? 0
            : (piketData || []).filter((r) => r.grade === t.orig_group && norm(r.subject) === norm(t.orig_subject)).length), 0);
        const msg = rows > 0
            ? `Hapus grup "${g.name || '(baru)'}" beserta ${rows} baris jadwal piketnya? Ini baru berlaku setelah Simpan.`
            : `Hapus grup "${g.name || '(baru)'}"?`;
        if (window.confirm(msg)) setGroups((gs) => gs.filter((x) => x.id !== g.id));
    };

    const addTable = (gid) => setGroups((gs) => gs.map((g) => (g.id !== gid ? g : {
        ...g,
        tables: [...g.tables, { id: nextId(), subject: '', grades: '', aliases: '', orig_group: null, orig_subject: null }],
    })));

    const removeTable = (g, t) => {
        const rows = t.orig_group == null ? 0
            : (piketData || []).filter((r) => r.grade === t.orig_group && norm(r.subject) === norm(t.orig_subject)).length;
        if (rows > 0 && !window.confirm(`Hapus tabel "${g.name} ${t.subject}" beserta ${rows} baris jadwal piketnya? Ini baru berlaku setelah Simpan.`)) return;
        updateGroup(g.id, { tables: g.tables.filter((x) => x.id !== t.id) });
    };

    const buildPayload = () => {
        const flatTables = [];
        groups.forEach((g) => g.tables.forEach((t, ti) => flatTables.push({
            group_name: norm(g.name),
            subject: norm(t.subject),
            source_grades: splitList(t.grades),
            source_subjects: splitAliases(t.aliases),
            position: ti,
            orig_group: t.orig_group,
            orig_subject: t.orig_subject,
        })));
        const keptOrig = new Set(flatTables.filter((t) => t.orig_group != null).map((t) => tableKey(t.orig_group, t.orig_subject)));
        const deleted = origTables.filter((o) => !keptOrig.has(tableKey(o.grade, o.subject)));
        const payloadGroups = groups.map((g, i) => ({
            name: norm(g.name), position: i, color: g.color, text_color: g.text_color, is_active: g.is_active, show_pod: g.show_pod,
        }));
        return { payloadGroups, flatTables, deleted };
    };

    const handleSave = async () => {
        const { payloadGroups, flatTables, deleted } = buildPayload();
        const problems = validateDraft({ groups: payloadGroups, tables: flatTables });
        setErrors(problems);
        if (problems.length) return;

        const { renamedRows, deletedRows } = diffImpact({ tables: flatTables }, deleted, piketData);
        if (renamedRows || deletedRows) {
            const lines = [];
            if (renamedRows) lines.push(`${renamedRows} baris jadwal akan diubah nama grup/subject-nya.`);
            if (deletedRows) lines.push(`${deletedRows} baris jadwal akan DIHAPUS.`);
            if (!window.confirm(`${lines.join('\n')}\n\nLanjutkan simpan?`)) return;
        }

        setSaving(true);
        try {
            const { error } = await supabase.rpc('save_piket_nav_config', {
                p_groups: payloadGroups,
                p_tables: flatTables,
                p_deleted: deleted,
                p_user: userEmail || null,
            });
            if (error) throw error;
            await onSaved();
            onClose();
        } catch (e) {
            console.error('Error saving piket config:', e);
            setErrors([`Gagal menyimpan: ${e.message || e}`]);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="pne-overlay" role="dialog" aria-modal="true" aria-label="Atur grup dan navigasi piket">
            <div className="pne-modal">
                <header className="pne-header">
                    <div>
                        <h2 className="pne-title">Atur Grup &amp; Navigasi</h2>
                        <p className="pne-sub">
                            Setiap grup menjadi tombol &ldquo;Jump to&rdquo;; setiap baris subject menjadi satu tabel jadwal.
                            Mengganti nama grup/subject ikut mengubah data di jadwal piket.
                        </p>
                    </div>
                    <button type="button" className="cl-btn cl-btn--ghost" onClick={onClose} aria-label="Tutup">
                        <X size={18} aria-hidden="true" />
                    </button>
                </header>

                <div className="pne-body">
                    {groups.map((g, gi) => (
                        <section key={g.id} className={`pne-group${g.is_active ? '' : ' pne-group--off'}`}>
                            <div className="pne-group-head">
                                <span
                                    className="pne-pill"
                                    style={{ background: colorVar(g.color), color: textColorVar(g.text_color) }}
                                >
                                    {norm(g.name) || 'Grup baru'}
                                </span>
                                <input
                                    className="cl-input pne-name"
                                    value={g.name}
                                    onChange={(e) => updateGroup(g.id, { name: e.target.value })}
                                    placeholder="Nama grup pada jadwal"
                                    aria-label="Nama grup"
                                />
                                <div className="pne-actions">
                                    <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm" disabled={gi === 0}
                                        onClick={() => setGroups((gs) => move(gs, gi, -1))} aria-label="Pindah grup ke atas">
                                        <ArrowUp size={16} aria-hidden="true" />
                                    </button>
                                    <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm" disabled={gi === groups.length - 1}
                                        onClick={() => setGroups((gs) => move(gs, gi, 1))} aria-label="Pindah grup ke bawah">
                                        <ArrowDown size={16} aria-hidden="true" />
                                    </button>
                                    <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm"
                                        onClick={() => updateGroup(g.id, { is_active: !g.is_active })}
                                        aria-label={g.is_active ? 'Sembunyikan grup dari halaman' : 'Tampilkan grup di halaman'}
                                        title={g.is_active ? 'Tampil di halaman' : 'Disembunyikan'}>
                                        {g.is_active ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />}
                                    </button>
                                    <button type="button" className="cl-btn cl-btn--destructive-soft cl-btn--sm"
                                        onClick={() => removeGroup(g)} aria-label="Hapus grup">
                                        <Trash2 size={16} aria-hidden="true" />
                                    </button>
                                </div>
                            </div>

                            <div className="pne-colors">
                                <div className="pne-swatches" role="radiogroup" aria-label="Warna tombol">
                                    {GROUP_COLORS.map((c) => (
                                        <button
                                            key={c.value}
                                            type="button"
                                            role="radio"
                                            aria-checked={g.color === c.value}
                                            aria-label={c.label}
                                            title={c.label}
                                            className={`pne-swatch${g.color === c.value ? ' is-active' : ''}`}
                                            style={{ background: colorVar(c.value) }}
                                            onClick={() => updateGroup(g.id, { color: c.value })}
                                        />
                                    ))}
                                </div>
                                <Select
                                    value={g.text_color}
                                    onChange={(e) => updateGroup(g.id, { text_color: e.target.value })}
                                    aria-label="Warna teks tombol"
                                    className="pne-textcolor"
                                >
                                    <option value="white">Teks putih</option>
                                    <option value="dark">Teks gelap</option>
                                </Select>
                                <Checkbox checked={!!g.show_pod} onChange={(checked) => updateGroup(g.id, { show_pod: checked })}>
                                    Tampilkan POD di reminder Slack
                                </Checkbox>
                            </div>

                            <div className="pne-tables">
                                <div className="pne-table-row pne-table-row--head" aria-hidden="true">
                                    <span>Subject pada tabel</span>
                                    <span>Grade asal (info)</span>
                                    <span>Alias subject mentah</span>
                                    <span />
                                </div>
                                {g.tables.map((t, ti) => (
                                    <div key={t.id} className="pne-table-row">
                                        <input className="cl-input" value={t.subject} aria-label="Subject pada tabel"
                                            onChange={(e) => updateTable(g.id, t.id, { subject: e.target.value })}
                                            placeholder="mis. Matematika/SNBT/Matematika Lanjut" />
                                        <input className="cl-input" value={t.grades} aria-label="Grade asal"
                                            onChange={(e) => updateTable(g.id, t.id, { grades: e.target.value })}
                                            placeholder="mis. 11, 12" />
                                        <input className="cl-input" value={t.aliases} aria-label="Alias subject mentah"
                                            onChange={(e) => updateTable(g.id, t.id, { aliases: e.target.value })}
                                            placeholder="mis. Matematika, SNBT" />
                                        <div className="pne-actions">
                                            <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm" disabled={ti === 0}
                                                onClick={() => updateGroup(g.id, { tables: move(g.tables, ti, -1) })}
                                                aria-label="Pindah tabel ke atas">
                                                <ArrowUp size={14} aria-hidden="true" />
                                            </button>
                                            <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm" disabled={ti === g.tables.length - 1}
                                                onClick={() => updateGroup(g.id, { tables: move(g.tables, ti, 1) })}
                                                aria-label="Pindah tabel ke bawah">
                                                <ArrowDown size={14} aria-hidden="true" />
                                            </button>
                                            <button type="button" className="cl-btn cl-btn--destructive-soft cl-btn--sm"
                                                onClick={() => removeTable(g, t)} aria-label="Hapus tabel">
                                                <Trash2 size={14} aria-hidden="true" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                                <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm pne-add" onClick={() => addTable(g.id)}>
                                    <Plus size={14} aria-hidden="true" /> Tambah subject
                                </button>
                            </div>
                        </section>
                    ))}

                    <button type="button" className="cl-btn cl-btn--secondary" onClick={addGroup}>
                        <Plus size={16} aria-hidden="true" /> Tambah grup
                    </button>
                </div>

                <footer className="pne-footer">
                    {errors.length > 0 && (
                        <ul className="cl-infobox cl-infobox--error pne-errors">
                            {errors.map((er) => <li key={er}>{er}</li>)}
                        </ul>
                    )}
                    <div className="pne-footer-actions">
                        <button type="button" className="cl-btn cl-btn--secondary" onClick={onClose} disabled={saving}>Batal</button>
                        <button type="button" className="cl-btn cl-btn--primary" onClick={handleSave} disabled={saving}>
                            {saving ? 'Menyimpan...' : 'Simpan'}
                        </button>
                    </div>
                </footer>
            </div>
        </div>
    );
};

export default PiketNavEditor;
