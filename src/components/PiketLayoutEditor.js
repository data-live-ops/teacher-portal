import React, { useState } from 'react';
import { Trash2, Plus, X, ArrowUp, ArrowDown, ArrowDownUp } from 'lucide-react';
import { supabase } from '../lib/supabaseClient.mjs';
import Checkbox from './Checkbox';
import { DAY_ORDER, validateLayout, norm } from '../lib/piketNav';
import '../styles/PiketNavEditor.css';

let uid = 0;
const nextId = () => `t${++uid}`;

/**
 * Editor hari & slot waktu tabel Piket Schedule (berlaku untuk semua tabel).
 * Menyimpan lewat RPC save_piket_layout; mengganti nama slot ikut mengubah piket_schedule.time,
 * menghapus hari/slot ikut menghapus barisnya (dengan konfirmasi).
 */
const PiketLayoutEditor = ({ effective, piketData, userEmail, onClose, onSaved }) => {
    // hari di luar daftar standar (jika ada di data) ikut ditampilkan agar tidak tersembunyi
    const dayOptions = [...DAY_ORDER, ...effective.days.filter((d) => !DAY_ORDER.includes(d))];
    const [days, setDays] = useState(() => new Set(effective.days));
    const [times, setTimes] = useState(() => effective.times.map((t) => ({ id: nextId(), ...t })));
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState([]);

    const countRows = (pred) => (piketData || []).filter(pred).length;

    const toggleDay = (day, checked) => {
        if (!checked) {
            const n = countRows((r) => r.day === day);
            if (n > 0 && !window.confirm(`Menyembunyikan "${day}" akan MENGHAPUS ${n} baris jadwal piket hari itu saat disimpan. Lanjutkan?`)) return;
        }
        setDays((prev) => { const next = new Set(prev); if (checked) next.add(day); else next.delete(day); return next; });
    };

    const moveTime = (index, dir) => setTimes((ts) => {
        const j = index + dir;
        if (j < 0 || j >= ts.length) return ts;
        const copy = [...ts];
        [copy[index], copy[j]] = [copy[j], copy[index]];
        return copy;
    });

    const sortTimes = () => setTimes((ts) => [...ts].sort((a, b) => norm(a.value).localeCompare(norm(b.value))));

    const removeTime = (t) => {
        const n = t.orig ? countRows((r) => r.time === t.orig) : 0;
        if (n > 0 && !window.confirm(`Menghapus slot "${t.orig}" akan MENGHAPUS ${n} baris jadwal piketnya saat disimpan. Lanjutkan?`)) return;
        setTimes((ts) => ts.filter((x) => x.id !== t.id));
    };

    const handleSave = async () => {
        const dayList = dayOptions.filter((d) => days.has(d));
        const timeList = times.map((t) => ({ value: norm(t.value), orig: t.orig })); // urutan = urutan di layar
        const problems = validateLayout({ days: dayList, times: timeList });
        setErrors(problems);
        if (problems.length) return;

        const deletedDays = effective.days.filter((d) => !days.has(d));
        const keptOrig = new Set(timeList.filter((t) => t.orig).map((t) => t.orig));
        const deletedTimes = effective.times.map((t) => t.orig).filter((o) => !keptOrig.has(o));
        const renamed = timeList.filter((t) => t.orig && t.orig !== t.value);

        const delRows = countRows((r) => deletedDays.includes(r.day) || deletedTimes.includes(r.time));
        const renRows = countRows((r) => renamed.some((t) => t.orig === r.time));
        if (delRows || renRows) {
            const lines = [];
            if (renRows) lines.push(`${renRows} baris jadwal akan diubah slot waktunya.`);
            if (delRows) lines.push(`${delRows} baris jadwal akan DIHAPUS.`);
            if (!window.confirm(`${lines.join('\n')}\n\nLanjutkan simpan?`)) return;
        }

        setSaving(true);
        try {
            const { error } = await supabase.rpc('save_piket_layout', {
                p_days: dayList,
                p_times: timeList,
                p_deleted_days: deletedDays,
                p_deleted_times: deletedTimes,
                p_user: userEmail || null,
            });
            if (error) throw error;
            await onSaved();
            onClose();
        } catch (e) {
            console.error('Error saving piket layout:', e);
            setErrors([`Gagal menyimpan: ${e.message || e}`]);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="pne-overlay" role="dialog" aria-modal="true" aria-label="Atur hari dan waktu piket">
            <div className="pne-modal pne-modal--narrow">
                <header className="pne-header">
                    <div>
                        <h2 className="pne-title">Atur Hari &amp; Waktu</h2>
                        <p className="pne-sub">
                            Berlaku untuk semua tabel jadwal piket. Slot waktu harus sama persis dengan jam kelas
                            (format HH:MM-HH:MM), karena reminder Slack mencocokkannya apa adanya.
                        </p>
                    </div>
                    <button type="button" className="cl-btn cl-btn--ghost" onClick={onClose} aria-label="Tutup">
                        <X size={18} aria-hidden="true" />
                    </button>
                </header>

                <div className="pne-body">
                    <section className="pne-group">
                        <h3 className="pne-section-title">Hari</h3>
                        <div className="pne-days">
                            {dayOptions.map((d) => (
                                <Checkbox key={d} checked={days.has(d)} onChange={(checked) => toggleDay(d, checked)}>{d}</Checkbox>
                            ))}
                        </div>
                    </section>

                    <section className="pne-group">
                        <h3 className="pne-section-title">Slot waktu</h3>
                        <div className="pne-tables">
                            {times.map((t, ti) => (
                                <div key={t.id} className="pne-time-row">
                                    <input
                                        className="cl-input"
                                        value={t.value}
                                        aria-label="Slot waktu"
                                        placeholder="16:00-17:00"
                                        aria-invalid={norm(t.value) !== '' && !/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(norm(t.value))}
                                        onChange={(e) => setTimes((ts) => ts.map((x) => (x.id === t.id ? { ...x, value: e.target.value } : x)))}
                                    />
                                    <div className="pne-actions">
                                        <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm" disabled={ti === 0}
                                            onClick={() => moveTime(ti, -1)} aria-label={`Pindah slot ${t.value} ke atas`}>
                                            <ArrowUp size={14} aria-hidden="true" />
                                        </button>
                                        <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm" disabled={ti === times.length - 1}
                                            onClick={() => moveTime(ti, 1)} aria-label={`Pindah slot ${t.value} ke bawah`}>
                                            <ArrowDown size={14} aria-hidden="true" />
                                        </button>
                                        <button type="button" className="cl-btn cl-btn--destructive-soft cl-btn--sm"
                                            onClick={() => removeTime(t)} aria-label={`Hapus slot ${t.value}`}>
                                            <Trash2 size={14} aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                            <div className="pne-time-tools">
                                <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm"
                                    onClick={() => setTimes((ts) => [...ts, { id: nextId(), value: '', orig: null }])}>
                                    <Plus size={14} aria-hidden="true" /> Tambah slot waktu
                                </button>
                                <button type="button" className="cl-btn cl-btn--ghost cl-btn--sm" onClick={sortTimes}>
                                    <ArrowDownUp size={14} aria-hidden="true" /> Urutkan berdasarkan jam
                                </button>
                            </div>
                        </div>
                    </section>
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

export default PiketLayoutEditor;
