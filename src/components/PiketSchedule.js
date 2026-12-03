import React, { useState, useEffect, useRef, useMemo } from 'react';
import Navbar from "./Navbar";
import { supabase } from "../lib/supabaseClient.mjs";
import { usePermissions } from '../contexts/PermissionContext';
import PiketNavEditor from './PiketNavEditor';
import PiketReminderSettings from './PiketReminderSettings';
import PiketLayoutEditor from './PiketLayoutEditor';
import { buildEffectiveConfig, buildEffectiveLayout, getVisible, colorVar, textColorVar } from '../lib/piketNav';

const styles = {
    container: {
        height: '100%',
        backgroundColor: '#75ABFB',
    },
    navbar: {
        backgroundColor: '#1E5AF6',
        padding: '16px',
        color: 'white',
    },
    content: {
        marginTop: '75px',
        padding: '2rem',
        paddingTop: '1rem',
    },
    navigationContainer: {
        position: 'fixed',
        top: '75px',
        left: 0,
        right: 0,
        width: '100vw',
        height: '10vh',
        backgroundColor: 'white',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        padding: '0 2rem',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
    },
    jumpToLabel: {
        fontSize: '1.1rem',
        fontWeight: '600',
        color: '#2E3646',
        textDecoration: 'underline',
        marginRight: '1.5rem',
    },
    navigationButtons: {
        display: 'flex',
        gap: '12px',
        flexWrap: 'wrap',
        flex: 1,
    },
    navButton: {
        padding: '8px 16px',
        borderRadius: '20px',
        border: 'none',
        cursor: 'pointer',
        fontSize: '14px',
        fontWeight: '600',
        color: 'white',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
    },
    navButtonHover: {
        transform: 'scale(1.05)',
        boxShadow: '0 4px 8px rgba(0, 0, 0, 0.2)',
    },
    subjectPopup: {
        position: 'absolute',
        top: 'calc(100% + 6px)',
        left: '0',
        backgroundColor: 'white',
        borderRadius: '10px',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.15)',
        zIndex: 200,
        minWidth: '140px',
        overflow: 'hidden',
    },
    subjectPopupItem: {
        padding: '10px 16px',
        fontSize: '13px',
        fontWeight: '500',
        color: '#2E3646',
        cursor: 'pointer',
        backgroundColor: 'white',
        whiteSpace: 'nowrap',
        transition: 'background-color 0.15s ease',
    },
    contentWithNav: {
        marginTop: '10vh',
        paddingTop: '2rem',
    },
    title: {
        color: 'white',
        fontWeight: 'bold',
        fontSize: '28px',
        marginBottom: '24px',
        marginTop: '75px',
        textAlign: 'center',
    },
    currentClassInfo: {
        textAlign: 'left',
    },
    currentClassMainTitle: {
        marginTop: '2rem',
        marginBottom: '.5rem',
        color: '#FFFF',
        fontWeight: '750'
    },
    classTitle: {
        color: '#FEE643',
        fontSize: '1.4rem',
        fontWeight: '700',
        marginTop: '0',
        marginBottom: '3rem',
        display: 'flex',
        gap: '0.5rem',
        alignItems: 'center',
    },
    gradeCircle: {
        minWidth: '40px',
        minHeight: '40px',
        padding: '6px 12px',
        fontSize: '',
        borderRadius: '20px',
        backgroundColor: '#FEE643',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#2238A8',
        fontWeight: 'bold',
        boxSizing: 'border-box',
    },
    tableContainer: {
        marginBottom: '2rem',
    },
    table: {
        width: '100%',
        borderCollapse: 'separate',
        borderSpacing: '8px',
        marginBottom: '3rem',
    },
    tableHeader: {
        backgroundColor: '#2238A8',
        color: '#FEE643',
        padding: '12px 16px',
        fontWeight: '600',
        textAlign: 'left',
    },
    tableHeaderCenter: {
        backgroundColor: '#2238A8',
        color: '#FEE643',
        padding: '12px 16px',
        fontWeight: '600',
        textAlign: 'center',
    },
    tableHeaderFirst: {
        backgroundColor: '#2238A8',
        color: '#FEE643',
        padding: '12px 16px',
        fontWeight: '600',
        textAlign: 'center',
        borderTopLeftRadius: '20px',
    },
    tableHeaderLast: {
        backgroundColor: '#2238A8',
        color: '#FEE643',
        padding: '12px 16px',
        fontWeight: '600',
        textAlign: 'center',
        borderTopRightRadius: '20px',
    },
    timeCell: {
        backgroundColor: '#FEE643',
        color: '#1E5AF6',
        padding: '12px 12px',
        fontWeight: '600',
        textAlign: 'center',
    },
    teacherCell: {
        backgroundColor: 'white',
        color: '#1E5AF6',
        padding: '12px 16px',
        textAlign: 'center',
        verticalAlign: 'top',
        lineHeight: '1.4',
        position: 'relative',
    },
    teacherCellLast: {
        backgroundColor: 'white',
        color: '#1E5AF6',
        padding: '12px 16px',
        textAlign: 'center',
        verticalAlign: 'top',
        lineHeight: '1.4',
        position: 'relative',
    },
    teacherName: {
        display: 'block',
        marginBottom: '4px',
        fontSize: '14px',
        fontWeight: '600',
        cursor: 'pointer',
        position: 'relative',
    },
    teacherNameLast: {
        display: 'block',
        marginBottom: '0',
        fontSize: '14px',
        fontWeight: '600',
        cursor: 'pointer',
        position: 'relative',
    },
    teacherNameEditable: {
        display: 'block',
        marginBottom: '4px',
        fontSize: '14px',
        fontWeight: '600',
        cursor: 'pointer',
        position: 'relative',
        borderRadius: '4px',
        padding: '2px 4px',
        transition: 'background-color 0.2s ease',
    },
    teacherNameEditableHover: {
        backgroundColor: 'rgba(30, 90, 246, 0.1)',
    },
    teacherNameEditableLast: {
        display: 'block',
        marginBottom: '0',
        fontSize: '14px',
        fontWeight: '600',
        cursor: 'pointer',
        position: 'relative',
        borderRadius: '4px',
        padding: '2px 4px',
        transition: 'background-color 0.2s ease',
    },
    nickName: {
        fontSize: '1rem',
    },
    tooltipContainer: {
        position: 'relative',
    },
    tooltip: {
        position: 'absolute',
        bottom: '100%',
        left: '50%',
        transform: 'translateX(-50%)',
        marginBottom: '8px',
        backgroundColor: '#2E3646',
        color: 'white',
        padding: '8px 12px',
        borderRadius: '6px',
        fontSize: '12px',
        whiteSpace: 'nowrap',
        zIndex: 1000,
        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
        width: '20rem',
        height: 'auto',
        whiteSpace: 'normal',
        wordWrap: 'break-word',
    },
    tooltipArrow: {
        position: 'absolute',
        top: '100%',
        left: '50%',
        transform: 'translateX(-50%)',
        width: 0,
        height: 0,
        borderLeft: '5px solid transparent',
        borderRight: '5px solid transparent',
        borderTop: '5px solid #2E3646',
    },
    tooltipEditable: {
        position: 'absolute',
        bottom: '100%',
        left: '50%',
        transform: 'translateX(-50%)',
        marginBottom: '8px',
        backgroundColor: '#2E3646',
        color: 'white',
        padding: '8px 12px',
        borderRadius: '6px',
        fontSize: '12px',
        zIndex: 1000,
        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
        maxWidth: '200px',
        cursor: 'pointer',
        border: '1px solid #465167',
        transition: 'background-color 0.2s ease',
    },
    tooltipEditableHover: {
        backgroundColor: '#2E3646',
    },
    teacherNameWithIcon: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '4px',
        marginBottom: '4px',
        fontSize: '14px',
        fontWeight: '600',
        cursor: 'pointer',
    },
    teacherNameWithIconLast: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '4px',
        marginBottom: '0',
        fontSize: '14px',
        fontWeight: '600',
        cursor: 'pointer',
    },
    teacherNameWithIconEditable: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '4px',
        fontSize: '14px',
        fontWeight: '600',
        cursor: 'pointer',
        borderRadius: '4px',
        padding: '2px 4px',
        transition: 'background-color 0.2s ease',
    },
    teacherNameWithIconEditableLast: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '4px',
        marginBottom: '0',
        fontSize: '14px',
        fontWeight: '600',
        cursor: 'pointer',
        borderRadius: '4px',
        padding: '2px 4px',
        transition: 'background-color 0.2s ease',
    },
    infoIcon: {
        fontSize: '12px',
        color: '#1E5AF6',
        opacity: 0.7,
        transition: 'opacity 0.2s ease',
    },
    infoIconHover: {
        opacity: 1,
    },
    editIcon: {
        fontSize: '10px',
        color: '#1E5AF6',
        opacity: 0.5,
        marginLeft: '4px',
        transition: 'opacity 0.2s ease',
    },
    editIconHover: {
        opacity: 1,
    },
    editInput: {
        width: '100%',
        padding: '4px 8px',
        border: '2px solid #1E5AF6',
        borderRadius: '4px',
        fontSize: '14px',
        fontWeight: '600',
        textAlign: 'center',
        backgroundColor: 'white',
        color: '#1E5AF6',
        outline: 'none',
    },
    editTextarea: {
        width: '100%',
        minHeight: '60px',
        padding: '8px 12px',
        border: '2px solid #2E3646',
        borderRadius: '6px',
        fontSize: '12px',
        backgroundColor: '#2E3646',
        color: 'white',
        outline: 'none',
        resize: 'vertical',
    },
    editButtons: {
        display: 'flex',
        gap: '8px',
        marginTop: '8px',
        justifyContent: 'center',
    },
    editButton: {
        padding: '4px 8px',
        borderRadius: '4px',
        border: 'none',
        cursor: 'pointer',
        fontSize: '12px',
        fontWeight: '600',
        transition: 'background-color 0.2s ease',
    },
    saveButton: {
        backgroundColor: '#00B282',
        color: 'white',
    },
    cancelButton: {
        backgroundColor: '#E02954',
        color: 'white',
    },
    editHint: {
        position: 'absolute',
        top: '-20px',
        left: '50%',
        transform: 'translateX(-50%)',
        fontSize: '10px',
        color: '#1E5AF6',
        opacity: 0.7,
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
    },
    sectionTitle: {
        color: 'white',
        fontSize: '1.8rem',
        fontWeight: 'bold',
        marginBottom: '1rem',
        textAlign: 'center',
    },

    teacherDropdown: {
        position: 'relative',
        width: '100%',
    },
    dropdownButton: {
        width: '15rem',
        padding: '4px 8px',
        border: '2px solid #1E5AF6',
        borderRadius: '4px',
        fontSize: '14px',
        fontWeight: '600',
        textAlign: 'center',
        backgroundColor: 'white',
        color: '#1E5AF6',
        outline: 'none',
        cursor: 'pointer',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dropdownList: {
        position: 'absolute',
        top: '100%',
        left: 0,
        right: 0,
        backgroundColor: 'white',
        border: '2px solid #1E5AF6',
        borderTop: 'none',
        borderRadius: '0 0 4px 4px',
        maxHeight: '200px',
        overflowY: 'auto',
        zIndex: 1000,
        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
    },
    dropdownItem: {
        padding: '8px 12px',
        cursor: 'pointer',
        fontSize: '14px',
        borderBottom: '1px solid #D5DFEE',
        transition: 'background-color 0.2s ease',
    },
    dropdownItemHover: {
        backgroundColor: '#F3FAFF',
    },
    dropdownSearch: {
        width: '100%',
        padding: '8px 12px',
        border: 'none',
        borderBottom: '2px solid #D5DFEE',
        fontSize: '14px',
        outline: 'none',
        backgroundColor: '#FFFFFF',
    },
    noAccess: {
        textAlign: 'center',
        color: 'white',
        fontSize: '1.2rem',
        marginTop: '100px',
        padding: '2rem',
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        borderRadius: '10px',
        margin: '2rem',
    },
    addNoteButton: {
        fontSize: '10px',
        color: '#1E5AF6',
        opacity: 0.5,
        marginLeft: '4px',
        cursor: 'pointer',
        padding: '2px 4px',
        borderRadius: '2px',
        transition: 'all 0.2s ease',
        backgroundColor: 'transparent',
        border: 'none',
    },
    addNoteButtonHover: {
        opacity: 1,
        backgroundColor: 'rgba(30, 90, 246, 0.1)',
    },
    emptyCell: {
        backgroundColor: 'white',
        color: '#8C9CB6',
        padding: '12px 16px',
        textAlign: 'center',
        verticalAlign: 'middle',
        fontStyle: 'italic',
        position: 'relative',
        cursor: 'pointer',
        transition: 'background-color 0.2s ease',
    },
    emptyCellHover: {
        backgroundColor: '#F3FAFF',
        color: '#5E6C84',
    },
    addTeacherButton: {
        padding: '6px 12px',
        backgroundColor: '#00B282',
        color: 'white',
        border: 'none',
        borderRadius: '4px',
        cursor: 'pointer',
        fontSize: '12px',
        fontWeight: '600',
        transition: 'background-color 0.2s ease',
    },
    addTeacherButtonHover: {
        backgroundColor: '#009274',
    },
    noteActions: {
        display: 'flex',
        gap: '4px',
        marginTop: '8px',
        justifyContent: 'center',
        position: 'relative',
        zIndex: 10,
        padding: '4px',
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        borderRadius: '4px',
        border: '1px solid #D5DFEE',
        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
    },
    noteActionButton: {
        padding: '4px 8px',
        border: 'none',
        borderRadius: '3px',
        cursor: 'pointer',
        fontSize: '10px',
        fontWeight: '600',
        transition: 'background-color 0.2s ease',
    },
    addNoteActionButton: {
        backgroundColor: '#1E5AF6',
        color: 'white',
    },
    deleteRecordAction: {
        padding: '4px 8px',
        border: 'none',
        borderRadius: '3px',
        cursor: 'pointer',
        fontSize: '10px',
        fontWeight: '600',
        transition: 'background-color 0.2s ease',
        backgroundColor: '#E8641F',
        color: 'white',
    },
    editNoteActionButton: {
        backgroundColor: '#FFD12E',
        color: 'white',
    },
    deleteNoteActionButton: {
        backgroundColor: '#E02954',
        color: 'white',
    },

    teacherRowContainer: {
        position: 'relative',
        paddingBottom: '4px',
    },
    teacherRowContainerLast: {
        position: 'relative',
        marginBottom: '0',
        paddingBottom: '4px',
    },
    cellContainer: {
        position: 'relative',
        minHeight: '40px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
    },
    addTeacherContainer: {
        position: 'relative',
        width: '100%',
        textAlign: 'center',
        padding: '8px',
    },
    readOnlyIndicator: {
        position: 'absolute',
        top: '8px',
        right: '8px',
        backgroundColor: 'rgba(0, 0, 0, 0.1)',
        color: '#5E6C84',
        padding: '2px 6px',
        borderRadius: '10px',
        fontSize: '10px',
        fontWeight: '500',
    },
};

