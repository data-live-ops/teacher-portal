import React, { useState, useMemo } from 'react';
import { X, FlaskConical, Search, Send, Trash2, CheckCircle, AlertCircle } from 'lucide-react';
import Select from './Select';
import Checkbox from './Checkbox';
import { supabase } from '../lib/supabaseClient.mjs';

// Baris yang dibuat panel ini ditandai dengan slack_ts berawalan ini, sehingga bisa
// dibedakan dari emergency asli dari bot Slack dan dibersihkan sekali klik.
export const TEST_SLACK_TS_PREFIX = 'test-';
const DEFAULT_REASON = 'Simulasi emergency (pengujian)';
const CHANNELS_STORAGE_KEY = 'tm_emergency_sim_slack_channels';

const loadSavedChannels = () => {
    try {
        const saved = JSON.parse(localStorage.getItem(CHANNELS_STORAGE_KEY));
        if (Array.isArray(saved) && saved.length === 2) return saved.map(String);
    } catch (e) { /* abaikan: pakai default */ }
    return ['', ''];
};

const formatTime = (iso) =>
    new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

/**
 * Panel uji coba: masukkan Slack ID guru → pilih kelasnya hari ini → kirim emergency
 * seolah-olah guru itu yang mengajukan lewat Slack. Menulis baris yang sama dengan bot
 * Slack ke `emergency_replacements`, sehingga realtime, alarm, dan tab bereaksi persis
 * seperti emergency asli.
 */
