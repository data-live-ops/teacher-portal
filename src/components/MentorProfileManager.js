import React, { useState, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient.mjs';

const BUCKET = 'mentor-photos';
const MAX_SIZE = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DEFAULT_PHOTO = 'https://media.sessions.colearn.id/assets/other/images/2025-07-04T13:46:28.685Z-partner asset-coco 3.png';

/**
 * Edit-only modal to rename mentors and set a custom photo.
 * Props:
 *  - mentors: [{ email, name, defaultLabel, defaultPhoto }]
 *  - overrides: { [email]: { display_name, photo_url } }
 *  - editorEmail: string
 *  - onClose(): void
 *  - onSaved(email, override | null): void   (null = override removed)
 */
const MentorProfileManager = ({ mentors, overrides, editorEmail, onClose, onSaved }) => {
    const [query, setQuery] = useState('');
    const [editingEmail, setEditingEmail] = useState(null);
    const [nameDraft, setNameDraft] = useState('');
    const [savingEmail, setSavingEmail] = useState(null);
    const [message, setMessage] = useState(null);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return mentors;
        return mentors.filter(m =>
            m.name.toLowerCase().includes(q) ||
            m.email.toLowerCase().includes(q) ||
            (overrides[m.email]?.display_name || '').toLowerCase().includes(q)
        );
    }, [mentors, overrides, query]);

    const showMessage = (type, text) => {
        setMessage({ type, text });
        setTimeout(() => setMessage(null), 3500);
    };

    // Upsert one field; delete the row entirely when both fields end up empty.
    const persist = async (email, patch) => {
        const current = overrides[email] || {};
        const next = {
            display_name: current.display_name ?? null,
            photo_url: current.photo_url ?? null,
            ...patch
        };

        if (!next.display_name && !next.photo_url) {
            const { error } = await supabase
                .from('mentor_profile_overrides')
                .delete()
                .eq('email', email);
            if (error) throw error;
            onSaved(email, null);
            return;
        }

        const row = {
            email,
            display_name: next.display_name,
            photo_url: next.photo_url,
            updated_by: editorEmail,
            updated_at: new Date().toISOString()
        };
        const { error } = await supabase
            .from('mentor_profile_overrides')
            .upsert(row, { onConflict: 'email' });
        if (error) throw error;
        onSaved(email, row);
    };

    const startEdit = (mentor) => {
        setEditingEmail(mentor.email);
        setNameDraft(overrides[mentor.email]?.display_name || '');
    };

    const saveName = async (mentor) => {
        const trimmed = nameDraft.trim();
        if (trimmed.length > 30) {
            showMessage('error', 'Nama maksimal 30 karakter');
            return;
        }
        setSavingEmail(mentor.email);
        try {
            await persist(mentor.email, { display_name: trimmed || null });
            setEditingEmail(null);
            showMessage('success', trimmed ? 'Nama tersimpan' : 'Nama dikembalikan ke default');
        } catch (e) {
            console.error('Error saving mentor name:', e);
            showMessage('error', `Gagal menyimpan: ${e.message}`);
        } finally {
            setSavingEmail(null);
        }
    };

    const uploadPhoto = async (mentor, file) => {
        if (!file) return;
        if (!ALLOWED_TYPES.includes(file.type)) {
            showMessage('error', 'Format harus JPG, PNG, atau WebP');
            return;
        }
        if (file.size > MAX_SIZE) {
            showMessage('error', 'Ukuran foto maksimal 2MB');
            return;
        }

        setSavingEmail(mentor.email);
        try {
            const ext = file.name.split('.').pop().toLowerCase();
            const safeEmail = mentor.email.replace(/[^a-z0-9]/gi, '_');
            // Unique name per upload so CDN/browser caches never serve a stale photo.
            const filePath = `${safeEmail}-${Date.now()}.${ext}`;

            const { error: uploadError } = await supabase.storage
                .from(BUCKET)
                .upload(filePath, file, { contentType: file.type });
            if (uploadError) throw uploadError;

            const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(filePath);

            const oldUrl = overrides[mentor.email]?.photo_url;
            await persist(mentor.email, { photo_url: publicUrl });
            await removeStoredPhoto(oldUrl);
            showMessage('success', 'Foto tersimpan');
        } catch (e) {
            console.error('Error uploading mentor photo:', e);
            showMessage('error', `Gagal upload: ${e.message}`);
        } finally {
            setSavingEmail(null);
        }
    };

    // Best-effort cleanup of an old file in our bucket (ignores foreign URLs).
    const removeStoredPhoto = async (url) => {
        if (!url || !url.includes(`${BUCKET}/`)) return;
        const path = decodeURIComponent(url.split(`${BUCKET}/`)[1].split('?')[0]);
        if (path) await supabase.storage.from(BUCKET).remove([path]);
    };

    const resetPhoto = async (mentor) => {
        setSavingEmail(mentor.email);
        try {
            const oldUrl = overrides[mentor.email]?.photo_url;
            await persist(mentor.email, { photo_url: null });
            await removeStoredPhoto(oldUrl);
            showMessage('success', 'Foto dikembalikan ke default');
        } catch (e) {
            showMessage('error', `Gagal reset: ${e.message}`);
        } finally {
            setSavingEmail(null);
        }
    };

    return (
        <div className="mentor-manager-overlay" onMouseDown={onClose}>
            <div className="mentor-manager" onMouseDown={(e) => e.stopPropagation()}>
                <div className="mentor-manager-header">
                    <h2>Manage Mentors</h2>
                    <button className="mentor-manager-close" onClick={onClose} aria-label="Close">×</button>
                </div>

                <input
                    type="text"
                    className="mentor-manager-search"
                    placeholder="Search mentor..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />

                {message && (
                    <div className={`mentor-manager-message ${message.type}`}>{message.text}</div>
                )}

                <div className="mentor-manager-list">
                    {filtered.length === 0 && (
                        <div className="mentor-manager-empty">Tidak ada mentor ditemukan</div>
                    )}
                    {filtered.map(mentor => {
                        const override = overrides[mentor.email];
                        const busy = savingEmail === mentor.email;
                        const isEditing = editingEmail === mentor.email;
                        const photo = override?.photo_url || mentor.defaultPhoto || DEFAULT_PHOTO;
                        const shownName = override?.display_name || mentor.defaultLabel;

                        return (
                            <div key={mentor.email} className="mentor-row">
                                <img
                                    className="mentor-row-photo"
                                    src={photo}
                                    alt={shownName}
                                    onError={e => { e.target.src = DEFAULT_PHOTO; }}
                                />
                                <div className="mentor-row-info">
                                    <div className="mentor-row-fullname">{mentor.name}</div>
                                    {isEditing ? (
                                        <div className="mentor-row-edit">
                                            <input
                                                type="text"
                                                value={nameDraft}
                                                maxLength={30}
                                                placeholder={mentor.defaultLabel}
                                                onChange={(e) => setNameDraft(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') saveName(mentor);
                                                    if (e.key === 'Escape') setEditingEmail(null);
                                                }}
                                                autoFocus
                                            />
                                            <button disabled={busy} onClick={() => saveName(mentor)}>Save</button>
                                            <button disabled={busy} onClick={() => setEditingEmail(null)}>Cancel</button>
                                        </div>
                                    ) : (
                                        <div className="mentor-row-display">
                                            Tampil sebagai: <strong>{shownName}</strong>
                                            {override?.display_name && <span className="mentor-row-tag">custom</span>}
                                        </div>
                                    )}
                                </div>
                                <div className="mentor-row-actions">
                                    <button disabled={busy || isEditing} onClick={() => startEdit(mentor)}>Rename</button>
                                    <label className={`mentor-upload-btn ${busy ? 'disabled' : ''}`}>
                                        {busy ? 'Saving...' : 'Upload foto'}
                                        <input
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            disabled={busy}
                                            onChange={(e) => {
                                                uploadPhoto(mentor, e.target.files?.[0]);
                                                e.target.value = '';
                                            }}
                                        />
                                    </label>
                                    {override?.photo_url && (
                                        <button disabled={busy} onClick={() => resetPhoto(mentor)}>Reset foto</button>
                                    )}
                                    {override?.display_name && !isEditing && (
                                        <button
                                            disabled={busy}
                                            onClick={async () => {
                                                setSavingEmail(mentor.email);
                                                try {
                                                    await persist(mentor.email, { display_name: null });
                                                    showMessage('success', 'Nama dikembalikan ke default');
                                                } catch (e) {
                                                    showMessage('error', `Gagal reset: ${e.message}`);
                                                } finally {
                                                    setSavingEmail(null);
                                                }
                                            }}
                                        >
                                            Reset nama
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default MentorProfileManager;
