import React, { useState, useEffect, useMemo, useRef } from 'react';
import TabBar from './TabBar';
import { createPortal } from 'react-dom';
import Navbar from './Navbar';
import PICSelector from './PICSelector';
import { toWaLink } from '../utils/phone';
import { supabase } from '../lib/supabaseClient.mjs';
import { ExternalLink, AlertTriangle, Users, X, Phone, LogOut, Eye, CheckCircle, Loader, MessageSquare, Pencil, MessageCircle, Send, Copy, Check } from 'lucide-react';
import '../styles/TeacherMonitoring.css';

// Helper function to get local date in YYYY-MM-DD format
const getLocalDateString = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const AUDIO_URLS = {
    left: 'https://vqhaeqcorxsizfiswphs.supabase.co/storage/v1/object/public/live_class/teacher_just_left.wav',
    notStarted: 'https://vqhaeqcorxsizfiswphs.supabase.co/storage/v1/object/public/live_class/class_not_started.mp3',
    emergency: 'https://vqhaeqcorxsizfiswphs.supabase.co/storage/v1/object/public/live_class/emerhency.wav',
    chat: 'https://vqhaeqcorxsizfiswphs.supabase.co/storage/v1/object/public/live_class/live_chat_portal.mp3',
};

// Status tabs configuration
const TABS = [
    { key: 'need_replacement', label: 'Need Replacement', color: '#7F1BFF', bgColor: '#F7F0FF', icon: '🚨' },
    { key: 'not_started', label: 'Class Not Started', color: '#E02954', bgColor: '#FFC4D5' },
    { key: 'left', label: 'Left', color: '#E8641F', bgColor: '#FFFBE9' },
    { key: 'ongoing', label: 'Ongoing Classes', color: '#00B282', bgColor: '#C4FDD8' },
    { key: 'past', label: 'Past', color: '#72839E', bgColor: '#F3FAFF' },
];

// Helper function to parse class time string (e.g., "16:00-17:00") to start/end Date objects
const parseClassTime = (classDate, timeString) => {
    const [startTime, endTime] = timeString.split('-');
    const [startHour, startMin] = startTime.split(':').map(Number);
    const [endHour, endMin] = endTime.split(':').map(Number);

    const start = new Date(classDate);
    start.setHours(startHour, startMin, 0, 0);

    const end = new Date(classDate);
    end.setHours(endHour, endMin, 0, 0);

    return { start, end };
};

// Calculate teacher status from zoom events
// Helper to extract user_id from event payload (unique per connection/device)
const getUserIdFromPayload = (event) => {
    try {
        const payload = typeof event.payload === 'string' ? JSON.parse(event.payload) : event.payload;
        return payload?.payload?.object?.participant?.user_id || null;
    } catch {
        return null;
    }
};

const calculateStatusFromEvents = (scheduleId, teacherEmail, zoomEvents, classEndTime) => {
    const classEvents = zoomEvents.filter(e => e.live_class_id === scheduleId);

    // 1. Check meeting.started
    const meetingStarted = classEvents.find(e => e.event_name === 'meeting.started');
    if (!meetingStarted) {
        return { status: 'not_started', joining_time: null, rejoined_after_left: false };
    }

    // 2. Get all join and left events for teacher (by email)
    const teacherJoinEvents = classEvents
        .filter(e => e.event_name === 'meeting.participant_joined' && e.participant_email === teacherEmail);

    const teacherLeftEvents = classEvents
        .filter(e => e.event_name === 'meeting.participant_left' && e.participant_email === teacherEmail);

    if (teacherJoinEvents.length === 0) {
        return { status: 'joining', joining_time: meetingStarted.event_timestamp, rejoined_after_left: false };
    }

    // 3. Track sessions by user_id (handles multiple connections from same email)
    const sessions = {}; // { user_id: { joinTime, leftTime } }

    for (const joinEvent of teacherJoinEvents) {
        const userId = getUserIdFromPayload(joinEvent);
        const key = userId || `join-${joinEvent.event_timestamp}`;

        if (!sessions[key]) {
            sessions[key] = { joinTime: null, leftTime: null };
        }
        const joinTime = new Date(joinEvent.event_timestamp);
        if (!sessions[key].joinTime || joinTime > new Date(sessions[key].joinTime)) {
            sessions[key].joinTime = joinEvent.event_timestamp;
        }
    }

    for (const leftEvent of teacherLeftEvents) {
        const userId = getUserIdFromPayload(leftEvent);
        const key = userId || `left-${leftEvent.event_timestamp}`;

        if (sessions[key]) {
            const leftTime = new Date(leftEvent.event_timestamp);
            if (!sessions[key].leftTime || leftTime > new Date(sessions[key].leftTime)) {
                sessions[key].leftTime = leftEvent.event_timestamp;
            }
        }
    }

    // 4. Analyze all sessions
    const endTime = new Date(classEndTime);
    let hasActiveSession = false;
    let latestJoinTime = null;
    let hadLeftDuringClass = false;

    for (const key in sessions) {
        const session = sessions[key];
        const joinTime = session.joinTime ? new Date(session.joinTime) : null;
        const leftTime = session.leftTime ? new Date(session.leftTime) : null;

        if (joinTime) {
            // Track latest join time across all sessions
            if (!latestJoinTime || joinTime > latestJoinTime) {
                latestJoinTime = joinTime;
            }

            // Check if this session is still active
            if (!leftTime) {
                // No left event for this session = still active
                hasActiveSession = true;
            } else if (leftTime < joinTime) {
                // Left before current join = teacher rejoined after leaving
                hasActiveSession = true;
                // Still mark as had left during class (this is the key fix!)
                if (leftTime < endTime) {
                    hadLeftDuringClass = true;
                }
            } else {
                // Session has ended - check if it was during class time
                if (leftTime < endTime) {
                    hadLeftDuringClass = true;
                }
            }
        }
    }

    // 5. Determine final status
    // If any session left during class, show in Left tab
    if (hadLeftDuringClass) {
        return {
            status: 'left',
            joining_time: latestJoinTime?.toISOString(),
            rejoined_after_left: hasActiveSession // true if any session is still connected
        };
    }

    // No left during class - check if currently connected
    if (hasActiveSession) {
        return {
            status: 'joined',
            joining_time: latestJoinTime?.toISOString(),
            rejoined_after_left: false
        };
    }

    // All sessions ended (but after class time = normal)
    return {
        status: 'joined',
        joining_time: latestJoinTime?.toISOString(),
        rejoined_after_left: false
    };
};

// Load today's classes from class_schedules
const loadTodayClasses = async (supabaseClient) => {
    const today = getLocalDateString();

    // Get active semester
    const { data: semester, error: semesterError } = await supabaseClient
        .from('semesters')
        .select('id')
        .eq('is_active', true)
        .single();

    if (semesterError || !semester) {
        console.error('Error loading active semester:', semesterError);
        return [];
    }

    const { data: classes, error: classError } = await supabaseClient
        .from('class_schedules')
        .select(`
            schedule_id,
            teacher_name,
            teacher_email,
            mentor_name,
            slot_name,
            subject,
            grade,
            time,
            class_date
        `)
        .eq('class_date', today)
        .eq('semester_id', semester.id)

    if (classError) {
        console.error('Error loading classes:', classError);
        return [];
    }

    if (!classes || classes.length === 0) {
        return [];
    }

    const scheduleIds = classes.map(c => c.schedule_id);
    const { data: sessions } = await supabaseClient
        .from('raw_sessions')
        .select('session_id, session_topic')
        .in('session_id', scheduleIds);

    // Load teacher phones from user_emails (if available)
    const teacherEmails = [...new Set(classes.map(c => c.teacher_email).filter(Boolean))];
    let phonesMap = {};
    let slackMap = {};
    let avatars = null;
    if (teacherEmails.length > 0) {
        const { data: avatarData, error: avatarError } = await supabaseClient
            .from('avatars')
            .select('email, phone_number, slack_id')
            .in('email', teacherEmails);

        if(avatarError || !avatarData ){
            console.error(`Error loading teacher avatars: ${avatarError}`)
        }
        avatars = avatarData;

        if (avatars) {
            phonesMap = Object.fromEntries(
                avatars.filter(a => a.phone_number).map(a => [a.email, a.phone_number])
            );
            slackMap = Object.fromEntries(
                avatars.filter(a => a.slack_id).map(a => [a.email, a.slack_id])
            );
        }
    }

    const sessionsMap = sessions ? Object.fromEntries(sessions.map(s => [s.session_id, s.session_topic])) : {};

    // Map to UI format
    return classes.map(cls => {
        const { start, end } = parseClassTime(cls.class_date, cls.time);

        return {
            ...cls,
            session_topic: sessionsMap[cls.schedule_id] || cls.slot_name,
            teacher_phone: phonesMap[cls.teacher_email] || null,
            teacher_slack_id: slackMap[cls.teacher_email] || null,
            class_start_time: start.toISOString(),
            class_end_time: end.toISOString(),
        };
    });
};