const EmergencySimulator = ({ classes, userEmail, onClose }) => {
    const [slackId, setSlackId] = useState('');
    const [teacher, setTeacher] = useState(null); // { email, slack_id }
    const [selectedClassId, setSelectedClassId] = useState('');
    const [reason, setReason] = useState(DEFAULT_REASON);
    const [sendToSlack, setSendToSlack] = useState(false);
    const [channels, setChannels] = useState(loadSavedChannels); // 2 channel ID Slack
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null); // { type: 'success' | 'error', text }

    // Semua kelas hari ini milik guru tersebut, urut waktu mulai
    const teacherClasses = useMemo(() => {
        if (!teacher) return [];
        const email = teacher.email.toLowerCase();
        return classes
            .filter(c => (c.teacher_email || '').toLowerCase() === email)
            .sort((a, b) => new Date(a.class_start_time) - new Date(b.class_start_time));
    }, [teacher, classes]);

    const isRunning = (c) => {
        const now = Date.now();
        return new Date(c.class_start_time) <= now && now <= new Date(c.class_end_time);
    };

    const selectedClass = teacherClasses.find(c => c.live_class_id === selectedClassId) || null;

    const handleLookup = async () => {
        const id = slackId.trim();
        if (!id) return;
        setBusy(true);
        setMessage(null);
        setTeacher(null);
        setSelectedClassId('');
        try {
            const { data, error } = await supabase
                .from('avatars')
                .select('email, slack_id')
                .eq('slack_id', id)
                .limit(1);

            if (error) throw error;
            if (!data || data.length === 0) {
                setMessage({ type: 'error', text: `Slack ID "${id}" tidak ditemukan di tabel avatars.` });
                return;
            }

            const found = data[0];
            setTeacher(found);

            const mine = classes.filter(
                c => (c.teacher_email || '').toLowerCase() === found.email.toLowerCase()
            );
            if (mine.length === 0) {
                setMessage({ type: 'error', text: `${found.email} tidak punya kelas hari ini.` });
                return;
            }
            const running = mine.find(isRunning);
            setSelectedClassId((running || mine[0]).live_class_id);
            if (!running) {
                setMessage({
                    type: 'error',
                    text: 'Guru ini tidak punya kelas yang sedang berjalan sekarang. Pilih kelas lain di bawah bila tetap ingin menguji.',
                });
            }
        } catch (err) {
            console.error('Lookup Slack ID gagal:', err);
            setMessage({ type: 'error', text: `Gagal mencari Slack ID: ${err.message || err}` });
        } finally {
            setBusy(false);
        }
    };

    // Kirim pesan Slack lewat edge function (token bot tidak boleh ada di browser).
    // Gagal di sini tidak membatalkan emergency yang sudah masuk ke database.
    const sendSlackNotification = async (emergencyId, channelIds) => {
        const { data, error } = await supabase.functions.invoke('emergency-slack-sim', {
            body: { emergency_id: emergencyId, channels: channelIds },
        });
        let errText = error ? error.message : (data && data.ok === false && !data.results ? data.error : null);
        if (error?.context?.json) {
            try { errText = (await error.context.json()).error || errText; } catch (e) { /* abaikan */ }
        }
        if (errText) return { ok: false, text: `Slack gagal: ${errText}` };

        const failed = (data.results || []).filter(r => !r.ok);
        if (failed.length === 0) return { ok: true, text: `Slack terkirim ke ${data.results.length} channel.` };
        return {
            ok: false,
            text: `Slack gagal di ${failed.map(r => `${r.channel} (${r.error})`).join(', ')}.`,
        };
    };

    const handleSend = async () => {
        if (!selectedClass) return;
        setBusy(true);
        setMessage(null);
        try {
            // Portal hanya menampung satu emergency pending per kelas (dipetakan per live_class_id),
            // jadi tolak kalau sudah ada supaya tidak saling menimpa tanpa disadari.
            const { data: existing, error: existingError } = await supabase
                .from('emergency_replacements')
                .select('id')
                .eq('live_class_id', selectedClass.live_class_id)
                .eq('status', 'pending')
                .limit(1);
            if (existingError) throw existingError;
            if (existing && existing.length > 0) {
                setMessage({ type: 'error', text: 'Kelas ini sudah punya emergency pending. Selesaikan atau bersihkan dulu.' });
                return;
            }

            const { data: inserted, error } = await supabase.from('emergency_replacements').insert({
                live_class_id: selectedClass.live_class_id,
                // Nama kolom mengikuti tabel asli (dicek langsung), bukan docs/SUPABASE_TABLES.sql
                session_topic: selectedClass.session_topic,
                slot_name: selectedClass.slot_name,
                class_subject: selectedClass.class_subject,
                class_grade: selectedClass.class_grade,
                class_start_time: selectedClass.class_start_time,
                class_end_time: selectedClass.class_end_time,
                teacher_name: selectedClass.teacher_name,
                teacher_email: selectedClass.teacher_email,
                teacher_phone: selectedClass.teacher_phone,
                reason: reason.trim() || DEFAULT_REASON,
                requested_by_email: userEmail,
                requested_by_name: `[TEST] ${selectedClass.teacher_name}`,
                status: 'pending',
                escalated: false,
                slack_ts: `${TEST_SLACK_TS_PREFIX}${Date.now()}`,
            }).select('id').single();
            if (error) throw error;

            const baseText = `Emergency terkirim untuk ${selectedClass.teacher_name} (${selectedClass.slot_name}). Cek baris kelasnya di tabel.`;
            const channelIds = channels.map(c => c.trim()).filter(Boolean);

            if (!sendToSlack || channelIds.length === 0) {
                setMessage({ type: 'success', text: baseText });
                return;
            }

            localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(channels.map(c => c.trim())));
            const slackResult = await sendSlackNotification(inserted.id, channelIds);
            setMessage({
                type: slackResult.ok ? 'success' : 'error',
                text: `${baseText} ${slackResult.text}`,
            });
        } catch (err) {
            console.error('Kirim emergency test gagal:', err);
            setMessage({ type: 'error', text: `Gagal mengirim: ${err.message || err}` });
        } finally {
            setBusy(false);
        }
    };

    const handleCleanup = async () => {
        if (!window.confirm('Hapus semua emergency hasil simulasi (slack_ts berawalan "test-")? Emergency asli dari Slack tidak tersentuh.')) return;
        setBusy(true);
        setMessage(null);
        try {
            // Batalkan dulu yang masih pending: event UPDATE membawa live_class_id sehingga
            // portal langsung melepas emergency itu. Event DELETE saja tidak cukup karena
            // payload.old hanya berisi primary key.
            const { error: cancelError } = await supabase
                .from('emergency_replacements')
                .update({ status: 'cancelled' })
                .like('slack_ts', `${TEST_SLACK_TS_PREFIX}%`)
                .eq('status', 'pending');
            if (cancelError) throw cancelError;

            const { error: deleteError } = await supabase
                .from('emergency_replacements')
                .delete()
                .like('slack_ts', `${TEST_SLACK_TS_PREFIX}%`);
            if (deleteError) throw deleteError;

            setMessage({ type: 'success', text: 'Data simulasi dibersihkan.' });
        } catch (err) {
            console.error('Bersihkan data test gagal:', err);
            setMessage({ type: 'error', text: `Gagal membersihkan: ${err.message || err}` });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="tm-modal-overlay" onClick={onClose}>
            <div className="tm-modal" role="dialog" aria-label="Simulasi emergency" onClick={e => e.stopPropagation()}>
                <div className="tm-modal-header">
                    <h3>
                        <FlaskConical size={20} aria-hidden="true" />
                        Simulasi Emergency
                    </h3>
                    <button type="button" className="tm-modal-close" onClick={onClose} aria-label="Tutup">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className="tm-modal-body">
                    <div className="cl-infobox cl-infobox--information tm-sim-note">
                        Membuat emergency seolah diajukan guru target lewat Slack. Muncul di semua PIC yang sedang
                        membuka halaman ini, lengkap dengan alarm. Tidak menguji jalur Slack → bot.
                    </div>

                    <div className="tm-form-group">
                        <label htmlFor="tm-sim-slack-id">Slack ID guru</label>
                        <div className="tm-sim-row">
                            <input
                                id="tm-sim-slack-id"
                                className="cl-input tm-sim-input"
                                type="text"
                                placeholder="mis. U01ABCDEFGH"
                                value={slackId}
                                onChange={e => setSlackId(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') handleLookup(); }}
                                autoComplete="off"
                            />
                            <button
                                type="button"
                                className="cl-btn cl-btn--secondary"
                                onClick={handleLookup}
                                disabled={busy || !slackId.trim()}
                            >
                                <Search size={14} aria-hidden="true" />
                                Cari
                            </button>
                        </div>
                    </div>

                    {teacher && teacherClasses.length > 0 && (
                        <>
                            <div className="tm-form-group">
                                <label>Kelas ({teacher.email})</label>
                                <Select
                                    aria-label="Pilih kelas"
                                    value={selectedClassId}
                                    onChange={e => setSelectedClassId(e.target.value)}
                                >
                                    {teacherClasses.map(c => (
                                        <option key={c.live_class_id} value={c.live_class_id}>
                                            {`${formatTime(c.class_start_time)}–${formatTime(c.class_end_time)} · ${c.slot_name || c.session_topic}${isRunning(c) ? ' · sedang berjalan' : ''}`}
                                        </option>
                                    ))}
                                </Select>
                            </div>

                            {selectedClass && (
                                <div className="tm-modal-info">
                                    <p><strong>Guru:</strong> {selectedClass.teacher_name}</p>
                                    <p><strong>Topic:</strong> {selectedClass.session_topic}</p>
                                    <p><strong>Grade:</strong> {selectedClass.class_grade} | <strong>Subject:</strong> {selectedClass.class_subject}</p>
                                    <p><strong>Status sekarang:</strong> {selectedClass.status}</p>
                                </div>
                            )}

                            <div className="tm-form-group">
                                <label htmlFor="tm-sim-reason">Alasan</label>
                                <textarea
                                    id="tm-sim-reason"
                                    rows={2}
                                    value={reason}
                                    onChange={e => setReason(e.target.value)}
                                />
                            </div>
                            <div className="tm-form-group">
                                <Checkbox checked={sendToSlack} onChange={setSendToSlack}>
                                    Kirim juga notifikasi ke Slack
                                </Checkbox>
                                {sendToSlack && (
                                    <>
                                        {channels.map((value, i) => (
                                            <input
                                                key={i}
                                                className="cl-input tm-sim-channel"
                                                type="text"
                                                aria-label={`Channel ID Slack ${i + 1}`}
                                                placeholder={`Channel ID ${i + 1} (mis. C01ABCDEFGH)`}
                                                value={value}
                                                onChange={e => setChannels(prev => prev.map((c, j) => (j === i ? e.target.value : c)))}
                                                autoComplete="off"
                                            />
                                        ))}
                                        <div className="cl-helper">
                                            Kosongkan yang tidak dipakai. Bot Slack harus sudah di-invite ke channel itu.
                                            Pesan berlabel [TEST] dan tidak me-mention siapa pun.
                                        </div>
                                    </>
                                )}
                            </div>

                        </>
                    )}

                    {message && (
                        <div
                            className={`cl-infobox cl-infobox--${message.type === 'success' ? 'success' : 'error'} tm-sim-note`}
                            role="status"
                        >
                            {message.type === 'success'
                                ? <CheckCircle size={16} aria-hidden="true" />
                                : <AlertCircle size={16} aria-hidden="true" />}
                            <span>{message.text}</span>
                        </div>
                    )}
                </div>

                <div className="tm-modal-footer tm-sim-footer">
                    <button
                        type="button"
                        className="cl-btn cl-btn--destructive-soft"
                        onClick={handleCleanup}
                        disabled={busy}
                    >
                        <Trash2 size={14} aria-hidden="true" />
                        Bersihkan data test
                    </button>
                    <button
                        type="button"
                        className="cl-btn cl-btn--primary"
                        onClick={handleSend}
                        disabled={busy || !selectedClass}
                    >
                        <Send size={14} aria-hidden="true" />
                        Kirim emergency
                    </button>
                </div>
            </div>
        </div>
    );
};

export default EmergencySimulator;