const PiketSchedule = ({ user, onLogout }) => {
    const [piketData, setPiketData] = useState([]);
    const [navConfig, setNavConfig] = useState({ groups: [], tables: [] });
    const [showNavEditor, setShowNavEditor] = useState(false);
    const [showReminder, setShowReminder] = useState(false);
    const [showLayoutEditor, setShowLayoutEditor] = useState(false);
    const [layoutConfig, setLayoutConfig] = useState(null);
    const [tooltipVisible, setTooltipVisible] = useState(null);
    const [hoveredNavButton, setHoveredNavButton] = useState(null);
    const [editingTeacher, setEditingTeacher] = useState(null);
    const [deleteTeacher, setDeleteTeacher] = useState(null);
    const [editingNote, setEditingNote] = useState(null);
    const [editValue, setEditValue] = useState('');
    const [hoveredTeacher, setHoveredTeacher] = useState(null);
    const [hoveredTooltip, setHoveredTooltip] = useState(null);
    const [teachers, setTeachers] = useState([]);
    const [showDropdown, setShowDropdown] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [showAddTeacher, setShowAddTeacher] = useState(null);
    const [hoveredEmptyCell, setHoveredEmptyCell] = useState(null);
    const [hoveredActionsContainer, setHoveredActionsContainer] = useState(null);

    const [showSubjectPopup, setShowSubjectPopup] = useState(null);

    const tableRefs = useRef({});
    const dropdownRef = useRef({});
    const subjectPopupRef = useRef({});

    const userEmail = user?.email;
    const { canEdit } = usePermissions();
    const hasEditPermission = canEdit('piket_schedule');

    const fetchTeachers = async () => {
        try {
            const { data: teachersData, error } = await supabase
                .from('avatars')
                .select('email, first_name, last_name')
                .order('last_name');

            if (error) throw error;

            const formattedTeachers = teachersData.map(teacher => ({
                email: teacher.email,
                name: `${teacher.last_name || ''}`.trim() || teacher.email,
                first_name: teacher.first_name,
                last_name: teacher.last_name
            }));

            setTeachers(formattedTeachers);
        } catch (error) {
            console.error("Error fetching teachers:", error);
        }
    };

    const fetchPiketData = async () => {
        try {
            const { data: piketDataRaw, error: piketError } = await supabase
                .from('piket_schedule')
                .select('*');
            if (piketError) throw piketError;

            setPiketData(piketDataRaw || []);
        } catch (error) {
            console.error("Error fetching piket data:", error);
        }
    };

    const fetchNavConfig = async () => {
        try {
            const [groupsRes, tablesRes] = await Promise.all([
                supabase.from('piket_nav_groups').select('*').order('position'),
                supabase.from('piket_group_mappings').select('*').order('position'),
            ]);
            if (groupsRes.error) throw groupsRes.error;
            if (tablesRes.error) throw tablesRes.error;
            setNavConfig({ groups: groupsRes.data || [], tables: tablesRes.data || [] });
        } catch (error) {
            // Migrasi belum dijalankan / gagal: halaman tetap tampil dari isi piket_schedule
            console.error("Error fetching piket nav config:", error);
        }
    };

    const fetchLayoutConfig = async () => {
        try {
            const { data, error } = await supabase.from('piket_layout_config').select('*').eq('id', 1).maybeSingle();
            if (error) throw error;
            setLayoutConfig(data || null);
        } catch (error) {
            // Migrasi belum dijalankan: pakai hari default + jam dari data
            console.error("Error fetching piket layout config:", error);
        }
    };

    const updatePiketData = async (id, field, value) => {
        try {
            const { error } = await supabase
                .from('piket_schedule')
                .update({
                    [field]: value,
                    updated_at: getJakartaISOString(),
                    updated_by: userEmail
                })
                .eq('id', id);

            if (error) throw error;

            setPiketData(prev => prev.map(item =>
                item.id === id ? { ...item, [field]: value } : item
            ));

            return true;
        } catch (error) {
            console.error("Error updating piket data:", error);
            alert("Gagal menyimpan perubahan. Silakan coba lagi.");
            return false;
        }
    };

    const findFirstClassDate = async (email) => {
        const { data, error } = await supabase
            .from('teacher_schedules')
            .select('first_class_date')
            .or(`teacher_email.eq.${email},mentor_email.eq.${email}`);
        if (error) {
            console.error("Error fetching first class date:", error);
            return null;
        }

        if (!data || data.length === 0) return null;
        const dateSorted = data.filter(item => item.first_class_date).sort((a, b) => new Date(a.first_class_date) - new Date(b.first_class_date));
        return dateSorted.length > 0 ? dateSorted[0].first_class_date : null;
    };

    const deleteTeacherData = async (id) => {
        try {
            const { error } = await supabase
                .from('piket_schedule')
                .delete()
                .eq('id', id);

            if (error) throw error;
        } catch (e) {
            console.error(`Failed to delete record id: ${id}: ${e.messsage}`);
            throw new Error(e);
        }
    }

    const updateTeacherAssignment = async (id, selectedTeacher, currentTeacherName) => {
        try {
            const firstClassDate = await findFirstClassDate(selectedTeacher.email);
            const updateData = {
                teacher_name: selectedTeacher.name,
                email: selectedTeacher.email,
                updated_at: getJakartaISOString(),
                first_class_date: firstClassDate,
                previous_teacher: currentTeacherName || null,
                updated_by: userEmail
            };

            const { error } = await supabase
                .from('piket_schedule')
                .update(updateData)
                .eq('id', id);

            if (error) throw error;

            setPiketData(prev => prev.map(item =>
                item.id === id ? { ...item, ...updateData } : item
            ));

            return true;
        } catch (error) {
            console.error("Error updating teacher assignment:", error);
            alert("Gagal menyimpan perubahan guru. Silakan coba lagi.");
            return false;
        }
    };

    useEffect(() => {
        fetchPiketData();
        fetchNavConfig();
        fetchLayoutConfig();
    }, []);

    useEffect(() => {
        if (hasEditPermission) {
            fetchTeachers();
        }
    }, [hasEditPermission]);

    const effectiveConfig = useMemo(() => buildEffectiveConfig(navConfig, piketData), [navConfig, piketData]);
    const visible = useMemo(() => getVisible(effectiveConfig), [effectiveConfig]);
    // Tabel & tombol nav berasal dari config (grup aktif); slot jam = gabungan semua jam di piket_schedule
    const navGroups = visible.groups;
    const gradeSubjects = useMemo(
        () => visible.tables.map(t => ({ grade: t.group_name, subject: t.subject })),
        [visible]
    );
    const effectiveLayout = useMemo(() => buildEffectiveLayout(layoutConfig, piketData), [layoutConfig, piketData]);
    const timeSlots = useMemo(() => effectiveLayout.times.map(t => t.value), [effectiveLayout]);
    const dayNames = effectiveLayout.days;
    const groupByName = useMemo(
        () => Object.fromEntries(effectiveConfig.groups.map(g => [g.name, g])),
        [effectiveConfig]
    );

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (showDropdown && dropdownRef.current[showDropdown] &&
                !dropdownRef.current[showDropdown].contains(event.target)) {
                setShowDropdown(null);
                setSearchTerm('');
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [showDropdown]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (showSubjectPopup && subjectPopupRef.current[showSubjectPopup] &&
                !subjectPopupRef.current[showSubjectPopup].contains(event.target)) {
                setShowSubjectPopup(null);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [showSubjectPopup]);

    const getTeachersForSlot = (time, day, grade, subject) => {
        const teachers = piketData.filter(item =>
            item.time === time &&
            item.day === day &&
            grade === item.grade &&
            (subject || null) === (item.subject || null)
        );

        return teachers.map(item => ({
            id: item.id,
            nick_name: item.nick_name,
            teacher_name: item.teacher_name,
            email: item.email,
            note: item.note,
        }));
    };

    const getSubjectsForGrade = (grade) => {
        return gradeSubjects.filter(gs => gs.grade === grade).map(gs => gs.subject);
    };

    const scrollToTable = (grade, subject) => {
        const key = `${grade}|||${subject ?? ''}`;
        const element = tableRefs.current[key];
        if (element) {
            const yOffset = -250;
            const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
            window.scrollTo({ top: y, behavior: 'smooth' });
        }
    };

    const handleNavButtonClick = (grade) => {
        const subjects = getSubjectsForGrade(grade);
        if (subjects.length > 1) {
            setShowSubjectPopup(prev => prev === grade ? null : grade);
        } else {
            scrollToTable(grade, subjects[0]);
            setShowSubjectPopup(null);
        }
    };

    const handleMouseEnter = (teacherIndex, time, day, gradeSubject) => {
        setTooltipVisible(`${time} - ${day} - ${teacherIndex} - ${gradeSubject}`);
    };

    const handleMouseLeave = () => {
        setTooltipVisible(null);
    };

    const handleTeacherClick = (teacherId) => {
        if (!hasEditPermission) return;

        if (showDropdown === teacherId) {
            setShowDropdown(null);
            setSearchTerm('');
        } else {
            setShowDropdown(teacherId);
            setSearchTerm('');
        }
    };

    const handleTeacherSelect = async (teacherId, selectedTeacher, currentTeacherName) => {
        const success = await updateTeacherAssignment(teacherId, selectedTeacher, currentTeacherName);
        if (success) {
            setShowDropdown(null);
            setSearchTerm('');
        }
    };

    const handleNoteDoubleClick = (teacherId, currentNote) => {
        if (!hasEditPermission) return;
        setEditingNote(teacherId);
        setEditValue(currentNote || '');
    };

    const handleSaveNote = async () => {
        if (editingNote) {
            const success = await updatePiketData(editingNote, 'note', editValue.trim());
            if (success) {
                setEditingNote(null);
                setEditValue('');
            }
        }
    };

    const handleCancelEdit = () => {
        setEditingTeacher(null);
        setEditingNote(null);
        setEditValue('');
        setShowDropdown(null);
        setSearchTerm('');
    };

    const handleKeyPress = (e, saveFunction) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            saveFunction();
        } else if (e.key === 'Escape') {
            handleCancelEdit();
        }
    };

    const getJakartaISOString = () => {
        const now = new Date();
        const jakartaOffset = 7 * 60;
        const jakartaTime = new Date(now.getTime() + (jakartaOffset * 60 * 1000));

        return jakartaTime.toISOString().replace(/Z$/, '+07:00');
    };


    const insertNewPiketRecord = async (time, day, grade, subject) => {
        try {
            const newRecord = {
                grade: grade,
                subject: subject || null,
                day: day,
                time: time,
                teacher_name: null,
                email: null,
                note: null,
                created_at: getJakartaISOString(),
                updated_at: getJakartaISOString(),
                first_class_date: null,
                updated_by: null
            };

            const { data, error } = await supabase
                .from('piket_schedule')
                .insert([newRecord])
                .select()
                .single();

            if (error) throw error;

            setPiketData(prev => [...prev, data]);
            return data.id;
        } catch (error) {
            console.error("Error inserting new piket record:", error);
            alert("Gagal menambahkan slot baru. Silakan coba lagi.");
            return null;
        }
    };

    const deleteNote = async (teacherId) => {
        const success = await updatePiketData(teacherId, 'note', null);
        if (success) {
            setTooltipVisible(null);
        }
    };

    const handleAddTeacherClick = async (time, day, grade, subject) => {
        if (!hasEditPermission) return;

        const newRecordId = await insertNewPiketRecord(time, day, grade, subject);
        if (newRecordId) {
            setTimeout(() => {
                setShowDropdown(newRecordId);
            }, 100);
        }
    };

    const filteredTeachers = teachers.filter(teacher =>
        teacher.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        teacher.email.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleAddNote = (teacherId) => {
        setEditingNote(teacherId);
        setEditValue('');
        setTooltipVisible(null);
    };

    const handleDeleteRecord = async (teacherId, teacherName) => {
        if (window.confirm(`Are you sure to delete ${teacherName} from database?`)) {
            await deleteTeacherData(teacherId);
            setPiketData(prev => prev.filter(item => item.id !== teacherId));
        }
    }

    return (
        <div style={styles.container}>
            <Navbar userEmail={user} onLogoutClick={onLogout} />
            {!hasEditPermission && (
                <div style={styles.readOnlyIndicator}>
                    View Only
                </div>
            )}

            <div style={styles.navigationContainer}>
                <span style={styles.jumpToLabel}>Jump to</span>
                <div style={styles.navigationButtons}>
                    {navGroups.filter(group => getSubjectsForGrade(group.name).length > 0).map((group, index) => {
                        const grade = group.name;
                        const subjects = getSubjectsForGrade(grade);
                        const hasMultipleSubjects = subjects.length > 1;
                        const isPopupOpen = showSubjectPopup === grade;
                        return (
                            <div
                                key={index}
                                style={{ position: 'relative' }}
                                ref={el => subjectPopupRef.current[grade] = el}
                            >
                                <button
                                    onClick={() => handleNavButtonClick(grade)}
                                    style={{
                                        ...styles.navButton,
                                        backgroundColor: colorVar(group.color),
                                        color: textColorVar(group.text_color),
                                        ...(hoveredNavButton === index ? styles.navButtonHover : {}),
                                        ...(isPopupOpen ? { boxShadow: '0 0 0 2px rgba(0,0,0,0.3)' } : {}),
                                    }}
                                    onMouseEnter={() => setHoveredNavButton(index)}
                                    onMouseLeave={() => setHoveredNavButton(null)}
                                >
                                    {grade}
                                    {hasMultipleSubjects && (
                                        <span style={{ marginLeft: '5px', fontSize: '10px' }}>
                                            {isPopupOpen ? '▲' : '▼'}
                                        </span>
                                    )}
                                </button>
                                {isPopupOpen && (
                                    <div style={styles.subjectPopup}>
                                        {subjects.map((subject, sIndex) => (
                                            <div
                                                key={sIndex}
                                                style={styles.subjectPopupItem}
                                                onClick={() => {
                                                    scrollToTable(grade, subject);
                                                    setShowSubjectPopup(null);
                                                }}
                                                onMouseEnter={e => e.currentTarget.style.backgroundColor = '#F3FAFF'}
                                                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'white'}
                                            >
                                                {subject || '(Tanpa Subject)'}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
                {hasEditPermission && (
                    <button
                        type="button"
                        className="cl-btn cl-btn--secondary cl-btn--sm"
                        onClick={() => setShowNavEditor(true)}
                    >
                        Atur Grup &amp; Navigasi
                    </button>
                )}
                {hasEditPermission && (
                    <button
                        type="button"
                        className="cl-btn cl-btn--secondary cl-btn--sm"
                        style={{ marginLeft: '8px' }}
                        onClick={() => setShowReminder(true)}
                    >
                        Reminder Slack
                    </button>
                )}
                {hasEditPermission && (
                    <button
                        type="button"
                        className="cl-btn cl-btn--secondary cl-btn--sm"
                        style={{ marginLeft: '8px' }}
                        onClick={() => setShowLayoutEditor(true)}
                    >
                        Atur Hari &amp; Waktu
                    </button>
                )}
            </div>

            {showLayoutEditor && hasEditPermission && (
                <PiketLayoutEditor
                    effective={effectiveLayout}
                    piketData={piketData}
                    userEmail={userEmail}
                    onClose={() => setShowLayoutEditor(false)}
                    onSaved={async () => { await Promise.all([fetchPiketData(), fetchLayoutConfig()]); }}
                />
            )}

            {showReminder && hasEditPermission && (
                <PiketReminderSettings userEmail={userEmail} onClose={() => setShowReminder(false)} />
            )}

            {showNavEditor && hasEditPermission && (
                <PiketNavEditor
                    effective={effectiveConfig}
                    piketData={piketData}
                    userEmail={userEmail}
                    onClose={() => setShowNavEditor(false)}
                    onSaved={async () => { await Promise.all([fetchPiketData(), fetchNavConfig()]); }}
                />
            )}

            <div style={{ ...styles.content, ...styles.contentWithNav }}>
                {gradeSubjects.map((gradeSubject, gsIndex) => (
                    <div
                        key={gsIndex}
                        ref={el => tableRefs.current[`${gradeSubject.grade}|||${gradeSubject.subject ?? ''}`] = el}
                        style={{ marginBottom: '4rem', marginTop: '75px' }}
                    >
                        <div style={styles.currentClassInfo}>
                            <h2 style={styles.currentClassMainTitle}>Jadwal Guru Piket</h2>
                            <h2 style={styles.classTitle}>
                                <span>Kelas</span>
                                <div style={{
                                    ...styles.gradeCircle,
                                    backgroundColor: colorVar(groupByName[gradeSubject.grade]?.color),
                                    color: textColorVar(groupByName[gradeSubject.grade]?.text_color),
                                    fontSize: gradeSubject.grade.length > 6 ? '11px' : (gradeSubject.grade.length > 3 ? '13px' : '16px'),
                                }}>{gradeSubject.grade}
                                </div>
                                <span>{gradeSubject.subject}</span>
                            </h2>
                        </div>

                        <div style={styles.tableContainer}>
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.tableHeaderFirst}>
                                            Jam/Hari
                                        </th>
                                        {dayNames.map((day, index) => (
                                            <th
                                                key={day}
                                                style={index === dayNames.length - 1 ? styles.tableHeaderLast : styles.tableHeaderCenter}
                                            >
                                                {day}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {timeSlots.map((time) => (
                                        <tr key={time}>
                                            <td style={styles.timeCell}>
                                                {time}
                                            </td>
                                            {dayNames.map((day, index) => {
                                                const teachers = getTeachersForSlot(time, day, gradeSubject.grade, gradeSubject.subject);
                                                const cellId = `${time}-${day}-${gradeSubject.grade}-${gradeSubject.subject}`;

                                                return (
                                                    <td
                                                        key={day}
                                                        style={index === dayNames.length - 1 ? styles.teacherCellLast : styles.teacherCell}
                                                    >
                                                        <div style={styles.cellContainer}>
                                                            {teachers.map((teacherData, teacherIndex) => {
                                                                const tooltipId = `${time} - ${day} - ${teacherIndex} - ${gradeSubject.grade} - ${gradeSubject.subject}`;
                                                                const hasNote = teacherData.note && teacherData.note.trim() !== '';
                                                                const isEditingThisNote = editingNote === teacherData.id;
                                                                const teacherHoverId = `${teacherData.id}-teacher`;
                                                                const isHoveredTeacher = hoveredTeacher === teacherHoverId;
                                                                const isDropdownOpen = showDropdown === teacherData.id;
                                                                const actionsContainerId = `${teacherData.id}-actions`;
                                                                const isHoveredActions = hoveredActionsContainer === actionsContainerId;

                                                                return (
                                                                    <div
                                                                        key={teacherIndex}
                                                                        style={teacherIndex === teachers.length - 1 ? styles.teacherRowContainerLast : styles.teacherRowContainer}
                                                                    >
                                                                        <div style={styles.tooltipContainer}>
                                                                            {!isDropdownOpen ? (
                                                                                <div
                                                                                    onMouseEnter={() => {
                                                                                        setHoveredTeacher(teacherHoverId);
                                                                                        setHoveredActionsContainer(actionsContainerId);
                                                                                        if (hasNote) handleMouseEnter(teacherIndex, time, day, `${gradeSubject.grade} - ${gradeSubject.subject}`);
                                                                                    }}
                                                                                    onMouseLeave={() => {
                                                                                        setHoveredTeacher(null);
                                                                                        setHoveredActionsContainer(null);
                                                                                        handleMouseLeave();
                                                                                    }}
                                                                                    style={{ position: 'relative' }}
                                                                                >
                                                                                    <span
                                                                                        style={{
                                                                                            ...(teacherIndex === teachers.length - 1 ?
                                                                                                (hasNote ? styles.teacherNameWithIconEditableLast : styles.teacherNameEditableLast) :
                                                                                                (hasNote ? styles.teacherNameWithIconEditable : styles.teacherNameEditable)
                                                                                            ),
                                                                                            ...(isHoveredTeacher ? styles.teacherNameEditableHover : {})
                                                                                        }}
                                                                                        onClick={() => handleTeacherClick(teacherData.id)}
                                                                                    >
                                                                                        {(isHoveredTeacher || isHoveredActions) && hasEditPermission && (
                                                                                            <div style={styles.editHint}>
                                                                                                Click to change teacher
                                                                                            </div>
                                                                                        )}
                                                                                        <div style={styles.nickName}>
                                                                                            {teacherData.nick_name || teacherData.teacher_name || '(Mohon diisi)'}
                                                                                        </div>
                                                                                        {hasNote && (
                                                                                            <span
                                                                                                style={{
                                                                                                    ...styles.infoIcon,
                                                                                                    ...(tooltipVisible === tooltipId ? styles.infoIconHover : {})
                                                                                                }}
                                                                                            >
                                                                                                ℹ️
                                                                                            </span>
                                                                                        )}
                                                                                        {(isHoveredTeacher || isHoveredActions) && hasEditPermission && (
                                                                                            <span style={{
                                                                                                ...styles.editIcon,
                                                                                                ...styles.editIconHover
                                                                                            }}>
                                                                                                ✏️
                                                                                            </span>
                                                                                        )}
                                                                                    </span>

                                                                                    {(isHoveredTeacher || isHoveredActions) && hasEditPermission && (
                                                                                        <div style={{
                                                                                            ...styles.noteActions,
                                                                                            pointerEvents: 'auto',
                                                                                            marginTop: 4
                                                                                        }}>
                                                                                            {!hasNote ? (
                                                                                                <>
                                                                                                    <button
                                                                                                        style={{
                                                                                                            ...styles.noteActionButton,
                                                                                                            ...styles.addNoteActionButton
                                                                                                        }}
                                                                                                        onClick={(e) => {
                                                                                                            e.stopPropagation();
                                                                                                            handleAddNote(teacherData.id);
                                                                                                        }}
                                                                                                    >
                                                                                                        + Note
                                                                                                    </button>
                                                                                                    <button
                                                                                                        style={{
                                                                                                            ...styles.noteActionButton,
                                                                                                            ...styles.deleteRecordAction
                                                                                                        }}
                                                                                                        onClick={async (e) => {
                                                                                                            e.stopPropagation();
                                                                                                            await handleDeleteRecord(teacherData.id, teacherData.teacher_name);
                                                                                                        }}
                                                                                                    >
                                                                                                        Delete Him/Her!
                                                                                                    </button>
                                                                                                </>

                                                                                            ) : (
                                                                                                <>
                                                                                                    <button
                                                                                                        style={{
                                                                                                            ...styles.noteActionButton,
                                                                                                            ...styles.editNoteActionButton
                                                                                                        }}
                                                                                                        onClick={(e) => {
                                                                                                            e.stopPropagation();
                                                                                                            handleNoteDoubleClick(teacherData.id, teacherData.note);
                                                                                                        }}
                                                                                                    >
                                                                                                        Edit
                                                                                                    </button>
                                                                                                    <button
                                                                                                        style={{
                                                                                                            ...styles.noteActionButton,
                                                                                                            ...styles.deleteNoteActionButton
                                                                                                        }}
                                                                                                        onClick={(e) => {
                                                                                                            e.stopPropagation();
                                                                                                            if (window.confirm('Are you sure you want to delete this note?')) {
                                                                                                                deleteNote(teacherData.id);
                                                                                                            }
                                                                                                        }}
                                                                                                    >
                                                                                                        Delete
                                                                                                    </button>
                                                                                                </>
                                                                                            )}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            ) : (
                                                                                <div
                                                                                    style={styles.teacherDropdown}
                                                                                    ref={el => dropdownRef.current[teacherData.id] = el}
                                                                                >
                                                                                    <div style={styles.dropdownButton}>
                                                                                        <span>{teacherData.nick_name || teacherData.teacher_name || "Select Teacher"}</span>
                                                                                        <span>▼</span>
                                                                                    </div>
                                                                                    <div style={styles.dropdownList}>
                                                                                        <input
                                                                                            type="text"
                                                                                            placeholder="Search teachers..."
                                                                                            value={searchTerm}
                                                                                            onChange={(e) => setSearchTerm(e.target.value)}
                                                                                            style={styles.dropdownSearch}
                                                                                            autoFocus
                                                                                        />
                                                                                        {filteredTeachers.map((teacher, idx) => (
                                                                                            <div
                                                                                                key={idx}
                                                                                                style={{
                                                                                                    ...styles.dropdownItem,
                                                                                                    ...(hoveredTeacher === `dropdown-${idx}` ? styles.dropdownItemHover : {})
                                                                                                }}
                                                                                                onMouseEnter={() => setHoveredTeacher(`dropdown-${idx}`)}
                                                                                                onMouseLeave={() => setHoveredTeacher(null)}
                                                                                                onClick={() => handleTeacherSelect(
                                                                                                    teacherData.id,
                                                                                                    teacher,
                                                                                                    teacherData.teacher_name
                                                                                                )}
                                                                                            >
                                                                                                <div style={{ fontWeight: '600' }}>
                                                                                                    {teacher.name}
                                                                                                </div>
                                                                                                <div style={{ fontSize: '12px', color: '#5E6C84' }}>
                                                                                                    {teacher.email}
                                                                                                </div>
                                                                                            </div>
                                                                                        ))}
                                                                                        {filteredTeachers.length === 0 && (
                                                                                            <div style={{ ...styles.dropdownItem, color: '#5E6C84', fontStyle: 'italic' }}>
                                                                                                No teachers found
                                                                                            </div>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                            {tooltipVisible === tooltipId && hasNote && !isEditingThisNote && (
                                                                                <div
                                                                                    style={{
                                                                                        ...styles.tooltipEditable,
                                                                                        ...(hoveredTooltip === tooltipId ? styles.tooltipEditableHover : {})
                                                                                    }}
                                                                                    onMouseEnter={() => setHoveredTooltip(tooltipId)}
                                                                                    onMouseLeave={() => setHoveredTooltip(null)}
                                                                                    onDoubleClick={() => handleNoteDoubleClick(teacherData.id, teacherData.note)}
                                                                                >
                                                                                    {teacherData.note}
                                                                                    <div style={styles.tooltipArrow}></div>
                                                                                    {hoveredTooltip === tooltipId && hasEditPermission && (
                                                                                        <div style={{
                                                                                            fontSize: '10px',
                                                                                            marginTop: '4px',
                                                                                            opacity: 0.8
                                                                                        }}>
                                                                                            Double-click to edit note
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            )}

                                                                            {isEditingThisNote && (
                                                                                <div style={styles.tooltip}>
                                                                                    <textarea
                                                                                        value={editValue}
                                                                                        onChange={(e) => setEditValue(e.target.value)}
                                                                                        onKeyDown={(e) => handleKeyPress(e, handleSaveNote)}
                                                                                        style={styles.editTextarea}
                                                                                        autoFocus
                                                                                        placeholder="Enter note here..."
                                                                                    />
                                                                                    <div style={styles.editButtons}>
                                                                                        <button
                                                                                            onClick={handleSaveNote}
                                                                                            style={{ ...styles.editButton, ...styles.saveButton }}
                                                                                        >
                                                                                            ✓
                                                                                        </button>
                                                                                        <button
                                                                                            onClick={handleCancelEdit}
                                                                                            style={{ ...styles.editButton, ...styles.cancelButton }}
                                                                                        >
                                                                                            ✕
                                                                                        </button>
                                                                                    </div>
                                                                                    <div style={styles.tooltipArrow}></div>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}

                                                            {hasEditPermission && (
                                                                <div style={styles.addTeacherContainer}>
                                                                    <button
                                                                        style={{
                                                                            ...styles.addTeacherButton,
                                                                            ...(hoveredEmptyCell === cellId ? styles.addTeacherButtonHover : {})
                                                                        }}
                                                                        onMouseEnter={() => setHoveredEmptyCell(cellId)}
                                                                        onMouseLeave={() => setHoveredEmptyCell(null)}
                                                                        onClick={() => handleAddTeacherClick(time, day, gradeSubject.grade, gradeSubject.subject)}
                                                                    >
                                                                        + Add Teacher
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default PiketSchedule;