// Load zoom events for given schedule IDs
const loadZoomEvents = async (supabaseClient, scheduleIds) => {
    if (!scheduleIds || scheduleIds.length === 0) {
        return [];
    }

    const { data: events, error } = await supabaseClient
        .from('zoom_event_logs')
        .select('*')
        .in('live_class_id', scheduleIds)
        .order('event_timestamp', { ascending: true });

    if (error) {
        console.error('Error loading zoom events:', error);
        return [];
    }

    return events || [];
};

// Map class data to UI format with status
const mapToUIFormat = (classSchedule, status, joiningTime, rejoinedAfterLeft, emergencyMap) => {
    const emergency = emergencyMap[classSchedule.schedule_id];
    return {
        id: `class-${classSchedule.schedule_id}`,
        live_class_id: classSchedule.schedule_id,
        teacher_name: classSchedule.teacher_name,
        teacher_email: classSchedule.teacher_email,
        teacher_phone: classSchedule.teacher_phone,
        teacher_slack_id: classSchedule.teacher_slack_id, // sudah di-join dari tabel avatars di loadTodayClasses()
        mentor_name: classSchedule.mentor_name,
        slot_name: classSchedule.slot_name,
        session_topic: classSchedule.session_topic,
        class_subject: classSchedule.subject,
        class_grade: classSchedule.grade,
        class_time: classSchedule.time,
        class_start_time: classSchedule.class_start_time,
        class_end_time: classSchedule.class_end_time,
        zoom_link: classSchedule.zoom_link,
        status: status,
        joining_time: joiningTime,
        rejoined_after_left: rejoinedAfterLeft,
        has_slack_emergency: !!emergency,
        escalated: !!(emergency?.escalated),
        need_replacement: !!(emergency?.escalated),
        replacement_reason: emergency?.reason || null,
        replacement_requested_at: emergency?.requested_at || null,
        replacement_requested_by: emergency?.requested_by || null,
        slack_ts: emergency?.slack_ts || null,
    };
};

const TeacherMonitoring = ({ user, onLogout }) => {
    const [activeTab, setActiveTab] = useState('not_started');
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [lastRefresh, setLastRefresh] = useState(new Date());
    const [showPICSelector, setShowPICSelector] = useState(false);
    const [currentPIC, setCurrentPIC] = useState(null);
    const [activePICs, setActivePICs] = useState([]);
    const [checkingPIC, setCheckingPIC] = useState(true);

    // Modal states
    const [selectedClass, setSelectedClass] = useState(null);
    const [showPiketModal, setShowPiketModal] = useState(false);
    const [piketTeachers, setPiketTeachers] = useState([]);
    const [loadingPiket, setLoadingPiket] = useState(false);

    // Active visits state - to prevent double visits
    const [activeVisits, setActiveVisits] = useState({});
    const [visitingClass, setVisitingClass] = useState(null); // Currently claiming visit

    // Copy schedule_id feedback
    const [copiedScheduleId, setCopiedScheduleId] = useState(null);

    // Teacher contact popover (click-to-open, not hover)
    const [openContactId, setOpenContactId] = useState(null);
    const [contactPopoverPos, setContactPopoverPos] = useState(null);

    // Notes state
    const [classNotes, setClassNotes] = useState({});
    const [showNotesModal, setShowNotesModal] = useState(false);
    const [noteText, setNoteText] = useState('');

    // Chat state
    const [showChat, setShowChat] = useState(false);
    const [chatMessages, setChatMessages] = useState([]);
    const [chatInput, setChatInput] = useState('');
    const [chatUnread, setChatUnread] = useState(0);
    const chatBottomRef = useRef(null);
    const showChatRef = useRef(false);

    const userEmail = user?.email;
    const userName = user?.displayName || userEmail;

    const [sessionDate, setSessionDate] = useState(getLocalDateString());

    useEffect(() => {
        checkPICSession();
        loadActivePICs();
    }, [userEmail]);

    // Close teacher contact popover when clicking outside it, or on scroll/resize
    // - it's portal-rendered with a position snapshotted at open time, so it
    // would otherwise drift away from its trigger instead of following it.
    useEffect(() => {
        if (!openContactId) return;
        const handleOutsideClick = () => setOpenContactId(null);
        const handleScroll = () => setOpenContactId(null);
        document.addEventListener('click', handleOutsideClick);
        document.addEventListener('scroll', handleScroll, true);
        window.addEventListener('resize', handleScroll);
        return () => {
            document.removeEventListener('click', handleOutsideClick);
            document.removeEventListener('scroll', handleScroll, true);
            window.removeEventListener('resize', handleScroll);
        };
    }, [openContactId]);

    // Auto-check for date change every minute (session expiry)
    useEffect(() => {
        const checkDateChange = () => {
            const today = getLocalDateString();
            if (today !== sessionDate) {
                console.log('Date changed, session expired. Redirecting to PIC selector...');
                setSessionDate(today);
                setCurrentPIC(null);
                setShowPICSelector(true);
                loadActivePICs();
                // Reload classes for the new day — clears out yesterday's Past tab entries
                loadRealData();
            }
        };

        // Check every minute
        const interval = setInterval(checkDateChange, 60000);

        // Also check immediately on mount
        checkDateChange();

        return () => clearInterval(interval);
    }, [sessionDate]);

    // Load and subscribe to active visits (real-time)
    useEffect(() => {
        const today = getLocalDateString();

        // Load initial active visits
        const loadActiveVisits = async () => {
            const { data: visits, error } = await supabase
                .from('active_visits')
                .select('*')
                .eq('visit_date', today)
                .eq('is_active', true);

            if (!error && visits) {
                const visitsMap = {};
                visits.forEach(v => {
                    visitsMap[v.live_class_id] = {
                        pic_number: v.pic_number,
                        pic_name: v.pic_name,
                        visited_at: v.visited_at
                    };
                });
                setActiveVisits(visitsMap);
            }
        };

        loadActiveVisits();

        // Subscribe to real-time changes
        const subscription = supabase
            .channel('active_visits_changes')
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'active_visits',
                filter: `visit_date=eq.${today}`
            }, (payload) => {
                if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                    const visit = payload.new;
                    if (visit.is_active) {
                        setActiveVisits(prev => ({
                            ...prev,
                            [visit.live_class_id]: {
                                pic_number: visit.pic_number,
                                pic_name: visit.pic_name,
                                visited_at: visit.visited_at
                            }
                        }));
                    } else {
                        // Visit ended
                        setActiveVisits(prev => {
                            const updated = { ...prev };
                            delete updated[visit.live_class_id];
                            return updated;
                        });
                    }
                } else if (payload.eventType === 'DELETE') {
                    const visit = payload.old;
                    setActiveVisits(prev => {
                        const updated = { ...prev };
                        delete updated[visit.live_class_id];
                        return updated;
                    });
                }
            })
            .subscribe();

        return () => {
            subscription.unsubscribe();
        };
    }, []);

    // Load and subscribe to class notes (real-time)
    useEffect(() => {
        const today = getLocalDateString();

        // Load initial notes
        const loadClassNotes = async () => {
            const { data: notes, error } = await supabase
                .from('class_notes')
                .select('*')
                .eq('note_date', today);

            if (!error && notes) {
                const notesMap = {};
                notes.forEach(n => {
                    notesMap[n.live_class_id] = {
                        note_text: n.note_text,
                        created_by_name: n.created_by_name,
                        pic_number: n.pic_number,
                        created_at: n.created_at
                    };
                });
                setClassNotes(notesMap);
            }
        };

        loadClassNotes();

        // Subscribe to real-time changes
        const subscription = supabase
            .channel('class_notes_changes')
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'class_notes',
                filter: `note_date=eq.${today}`
            }, (payload) => {
                if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                    const note = payload.new;
                    setClassNotes(prev => ({
                        ...prev,
                        [note.live_class_id]: {
                            note_text: note.note_text,
                            created_by_name: note.created_by_name,
                            pic_number: note.pic_number,
                            created_at: note.created_at
                        }
                    }));
                } else if (payload.eventType === 'DELETE') {
                    const note = payload.old;
                    setClassNotes(prev => {
                        const updated = { ...prev };
                        delete updated[note.live_class_id];
                        return updated;
                    });
                }
            })
            .subscribe();

        return () => {
            subscription.unsubscribe();
        };
    }, []);

    // Chat: keep showChatRef in sync for use inside subscription callback
    useEffect(() => {
        showChatRef.current = showChat;
        if (showChat) setChatUnread(0);
    }, [showChat]);

    // Chat: auto-scroll to bottom when new messages arrive or panel opens
    useEffect(() => {
        if (showChat) {
            chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [chatMessages, showChat]);

    // Chat: load history + real-time subscription
    useEffect(() => {
        const today = getLocalDateString();

        const loadChatMessages = async () => {
            const { data, error } = await supabase
                .from('monitoring_chat')
                .select('*')
                .eq('session_date', today)
                .order('created_at', { ascending: true });
            if (!error && data) setChatMessages(data);
        };
        loadChatMessages();

        const subscription = supabase
            .channel('monitoring_chat_changes')
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'monitoring_chat',
                filter: `session_date=eq.${today}`,
            }, (payload) => {
                const incoming = payload.new;
                setChatMessages(prev => {
                    // Skip if already in list (own message added via optimistic update)
                    if (prev.some(m => m.id === incoming.id)) return prev;
                    return [...prev, incoming];
                });
                if (!showChatRef.current) {
                    setChatUnread(prev => prev + 1);
                    if (incoming.sender_email !== userEmail) playChatAlert();
                }
            })
            .subscribe();

        return () => supabase.removeChannel(subscription);
    }, []);

    // Real-time subscription to emergency_replacements (Slack emergencies)
    useEffect(() => {
        const subscription = supabase
            .channel('emergency_replacements_changes')
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'emergency_replacements',
            }, (payload) => {
                console.log('Emergency payload received:', payload.eventType, payload);
                if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                    const e = payload.new;
                    if (e.status === 'pending') {
                        emergencyMapRef.current[e.live_class_id] = {
                            reason: e.reason,
                            requested_by: e.requested_by_name,
                            requested_at: e.created_at,
                            escalated: e.escalated || false,
                            slack_ts: e.slack_ts || null,
                        };
                    } else {
                        delete emergencyMapRef.current[e.live_class_id];
                    }
                } else if (payload.eventType === 'DELETE') {
                    delete emergencyMapRef.current[payload.old.live_class_id];
                }

                const updatedData = recalculateStatuses(
                    classesRef.current,
                    zoomEventsRef.current,
                    emergencyMapRef.current
                );
                setData(updatedData);
                setLastRefresh(new Date());
            })
            .subscribe((status) => {
                console.log('Emergency replacements realtime status:', status);
            });

        return () => supabase.removeChannel(subscription);
    }, []);

    const checkPICSession = async () => {
        if (!userEmail) return;

        setCheckingPIC(true);
        try {
            const today = getLocalDateString();

            const { data: session, error } = await supabase
                .from('pic_sessions')
                .select('*')
                .eq('user_email', userEmail)
                .eq('session_date', today)
                .single();

            if (error && error.code !== 'PGRST116') {
                console.error('Error checking PIC session:', error);
            }

            if (session) {
                setCurrentPIC(session.pic_number);
                setShowPICSelector(false);
            } else {
                setShowPICSelector(true);
            }
        } catch (error) {
            console.error('Error:', error);
        } finally {
            setCheckingPIC(false);
        }
    };

    const loadActivePICs = async () => {
        try {
            const today = getLocalDateString();

            const { data: sessions, error } = await supabase
                .from('pic_sessions')
                .select('*')
                .eq('session_date', today)
                .order('pic_number', { ascending: true });

            if (error) {
                console.error('Error loading active PICs:', error);
                return;
            }

            setActivePICs(sessions || []);
        } catch (error) {
            console.error('Error:', error);
        }
    };

    const handlePICSelect = async (picNumber) => {
        if (!userEmail) return;

        // Observer (0) is not persisted — DB constraint only allows 1,2,3
        if (picNumber === 0) {
            setCurrentPIC(0);
            setShowPICSelector(false);
            return;
        }

        try {
            const today = getLocalDateString();

            const { error } = await supabase
                .from('pic_sessions')
                .upsert({
                    user_email: userEmail,
                    user_name: user?.displayName || userEmail,
                    pic_number: picNumber,
                    session_date: today,
                    joined_at: new Date().toISOString(),
                }, {
                    onConflict: 'user_email,session_date'
                });

            if (error) {
                console.error('Error saving PIC session:', error);
                return;
            }

            setCurrentPIC(picNumber);
            setShowPICSelector(false);
            loadActivePICs();
        } catch (error) {
            console.error('Error:', error);
        }
    };

    const handleEndPICSession = async () => {
        if (!userEmail) return;
        if (!window.confirm('Apakah Anda yakin ingin mengakhiri sesi PIC?')) return;

        // Observer has no DB row to delete
        if (currentPIC === 0) {
            setCurrentPIC(null);
            setShowPICSelector(true);
            return;
        }

        try {
            const today = getLocalDateString();

            const { error } = await supabase
                .from('pic_sessions')
                .delete()
                .eq('user_email', userEmail)
                .eq('session_date', today);

            if (error) {
                console.error('Error ending PIC session:', error);
                alert('Gagal mengakhiri sesi. Silakan coba lagi.');
                return;
            }

            setCurrentPIC(null);
            setShowPICSelector(true);
            loadActivePICs();
        } catch (error) {
            console.error('Error:', error);
            alert('Terjadi kesalahan. Silakan coba lagi.');
        }
    };

    const emergencyMapRef = useRef({});
    const classesRef = useRef([]);
    const zoomEventsRef = useRef([]);

    const leftClassIdsRef = useRef(null);
    const notStartedClassIdsRef = useRef(null);
    const dataRef = useRef([]);
    const notStartedAudioRef = useRef(null);
    const leftAudioRef = useRef(null);
    const emergencyAudioRef = useRef(null);
    const emergencyClassIdsRef = useRef(null);
    const pendingNotStartedPlayRef = useRef(false);

    // Alerts only sound once the user has an active PIC/Observer session — not while
    // the PIC selector is showing (or while the existing session is still being checked).
    const alertsEnabled = !checkingPIC && !showPICSelector && currentPIC !== null;
    const alertsEnabledRef = useRef(alertsEnabled);
    alertsEnabledRef.current = alertsEnabled;

    // When alerts get disabled (end session, midnight rollover), stop any sound in progress
    // and reset the "already alerted" baselines so re-entering behaves like a fresh start.
    useEffect(() => {
        if (alertsEnabled) return;
        [leftAudioRef, notStartedAudioRef, emergencyAudioRef].forEach(ref => {
            if (ref.current) {
                ref.current.onended = null;
                ref.current.pause();
                ref.current = null;
            }
        });
        leftClassIdsRef.current = null;
        notStartedClassIdsRef.current = null;
        emergencyClassIdsRef.current = null;
        pendingNotStartedPlayRef.current = false;
    }, [alertsEnabled]);

    // Preloaded audio instances — created once at mount so files are buffered before any event fires
    const preloadedLeftRef = useRef(null);
    const preloadedNotStartedRef = useRef(null);
    const preloadedEmergencyRef = useRef(null);
    const preloadedChatRef = useRef(null);
    const chatAudioRef = useRef(null);

    useEffect(() => {
        const preload = (url) => {
            const a = new Audio(url);
            a.preload = 'auto';
            a.load();
            return a;
        };
        preloadedLeftRef.current = preload(AUDIO_URLS.left);
        preloadedNotStartedRef.current = preload(AUDIO_URLS.notStarted);
        preloadedEmergencyRef.current = preload(AUDIO_URLS.emergency);
        preloadedChatRef.current = preload(AUDIO_URLS.chat);
    }, []);

    const playLeftAlertNTimes = (remaining) => {
        if (!alertsEnabledRef.current) return;
        if (remaining <= 0) return;
        if (leftAudioRef.current !== null) return;

        try {
            const audio = preloadedLeftRef.current || new Audio(AUDIO_URLS.left);
            audio.volume = 1.0;
            audio.currentTime = 0;
            leftAudioRef.current = audio;
            audio.onended = () => {
                leftAudioRef.current = null;
                playLeftAlertNTimes(remaining - 1);
            };
            audio.onerror = () => { leftAudioRef.current = null; };
            audio.play().catch(e => {
                leftAudioRef.current = null;
                console.warn('Could not play left alert sound:', e);
            });
        } catch (e) {
            leftAudioRef.current = null;
            console.warn('Could not play left alert sound:', e);
        }
    };

    const playNotStartedAlert = () => {
        if (!alertsEnabledRef.current) return;
        if (notStartedAudioRef.current !== null) return;

        try {
            const audio = preloadedNotStartedRef.current || new Audio(AUDIO_URLS.notStarted);
            audio.volume = 1.0;
            audio.currentTime = 0;
            notStartedAudioRef.current = audio;
            audio.onended = () => { notStartedAudioRef.current = null; };
            audio.onerror = () => { notStartedAudioRef.current = null; };
            audio.play().catch(e => {
                notStartedAudioRef.current = null;
                if (e.name === 'NotAllowedError' && alertsEnabledRef.current) {
                    pendingNotStartedPlayRef.current = true;
                }
                console.warn('Could not play not_started alert sound:', e);
            });
        } catch (e) {
            notStartedAudioRef.current = null;
            console.warn('Could not play not_started alert sound:', e);
        }
    };

    const playEmergencyAlert = () => {
        if (!alertsEnabledRef.current) return;
        if (emergencyAudioRef.current !== null) return;

        try {
            const audio = preloadedEmergencyRef.current || new Audio(AUDIO_URLS.emergency);
            audio.volume = 1.0;
            audio.currentTime = 0;
            emergencyAudioRef.current = audio;
            audio.onended = () => { emergencyAudioRef.current = null; };
            audio.onerror = () => { emergencyAudioRef.current = null; };
            audio.play().catch(e => {
                emergencyAudioRef.current = null;
                console.warn('Could not play emergency alert sound:', e);
            });
        } catch (e) {
            emergencyAudioRef.current = null;
            console.warn('Could not play emergency alert sound:', e);
        }
    };

    const playChatAlert = () => {
        if (!alertsEnabledRef.current) return;
        if (chatAudioRef.current !== null) return;

        try {
            const audio = preloadedChatRef.current || new Audio(AUDIO_URLS.chat);
            audio.volume = 1.0;
            audio.currentTime = 0;
            chatAudioRef.current = audio;
            audio.onended = () => { chatAudioRef.current = null; };
            audio.onerror = () => { chatAudioRef.current = null; };
            audio.play().catch(e => {
                chatAudioRef.current = null;
                console.warn('Could not play chat alert sound:', e);
            });
        } catch (e) {
            chatAudioRef.current = null;
            console.warn('Could not play chat alert sound:', e);
        }
    };

    // Function to recalculate all statuses from current zoom events
    const recalculateStatuses = (classes, zoomEvents, emergencyMap) => {
        return classes.map(cls => {
            const { status, joining_time, rejoined_after_left } = calculateStatusFromEvents(
                cls.schedule_id,
                cls.teacher_email,
                zoomEvents,
                cls.class_end_time
            );
            return mapToUIFormat(cls, status, joining_time, rejoined_after_left, emergencyMap);
        });
    };

    // Load (or reload, e.g. on day change) today's classes + emergencies + zoom events
    const loadRealData = async () => {
        setLoading(true);
        try {
            // 1. Load today's classes
            const classes = await loadTodayClasses(supabase);
            classesRef.current = classes;

            if (classes.length === 0) {
                setData([]);
                setLoading(false);
                setLastRefresh(new Date());
                return;
            }

            // 2. Fetch pending emergencies
            const { data: emergencies, error: emergencyError } = await supabase
                .from('emergency_replacements')
                .select('live_class_id, reason, requested_by_name, created_at, escalated, slack_ts')
                .eq('status', 'pending');

            const emergencyMap = {};
            if (!emergencyError && emergencies) {
                emergencies.forEach(e => {
                    emergencyMap[e.live_class_id] = {
                        reason: e.reason,
                        requested_by: e.requested_by_name,
                        requested_at: e.created_at,
                        escalated: e.escalated || false,
                        slack_ts: e.slack_ts || null,
                    };
                });
            }
            emergencyMapRef.current = emergencyMap;

            // 3. Load zoom events for today's classes
            const scheduleIds = classes.map(c => c.schedule_id);
            const zoomEvents = await loadZoomEvents(supabase, scheduleIds);
            zoomEventsRef.current = zoomEvents;

            // 4. Calculate statuses and map to UI format
            const dataWithStatuses = recalculateStatuses(classes, zoomEvents, emergencyMap);
            setData(dataWithStatuses);

        } catch (err) {
            console.error('Error loading real data:', err);
            setData([]);
        } finally {
            setLoading(false);
            setLastRefresh(new Date());
        }
    };

    // Load real data from database
    useEffect(() => {
        loadRealData();
    }, []);

    // Real-time subscription to zoom_event_logs (event-based, no polling needed)
    useEffect(() => {
        // Build filter for today's classes
        const scheduleIds = classesRef.current.map(c => c.schedule_id);

        const subscription = supabase
            .channel('zoom_events_realtime')
            .on('postgres_changes', {
                event: 'INSERT', // Only listen to new events
                schema: 'public',
                table: 'zoom_event_logs',
            }, (payload) => {
                console.log('Zoom event received (realtime):', payload);
                const newEvent = payload.new;

                // Check if this event is for one of our classes
                const currentScheduleIds = classesRef.current.map(c => c.schedule_id);
                if (!currentScheduleIds.includes(newEvent.live_class_id)) {
                    return; // Not for our classes
                }

                // Add new event to our events list (avoid duplicates)
                const existingIds = new Set(zoomEventsRef.current.map(e => e.id));
                if (!existingIds.has(newEvent.id)) {
                    zoomEventsRef.current = [...zoomEventsRef.current, newEvent];
                }

                // Recalculate statuses
                const updatedData = recalculateStatuses(
                    classesRef.current,
                    zoomEventsRef.current,
                    emergencyMapRef.current
                );
                setData(updatedData);
                setLastRefresh(new Date());
            })
            .subscribe((status) => {
                console.log('Zoom realtime subscription status:', status);
            });

        return () => {
            supabase.removeChannel(subscription);
        };
    }, []);

    // Fallback: refresh every 60 seconds (instead of 5s) as safety net
    useEffect(() => {
        const refreshZoomEvents = async () => {
            if (classesRef.current.length === 0) {
                return;
            }

            try {
                const scheduleIds = classesRef.current.map(c => c.schedule_id);
                const zoomEvents = await loadZoomEvents(supabase, scheduleIds);
                zoomEventsRef.current = zoomEvents;

                const updatedData = recalculateStatuses(
                    classesRef.current,
                    zoomEvents,
                    emergencyMapRef.current
                );
                setData(updatedData);
                setLastRefresh(new Date());
            } catch (err) {
                console.error('Error refreshing zoom events:', err);
            }
        };

        // Fallback poll every 60 seconds (safety net if realtime misses something)
        const pollInterval = setInterval(refreshZoomEvents, 60000);

        return () => clearInterval(pollInterval);
    }, []);

    // Helper: filter only active classes (not ended > 15 min ago)
    // Keep dataRef always in sync with latest data state
    useEffect(() => {
        dataRef.current = data;
    }, [data]);

    // Detect new "left" entries and play alert sound
    useEffect(() => {
        if (!alertsEnabled) return;
        const now = new Date();
        const activeLeft = data.filter(item =>
            item.status === 'left' &&
            new Date(item.class_end_time) >= now
        );
        const currentLeftIds = new Set(activeLeft.map(item => item.live_class_id));

        if (leftClassIdsRef.current === null) {
            leftClassIdsRef.current = currentLeftIds;
            return;
        }

        const hasNew = [...currentLeftIds].some(id => !leftClassIdsRef.current.has(id));
        if (hasNew) playLeftAlertNTimes(3);

        leftClassIdsRef.current = currentLeftIds;
    }, [data, alertsEnabled]);

    // Detect new "not_started" entries and play alert sound
    useEffect(() => {
        if (!alertsEnabled) return;
        const now = new Date();
        const activeNotStarted = data.filter(item =>
            item.status === 'not_started' &&
            new Date(item.class_end_time) >= now
        );
        const currentNotStartedIds = new Set(activeNotStarted.map(item => item.live_class_id));

        if (notStartedClassIdsRef.current === null) {
            notStartedClassIdsRef.current = currentNotStartedIds;
            if (currentNotStartedIds.size > 0) playNotStartedAlert();
            return;
        }

        const hasNew = [...currentNotStartedIds].some(id => !notStartedClassIdsRef.current.has(id));
        if (hasNew) playNotStartedAlert();

        notStartedClassIdsRef.current = currentNotStartedIds;
    }, [data, alertsEnabled]);

    // Detect new emergency entries and start continuous alert
    useEffect(() => {
        if (!alertsEnabled) return;
        const now = new Date();
        const activeEmergency = data.filter(item =>
            item.has_slack_emergency && !item.escalated &&
            new Date(item.class_end_time) >= now
        );
        const currentEmergencyIds = new Set(activeEmergency.map(item => item.live_class_id));

        if (emergencyClassIdsRef.current === null) {
            emergencyClassIdsRef.current = currentEmergencyIds;
            return;
        }

        const hasNew = [...currentEmergencyIds].some(id => !emergencyClassIdsRef.current.has(id));
        if (hasNew) playEmergencyAlert();

        emergencyClassIdsRef.current = currentEmergencyIds;
    }, [data, alertsEnabled]);

    // Emergency continuous alert — repeat every 5s until all resolved/escalated
    useEffect(() => {
        const interval = setInterval(() => {
            const now = new Date();
            const count = dataRef.current.filter(item =>
                item.has_slack_emergency && !item.escalated &&
                new Date(item.class_end_time) >= now
            ).length;
            if (count > 0) playEmergencyAlert();
        }, 5 * 1000);

        return () => clearInterval(interval);
    }, []);

    // Play pending not_started audio on first user interaction (bypasses autoplay policy)
    useEffect(() => {
        const handleFirstInteraction = () => {
            if (pendingNotStartedPlayRef.current) {
                pendingNotStartedPlayRef.current = false;
                playNotStartedAlert();
            }
        };
        // Not `once`: the first click is often the PIC/Observer choice itself, which
        // happens before any pending alert exists — keep listening for later ones.
        document.addEventListener('click', handleFirstInteraction);
        document.addEventListener('keydown', handleFirstInteraction);
        return () => {
            document.removeEventListener('click', handleFirstInteraction);
            document.removeEventListener('keydown', handleFirstInteraction);
        };
    }, []);

    // Reload zoom events when tab becomes visible again (handles laptop wake / tab switch)
    useEffect(() => {
        const handleVisibilityChange = async () => {
            if (document.visibilityState !== 'visible') return;
            if (classesRef.current.length === 0) return;

            try {
                const scheduleIds = classesRef.current.map(c => c.schedule_id);
                const zoomEvents = await loadZoomEvents(supabase, scheduleIds);
                zoomEventsRef.current = zoomEvents;

                const updatedData = recalculateStatuses(
                    classesRef.current,
                    zoomEvents,
                    emergencyMapRef.current
                );
                setData(updatedData);
                setLastRefresh(new Date());
                // Note: this setData triggers the "detect new left/not_started/emergency"
                // effects below via the [data] dependency, so alerts for genuinely new
                // events (missed while the tab was hidden) already fire from there —
                // no need to re-check and replay here for already-known conditions.
            } catch (err) {
                console.error('Error reloading on visibility change:', err);
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, []);

    // Classes still within their scheduled time window — feeds the operational tabs
    const activeData = useMemo(() => {
        const now = new Date();
        return data.filter(item => new Date(item.class_end_time) >= now);
    }, [data, lastRefresh]); // lastRefresh ensures recalculation every poll

    // Classes whose scheduled end time has passed — feeds the Past tab
    const pastData = useMemo(() => {
        const now = new Date();
        return data.filter(item => new Date(item.class_end_time) < now);
    }, [data, lastRefresh]);

    const filteredData = useMemo(() => {
        let result;
        if (activeTab === 'past') {
            result = pastData;
        } else if (activeTab === 'need_replacement') {
            result = activeData.filter(item => item.escalated);
        } else if (activeTab === 'ongoing') {
            result = activeData.filter(item =>
                (item.status === 'joined' || item.status === 'joining') && !item.escalated
            );
        } else {
            result = activeData.filter(item => item.status === activeTab && !item.escalated);
        }

        if (activeTab === 'past') {
            // Most recently ended class first
            return [...result].sort((a, b) => new Date(b.class_end_time) - new Date(a.class_end_time));
        }

        // Sort: Slack emergency (not escalated) first, then not_started, then by start time
        return [...result].sort((a, b) => {
            const aEmergency = (a.has_slack_emergency && !a.escalated) ? 0 : 1;
            const bEmergency = (b.has_slack_emergency && !b.escalated) ? 0 : 1;
            if (aEmergency !== bEmergency) return aEmergency - bEmergency;
            const aNotStarted = a.status === 'not_started' ? 0 : 1;
            const bNotStarted = b.status === 'not_started' ? 0 : 1;
            if (aNotStarted !== bNotStarted) return aNotStarted - bNotStarted;
            return new Date(a.class_start_time) - new Date(b.class_start_time);
        });
    }, [activeData, pastData, activeTab]);

    const statusCounts = useMemo(() => {
        const counts = {};
        TABS.forEach(tab => {
            if (tab.key === 'past') {
                counts[tab.key] = pastData.length;
            } else if (tab.key === 'need_replacement') {
                counts[tab.key] = activeData.filter(item => item.escalated).length;
            } else if (tab.key === 'ongoing') {
                counts[tab.key] = activeData.filter(item =>
                    (item.status === 'joined' || item.status === 'joining') && !item.escalated
                ).length;
            } else {
                counts[tab.key] = activeData.filter(item => item.status === tab.key && !item.escalated).length;
            }
        });
        return counts;
    }, [activeData, pastData]);

    // Calculate duration for stuck detection
    const getDuration = (timestamp) => {
        if (!timestamp) return '-';
        const diff = new Date() - new Date(timestamp);
        const minutes = Math.floor(diff / 60000);
        if (minutes < 60) return `${minutes}m`;
        const hours = Math.floor(minutes / 60);
        return `${hours}h ${minutes % 60}m`;
    };

    const isStuck = (item) => {
        if (item.status !== 'joining' || !item.joining_time) return false;
        const diff = new Date() - new Date(item.joining_time);
        return diff > 5 * 60 * 1000; // > 5 minutes
    };

    // Check if class is urgent (within 5 minutes of start time or past it, but not started)
    const isUrgentNotStarted = (item) => {
        if (item.status !== 'not_started') return false;
        const now = new Date();
        const startTime = new Date(item.class_start_time);
        const fiveMinutesBefore = new Date(startTime.getTime() - 5 * 60 * 1000);
        return now >= fiveMinutesBefore; // Current time is within 5 min of start or past it
    };

    const formatTime = (isoString) => {
        if (!isoString) return '-';
        return new Date(isoString).toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });
    };

    // Check if action buttons should be shown
    const shouldShowActions = (item) => {
        return item.status === 'not_started' ||
            item.status === 'left' ||
            isStuck(item);
    };

    // Check if a class is being visited by another PIC
    const getActiveVisit = (liveClassId) => {
        return activeVisits[liveClassId] || null;
    };

    // Check if current user is the one visiting
    const isMyVisit = (liveClassId) => {
        const visit = activeVisits[liveClassId];
        return visit && visit.pic_number === currentPIC;
    };

    const handleVisitClass = async (item) => {
        // Check if already being visited by another PIC
        const existingVisit = getActiveVisit(item.live_class_id);
        if (existingVisit && existingVisit.pic_number !== currentPIC) {
            alert(`Kelas ini sedang dikunjungi oleh PIC ${existingVisit.pic_number} (${existingVisit.pic_name})`);
            return;
        }

        // Set loading state for this specific class
        setVisitingClass(item.live_class_id);

        try {
            const today = getLocalDateString();
            const visitReason = item.status === 'not_started' ? 'class_not_started' :
                isStuck(item) ? 'stuck_join' : 'teacher_left';

            // Try to claim the visit (race condition prevention)
            // Using upsert with unique constraint on (live_class_id, visit_date, is_active)
            const { data: claimResult, error: claimError } = await supabase
                .from('active_visits')
                .upsert({
                    live_class_id: item.live_class_id,
                    visit_date: today,
                    pic_number: currentPIC,
                    pic_name: userName,
                    pic_email: userEmail,
                    slot_name: item.slot_name,
                    teacher_name: item.teacher_name,
                    visit_reason: visitReason,
                    visited_at: new Date().toISOString(),
                    is_active: true
                }, {
                    onConflict: 'live_class_id,visit_date',
                    ignoreDuplicates: false
                })
                .select()
                .single();

            // Check if we successfully claimed (or if someone else claimed first)
            if (claimError) {
                // Check who has the claim
                const { data: currentClaim } = await supabase
                    .from('active_visits')
                    .select('*')
                    .eq('live_class_id', item.live_class_id)
                    .eq('visit_date', today)
                    .eq('is_active', true)
                    .single();

                if (currentClaim && currentClaim.pic_number !== currentPIC) {
                    alert(`Kelas ini sudah diklaim oleh PIC ${currentClaim.pic_number} (${currentClaim.pic_name})`);
                    setVisitingClass(null);
                    return;
                }
            }

            // If we got here, we successfully claimed or already own the claim
            // Update local state immediately
            setActiveVisits(prev => ({
                ...prev,
                [item.live_class_id]: {
                    pic_number: currentPIC,
                    pic_name: userName,
                    visited_at: new Date().toISOString()
                }
            }));

            // Log to class_visits for history
            await supabase
                .from('class_visits')
                .insert({
                    live_class_id: item.live_class_id,
                    slot_name: item.slot_name,
                    session_topic: item.session_topic,
                    teacher_name: item.teacher_name,
                    teacher_email: item.teacher_email,
                    visited_by_email: userEmail,
                    visited_by_name: userName,
                    pic_number: currentPIC,
                    visit_reason: visitReason,
                });

            let zoomLink = null;
            const { data: mapping } = await supabase
                .from('platform_meeting_live_class')
                .select('id')
                .eq('live_class_id', item.live_class_id)
                .single();

            if (mapping) {
                const { data: joinUrlData } = await supabase
                    .from('zoom_meeting_join_url')
                    .select('join_url')
                    .eq('meeting_id', mapping.id)
                    .single();
                zoomLink = joinUrlData?.join_url || null;
            }

            // Open Zoom link in new tab
            window.open(zoomLink || `https://zoom.us/j/${item.live_class_id}`, '_blank');

        } catch (error) {
            console.error('Error:', error);
            alert('Terjadi kesalahan. Silakan coba lagi.');
        } finally {
            setVisitingClass(null);
        }
    };

    // End visit - release the claim
    const handleCopyScheduleId = async (scheduleId) => {
        try {
            await navigator.clipboard.writeText(String(scheduleId));
            setCopiedScheduleId(scheduleId);
            setTimeout(() => setCopiedScheduleId(prev => (prev === scheduleId ? null : prev)), 1500);
        } catch (error) {
            console.error('Error copying schedule_id:', error);
        }
    };

    const handleEndVisit = async (liveClassId) => {
        try {
            const today = getLocalDateString();

            await supabase
                .from('active_visits')
                .update({ is_active: false, ended_at: new Date().toISOString() })
                .eq('live_class_id', liveClassId)
                .eq('visit_date', today)
                .eq('pic_number', currentPIC);

            // Update local state
            setActiveVisits(prev => {
                const updated = { ...prev };
                delete updated[liveClassId];
                return updated;
            });

        } catch (error) {
            console.error('Error ending visit:', error);
        }
    };

    const handleTakeAction = async (item) => {
        try {
            const { error } = await supabase
                .from('emergency_replacements')
                .update({ escalated: true })
                .eq('live_class_id', item.live_class_id)
                .eq('status', 'pending');

            if (error) {
                console.error('Error escalating emergency:', error);
                return;
            }

            emergencyMapRef.current[item.live_class_id] = {
                ...emergencyMapRef.current[item.live_class_id],
                escalated: true,
            };

            setData(prevData => prevData.map(d =>
                d.id === item.id ? { ...d, escalated: true, need_replacement: true } : d
            ));

            setActiveTab('need_replacement');
        } catch (error) {
            console.error('Error:', error);
        }
    };

    const handleViewPiketTeachers = async (item) => {
        setSelectedClass(item);
        setLoadingPiket(true);
        setShowPiketModal(true);

        try {
            const today = new Date(2026, 2, 30);
            const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
            const currentDay = days[today.getDay()];

            // Get current time in HH:MM format
            const currentHour = today.getHours();
            const classStartHour = new Date(item.class_start_time).getHours();
            const { data: piketData, error } = await supabase
                .from('piket_schedule')
                .select('*')
                .eq('grade', item.class_grade)
                .eq('subject', item.class_subject)
                .eq('time', item.class_time)
                .eq('day', currentDay)
                .order('time', { ascending: true });

            if (error) {
                console.error('Error loading piket teachers:', error);
                setPiketTeachers([]);
            } else {
                setPiketTeachers(piketData || []);
            }
        } catch (error) {
            console.error('Error:', error);
            setPiketTeachers([]);
        } finally {
            setLoadingPiket(false);
        }
    };

    // Resolve emergency (mark as resolved) — works from both Slack emergency & Need Replacement
    const handleResolveEmergency = async (item) => {
        if (!window.confirm('Apakah Anda yakin kelas ini sudah ditangani?')) return;

        try {
            const { error } = await supabase
                .from('emergency_replacements')
                .update({
                    status: 'resolved',
                    resolved_at: new Date().toISOString(),
                    resolved_by_email: userEmail,
                    resolved_by_name: userName,
                })
                .eq('live_class_id', item.live_class_id)
                .eq('status', 'pending');

            if (error) {
                console.error('Error resolving emergency:', error);
                return;
            }

            delete emergencyMapRef.current[item.live_class_id];

            setData(prevData => prevData.map(d =>
                d.id === item.id
                    ? { ...d, has_slack_emergency: false, escalated: false, need_replacement: false, replacement_reason: null, replacement_requested_by: null, replacement_requested_at: null }
                    : d
            ));

        } catch (error) {
            console.error('Error:', error);
        }
    };

    // Notes functions
    const handleNotesClick = (item) => {
        setSelectedClass(item);
        setNoteText(classNotes[item.live_class_id]?.note_text || '');
        setShowNotesModal(true);
    };

    const handleNotesSubmit = async () => {
        if (!selectedClass) return;

        try {
            const today = getLocalDateString();

            const { error } = await supabase
                .from('class_notes')
                .upsert({
                    live_class_id: selectedClass.live_class_id,
                    note_date: today,
                    note_text: noteText.trim(),
                    created_by_email: userEmail,
                    created_by_name: userName,
                    pic_number: currentPIC,
                    created_at: new Date().toISOString(),
                }, {
                    onConflict: 'live_class_id,note_date'
                });

            if (error) {
                console.error('Error saving note:', error);
                alert('Gagal menyimpan catatan. Silakan coba lagi.');
                return;
            }

            // Update local state
            if (noteText.trim()) {
                setClassNotes(prev => ({
                    ...prev,
                    [selectedClass.live_class_id]: {
                        note_text: noteText.trim(),
                        created_by_name: userName,
                        pic_number: currentPIC,
                        created_at: new Date().toISOString()
                    }
                }));
            } else {
                // If note is empty, remove it
                setClassNotes(prev => {
                    const updated = { ...prev };
                    delete updated[selectedClass.live_class_id];
                    return updated;
                });
            }

            setShowNotesModal(false);
            setSelectedClass(null);
            setNoteText('');

        } catch (error) {
            console.error('Error:', error);
            alert('Terjadi kesalahan. Silakan coba lagi.');
        }
    };

    // Get note for a class
    const getClassNote = (liveClassId) => {
        return classNotes[liveClassId] || null;
    };

    const handleSendChat = async () => {
        const text = chatInput.trim();
        if (!text) return;

        setChatInput('');

        const tempId = `temp-${Date.now()}`;
        const tempMsg = {
            id: tempId,
            session_date: getLocalDateString(),
            sender_email: userEmail,
            sender_name: userName,
            pic_number: currentPIC,
            message: text,
            created_at: new Date().toISOString(),
        };

        // Optimistic update — sender sees message immediately
        setChatMessages(prev => [...prev, tempMsg]);

        const { data, error } = await supabase
            .from('monitoring_chat')
            .insert({
                session_date: tempMsg.session_date,
                sender_email: userEmail,
                sender_name: userName,
                pic_number: currentPIC,
                message: text,
            })
            .select()
            .single();

        if (error) {
            console.error('Error sending chat:', error);
            // Rollback optimistic update
            setChatMessages(prev => prev.filter(m => m.id !== tempId));
        } else if (data) {
            // Replace temp entry with real DB row (has real id)
            setChatMessages(prev => prev.map(m => m.id === tempId ? data : m));
        }
    };

    if (checkingPIC) {
        return (
            <div className="tm-page">
                <Navbar userEmail={user} onLogoutClick={onLogout} />
                <div className="tm-loading">
                    <div className="tm-spinner"></div>
                    <p>Loading...</p>
                </div>
            </div>
        );
    }

    if (showPICSelector) {
        return (
            <div className="tm-page">
                <Navbar userEmail={user} onLogoutClick={onLogout} />
                <PICSelector
                    onSelect={handlePICSelect}
                    userEmail={userEmail}
                    activePICs={activePICs}
                />
            </div>
        );
    }

    return (
        <div className="tm-page">
            <Navbar userEmail={user} onLogoutClick={onLogout} />

            <div className="tm-container">
                {/* Header */}
                <div className="tm-header">
                    <div className="tm-header-left">
                        <h1>Teacher Monitoring</h1>
                        <div className="tm-session-date">
                            {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                        </div>
                        <div className="tm-pic-info">
                            <span className="tm-pic-badge">PIC {currentPIC}</span>
                            <button
                                className="tm-end-session-btn"
                                onClick={handleEndPICSession}
                                title="Akhiri Sesi PIC"
                            >
                                <LogOut size={14} />
                                Akhiri Sesi
                            </button>
                        </div>
                    </div>
                    <div className="tm-header-right">
                        <div className="tm-active-pics">
                            <span className="tm-active-pics-label">Active PICs:</span>
                            {activePICs.map(pic => (
                                <span
                                    key={pic.id}
                                    className={`tm-pic-chip ${pic.user_email === userEmail ? 'current' : ''}`}
                                    title={pic.user_name || pic.user_email}
                                >
                                    PIC {pic.pic_number}
                                </span>
                            ))}
                        </div>
                        <div className="tm-refresh-info">
                            Last update: {lastRefresh.toLocaleTimeString('id-ID')}
                            {loading && <span className="tm-refreshing"> (refreshing...)</span>}
                        </div>
                    </div>
                </div>

                {/* Tabs */}
                <div className="tm-tabs">
                    <TabBar
                        fullWidth
                        aria-label="Status kelas"
                        items={TABS.map(tab => ({
                            value: tab.key,
                            label: `${tab.icon ? tab.icon + ' ' : ''}${tab.label}`,
                            badge: statusCounts[tab.key],
                            badgeTone: tab.key === 'need_replacement' && statusCounts[tab.key] > 0 ? 'alert' : 'neutral',
                        }))}
                        value={activeTab}
                        onChange={setActiveTab}
                    />
                </div>

                {/* Table */}
                <div className="tm-table-container">
                    <table className="tm-table">
                        <thead>
                            <tr>
                                <th>Teacher Name</th>
                                <th>Mentor</th>
                                <th>Grade</th>
                                <th>Slot Name</th>
                                <th>Class Time</th>
                                <th>Status</th>
                                <th>Duration</th>
                                <th>Last Update</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredData.length === 0 ? (
                                <tr>
                                    <td colSpan="9" className="tm-empty">
                                        {activeTab === 'need_replacement'
                                            ? 'Tidak ada kelas yang membutuhkan pengganti'
                                            : `No teachers with status "${TABS.find(t => t.key === activeTab)?.label}"`
                                        }
                                    </td>
                                </tr>
                            ) : (
                                filteredData.map(item => (
                                    <tr key={item.id} className={`${isStuck(item) ? 'stuck' : ''} ${item.escalated ? 'need-replacement' : ''} ${(item.has_slack_emergency && !item.escalated) ? 'slack-emergency' : ''} ${isUrgentNotStarted(item) ? 'urgent-not-started' : ''}`}>
                                        <td>
                                            <div className="tm-teacher-info-wrapper">
                                                <div className="tm-teacher-info">
                                                    <span className="tm-teacher-name">{item.teacher_name}</span>
                                                    <span className="tm-teacher-email">{item.teacher_email}</span>
                                                </div>
                                                <button
                                                    className="tm-contact-trigger"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        if (openContactId === item.id) {
                                                            setOpenContactId(null);
                                                            return;
                                                        }
                                                        const rect = e.currentTarget.getBoundingClientRect();
                                                        setContactPopoverPos({ top: rect.bottom + 4, left: rect.right + 4 });
                                                        setOpenContactId(item.id);
                                                    }}
                                                    title="Contact Info"
                                                >
                                                    <Phone size={12} />
                                                </button>
                                                {openContactId === item.id && contactPopoverPos && createPortal(
                                                    <div
                                                        className="tm-contact-popover"
                                                        style={{ top: contactPopoverPos.top, left: contactPopoverPos.left }}
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <div className="tm-contact-popover-header">
                                                            <Phone size={13} />
                                                            <span className="tm-contact-popover-phone">
                                                                {item.teacher_phone || 'Nomor tidak tersedia'}
                                                            </span>
                                                        </div>
                                                        <div className="tm-contact-popover-actions">
                                                            {item.teacher_phone ? (
                                                                <a
                                                                    className="tm-contact-popover-btn tm-contact-popover-btn--wa"
                                                                    href={toWaLink(item.teacher_phone, "Halo Kak, apakah kelasnya ada kendala?")}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                >
                                                                    <Send size={14} />
                                                                    Nudge di WA
                                                                </a>
                                                            ) : (
                                                                <button className="tm-contact-popover-btn tm-contact-popover-btn--wa" disabled>
                                                                    <Send size={14} />
                                                                    Nudge di WA
                                                                </button>
                                                            )}
                                                            <button
                                                                className="tm-contact-popover-btn tm-contact-popover-btn--slack"
                                                                disabled={!item.teacher_slack_id}
                                                                title={item.teacher_slack_id ? "Nudge di Slack" : "Slack ID belum tersedia"}
                                                                onClick={() => window.open(`https://slack.com/app_redirect?channel=${item.teacher_slack_id}`, '_blank')}
                                                            >
                                                                <MessageCircle size={14} />
                                                                Nudge di Slack
                                                            </button>
                                                        </div>
                                                    </div>,
                                                    document.body
                                                )}
                                            </div>
                                        </td>
                                        <td>
                                            <span className="tm-teacher-name">{item.mentor_name || '-'}</span>
                                        </td>
                                        <td className="tm-grade">
                                            <span className="tm-grade-badge">{item.class_grade}</span>
                                        </td>
                                        <td className="tm-slot">
                                            <div className="tm-slot-info">
                                                <span className="tm-slot-name">{item.slot_name}</span>
                                                <span className="tm-session-topic">{item.session_topic}</span>
                                            </div>
                                            {item.need_replacement && item.replacement_reason && (
                                                <div className="tm-replacement-reason">
                                                    <AlertTriangle size={12} />
                                                    {item.replacement_reason}
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            {formatTime(item.class_start_time)} - {formatTime(item.class_end_time)}
                                        </td>
                                        <td>
                                            <div className="tm-status-cell">
                                                <span
                                                    className={`tm-status-badge ${item.status} ${isStuck(item) ? 'stuck' : ''} ${item.need_replacement ? 'replacement' : ''} ${isUrgentNotStarted(item) ? 'urgent' : ''}`}
                                                >
                                                    {item.need_replacement
                                                        ? 'Need Replacement'
                                                        : isStuck(item)
                                                            ? 'Stuck Join'
                                                            : isUrgentNotStarted(item)
                                                                ? 'Urgent - Not Started'
                                                                : item.status.replace('_', ' ')
                                                    }
                                                </span>
                                                {item.status === 'left' && (
                                                    <span className={`tm-joinback-badge ${item.rejoined_after_left ? 'yes' : 'no'}`}>
                                                        Join Back: {item.rejoined_after_left ? 'Yes' : 'Not Yet'}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td>
                                            {item.status === 'not_started'
                                                ? getDuration(item.class_start_time)
                                                : getDuration(item.joining_time)
                                            }
                                        </td>
                                        <td className="tm-last-update">
                                            {formatTime(lastRefresh.toISOString())}
                                        </td>
                                        <td>
                                            <div className="tm-actions">
                                                {/* Check if class is being visited */}
                                                {(() => {
                                                    const activeVisit = getActiveVisit(item.live_class_id);
                                                    const isVisitedByMe = isMyVisit(item.live_class_id);
                                                    const isVisitedByOther = activeVisit && !isVisitedByMe;
                                                    const isClaimingThis = visitingClass === item.live_class_id;

                                                    // Show "being visited" indicator
                                                    if (isVisitedByOther) {
                                                        return (
                                                            <div className="tm-visit-info">
                                                                <Eye size={14} />
                                                                <span>Dikunjungi PIC {activeVisit.pic_number}</span>
                                                            </div>
                                                        );
                                                    }

                                                    // Show "end visit" button if I'm visiting
                                                    if (isVisitedByMe) {
                                                        return (
                                                            <>
                                                                <span className="tm-visiting-badge">
                                                                    <Eye size={12} />
                                                                    Anda sedang mengunjungi
                                                                </span>
                                                                <button
                                                                    className="tm-action-btn end-visit"
                                                                    onClick={() => handleEndVisit(item.live_class_id)}
                                                                    title="Selesai Visit"
                                                                >
                                                                    <CheckCircle size={14} />
                                                                    Selesai
                                                                </button>
                                                                {item.need_replacement && (
                                                                    <>
                                                                        <button
                                                                            className="tm-action-btn piket"
                                                                            onClick={() => handleViewPiketTeachers(item)}
                                                                            title="View Piket Teachers"
                                                                        >
                                                                            <Users size={14} />
                                                                            Piket
                                                                        </button>
                                                                        <button
                                                                            className="tm-action-btn resolve"
                                                                            onClick={() => handleResolveEmergency(item)}
                                                                            title="Mark as Resolved"
                                                                        >
                                                                            ✓ Resolved
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </>
                                                        );
                                                    }

                                                    // Normal actions
                                                    if (item.has_slack_emergency && !item.escalated) {
                                                        // Slack emergency: Resolve or escalate to Need Replacement
                                                        return (
                                                            <>
                                                                <button
                                                                    className="tm-action-btn resolve"
                                                                    onClick={() => handleResolveEmergency(item)}
                                                                    title="Mark as Resolved"
                                                                >
                                                                    <CheckCircle size={14} />
                                                                    Resolve
                                                                </button>
                                                                <button
                                                                    className="tm-action-btn take-action"
                                                                    onClick={() => handleTakeAction(item)}
                                                                    title="Eskalasi ke Need Replacement"
                                                                >
                                                                    <AlertTriangle size={14} />
                                                                    Take an Action
                                                                </button>
                                                            </>
                                                        );
                                                    } else if (item.escalated) {
                                                        // Need Replacement tab actions
                                                        return (
                                                            <>
                                                                <button
                                                                    className="tm-action-btn visit"
                                                                    onClick={() => handleVisitClass(item)}
                                                                    disabled={isClaimingThis}
                                                                    title="Visit Class"
                                                                >
                                                                    {isClaimingThis ? <Loader size={14} className="spinning" /> : <ExternalLink size={14} />}
                                                                    {isClaimingThis ? 'Claiming...' : 'Visit'}
                                                                </button>
                                                                <button
                                                                    className="tm-action-btn piket"
                                                                    onClick={() => handleViewPiketTeachers(item)}
                                                                    title="View Piket Teachers"
                                                                >
                                                                    <Users size={14} />
                                                                    Piket
                                                                </button>
                                                                <button
                                                                    className="tm-action-btn resolve"
                                                                    onClick={() => handleResolveEmergency(item)}
                                                                    title="Mark as Resolved"
                                                                >
                                                                    ✓ Resolved
                                                                </button>
                                                            </>
                                                        );
                                                    } else if (shouldShowActions(item)) {
                                                        const note = getClassNote(item.live_class_id);
                                                        return (
                                                            <>
                                                                {/* Note display with edit - for not_started */}
                                                                {item.status === 'not_started' && (
                                                                    note ? (
                                                                        <div className="tm-note-display with-edit">
                                                                            <MessageSquare size={12} />
                                                                            <span className="tm-note-text">{note.note_text}</span>
                                                                            <button
                                                                                className="tm-note-edit-btn"
                                                                                onClick={() => handleNotesClick(item)}
                                                                                title="Edit Note"
                                                                            >
                                                                                <Pencil size={12} />
                                                                            </button>
                                                                        </div>
                                                                    ) : (
                                                                        <button
                                                                            className="tm-action-btn notes"
                                                                            onClick={() => handleNotesClick(item)}
                                                                            title="Add Note"
                                                                        >
                                                                            <MessageSquare size={14} />
                                                                            Notes
                                                                        </button>
                                                                    )
                                                                )}
                                                                {/* Note display for other statuses (left, stuck) */}
                                                                {item.status !== 'not_started' && note && (
                                                                    <div className="tm-note-display">
                                                                        <MessageSquare size={12} />
                                                                        <span className="tm-note-text">{note.note_text}</span>
                                                                        <span className="tm-note-author">- PIC {note.pic_number}</span>
                                                                    </div>
                                                                )}
                                                                <button
                                                                    className="tm-action-btn visit"
                                                                    onClick={() => handleVisitClass(item)}
                                                                    disabled={isClaimingThis}
                                                                    title="Visit Class"
                                                                >
                                                                    {isClaimingThis ? <Loader size={14} className="spinning" /> : <ExternalLink size={14} />}
                                                                    {isClaimingThis ? 'Claiming...' : 'Visit'}
                                                                </button>
                                                            </>
                                                        );
                                                    } else {
                                                        // Ongoing (joined/joining) — always show Visit button
                                                        const note = getClassNote(item.live_class_id);
                                                        return (
                                                            <>
                                                                {note && (
                                                                    <div className="tm-note-display">
                                                                        <MessageSquare size={12} />
                                                                        <span className="tm-note-text">{note.note_text}</span>
                                                                        <span className="tm-note-author">- PIC {note.pic_number}</span>
                                                                    </div>
                                                                )}
                                                                <button
                                                                    className="tm-action-btn visit"
                                                                    onClick={() => handleVisitClass(item)}
                                                                    disabled={isClaimingThis}
                                                                    title="Visit Class"
                                                                >
                                                                    {isClaimingThis ? <Loader size={14} className="spinning" /> : <ExternalLink size={14} />}
                                                                    {isClaimingThis ? 'Claiming...' : 'Visit'}
                                                                </button>
                                                            </>
                                                        );
                                                    }
                                                })()}
                                                <button
                                                    className="tm-action-btn copy icon-only"
                                                    onClick={() => handleCopyScheduleId(item.live_class_id)}
                                                    title={`Copy Schedule ID (${item.live_class_id})`}
                                                >
                                                    {copiedScheduleId === item.live_class_id ? <Check size={14} /> : <Copy size={14} />}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Footer info */}
                <div className="tm-footer">
                    <p className="tm-note">
                        Data kelas diambil dari <strong>class_schedules</strong> dan status dari <strong>zoom_event_logs</strong> secara real-time.
                    </p>
                </div>
            </div>

            {/* Piket Teachers Modal */}
            {showPiketModal && selectedClass && (
                <div className="tm-modal-overlay" onClick={() => setShowPiketModal(false)}>
                    <div className="tm-modal piket-modal" onClick={e => e.stopPropagation()}>
                        <div className="tm-modal-header">
                            <h3>
                                <Users size={20} />
                                Guru Piket Tersedia
                            </h3>
                            <button className="tm-modal-close" onClick={() => setShowPiketModal(false)}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="tm-modal-body">
                            <div className="tm-modal-info">
                                <p><strong>Slot:</strong> {selectedClass.slot_name}</p>
                                <p><strong>Topic:</strong> {selectedClass.session_topic}</p>
                                <p><strong>Grade:</strong> {selectedClass.class_grade} | <strong>Subject:</strong> {selectedClass.class_subject}</p>
                            </div>

                            {loadingPiket ? (
                                <div className="tm-piket-loading">
                                    <div className="tm-spinner small"></div>
                                    <p>Loading piket teachers...</p>
                                </div>
                            ) : piketTeachers.length === 0 ? (
                                <div className="tm-piket-empty">
                                    <p>Tidak ada guru piket yang tersedia untuk grade {selectedClass.class_grade} - {selectedClass.class_subject} hari ini.</p>
                                </div>
                            ) : (
                                <div className="tm-piket-list">
                                    {piketTeachers.map(teacher => (
                                        <div key={teacher.id} className="tm-piket-card">
                                            <div className="tm-piket-info">
                                                <span className="tm-piket-name">{teacher.teacher_name}</span>
                                                <span className="tm-piket-time">Piket: {teacher.time}</span>
                                                {teacher.note && (
                                                    <span className="tm-piket-note">{teacher.note}</span>
                                                )}
                                            </div>
                                            <div className="tm-piket-actions">
                                                {teacher.email && (
                                                    <a
                                                        href={`mailto:${teacher.email}`}
                                                        className="tm-piket-contact email"
                                                        title={teacher.email}
                                                    >
                                                        Slack
                                                    </a>
                                                )}
                                                <a
                                                    href={`https://wa.me/62${teacher.email?.replace('@colearn.id', '') || ''}`}
                                                    className="tm-piket-contact wa"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    <Phone size={12} />
                                                    Contact
                                                </a>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="tm-modal-footer">
                            <button
                                className="tm-btn secondary"
                                onClick={() => setShowPiketModal(false)}
                            >
                                Tutup
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Notes Modal */}
            {showNotesModal && selectedClass && (
                <div className="tm-modal-overlay" onClick={() => setShowNotesModal(false)}>
                    <div className="tm-modal notes-modal" onClick={e => e.stopPropagation()}>
                        <div className="tm-modal-header">
                            <h3>
                                <MessageSquare size={20} />
                                Catatan Kelas
                            </h3>
                            <button className="tm-modal-close" onClick={() => setShowNotesModal(false)}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="tm-modal-body">
                            <div className="tm-modal-info">
                                <p><strong>Teacher:</strong> {selectedClass.teacher_name}</p>
                                <p><strong>Slot:</strong> {selectedClass.slot_name} (Grade {selectedClass.class_grade})</p>
                                <p><strong>Time:</strong> {formatTime(selectedClass.class_start_time)} - {formatTime(selectedClass.class_end_time)}</p>
                            </div>
                            <div className="tm-form-group">
                                <label>Catatan untuk PIC lain</label>
                                <textarea
                                    value={noteText}
                                    onChange={(e) => setNoteText(e.target.value)}
                                    placeholder="Contoh: Sudah dihubungi via WA, menunggu respon..."
                                    rows={3}
                                />
                            </div>
                        </div>
                        <div className="tm-modal-footer">
                            <button
                                className="tm-btn secondary"
                                onClick={() => setShowNotesModal(false)}
                            >
                                Batal
                            </button>
                            <button
                                className="tm-btn primary notes"
                                onClick={handleNotesSubmit}
                            >
                                <MessageSquare size={16} />
                                Simpan Catatan
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Floating Chat */}
            <div className="tm-chat-fab-wrapper">
                {showChat && (
                    <div className="tm-chat-panel">
                        <div className="tm-chat-header">
                            <div className="tm-chat-header-title">
                                <Users size={16} />
                                <span>PIC Chat</span>
                            </div>
                            <button className="tm-chat-close" onClick={() => setShowChat(false)}>
                                <X size={16} />
                            </button>
                        </div>

                        <div className="tm-chat-messages">
                            {chatMessages.length === 0 ? (
                                <div className="tm-chat-empty">Belum ada pesan. Mulai percakapan!</div>
                            ) : (
                                chatMessages.map((msg, i) => {
                                    const isMe = msg.sender_email === userEmail;
                                    const picLabel = msg.pic_number === 0
                                        ? 'Observer'
                                        : msg.pic_number
                                            ? `PIC ${msg.pic_number}`
                                            : '';
                                    const time = new Date(msg.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
                                    return (
                                        <div key={msg.id || i} className={`tm-chat-msg ${isMe ? 'mine' : 'theirs'}`}>
                                            {!isMe && (
                                                <div className="tm-chat-sender">
                                                    {msg.sender_name}
                                                    {picLabel && <span className="tm-chat-pic-badge">{picLabel}</span>}
                                                </div>
                                            )}
                                            <div className="tm-chat-bubble">{msg.message}</div>
                                            <div className="tm-chat-time">{time}</div>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={chatBottomRef} />
                        </div>

                        <div className="tm-chat-input-row">
                            <input
                                className="tm-chat-input"
                                type="text"
                                placeholder="Ketik pesan..."
                                value={chatInput}
                                onChange={e => setChatInput(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleSendChat()}
                            />
                            <button
                                className="tm-chat-send"
                                onClick={handleSendChat}
                                disabled={!chatInput.trim()}
                            >
                                <Send size={16} />
                            </button>
                        </div>
                    </div>
                )}

                <button
                    className="tm-chat-fab"
                    onClick={() => setShowChat(prev => !prev)}
                    title="Chat PIC"
                >
                    <MessageCircle size={24} />
                    {chatUnread > 0 && (
                        <span className="tm-chat-unread">{chatUnread}</span>
                    )}
                </button>
            </div>
        </div>
    );
};

export default TeacherMonitoring;
