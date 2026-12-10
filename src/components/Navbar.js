import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import '../App.css';
import { supabase } from '../lib/supabaseClient.mjs';
import { usePermissions } from '../contexts/PermissionContext';
import NotificationBell from './NotificationBell';

const chevronDownIcon = 'https://media.sessions.colearn.id/assets/other/images/2025-06-25T20:32:01.647Z-Chevron Down.png';
const chevronUpIcon = 'https://media.sessions.colearn.id/assets/other/images/2025-06-25T21:02:44.917Z-Chevron Up.png';

const Navbar = ({ userEmail, onLoginClick, isLoggedIn, onLogoutClick }) => {
    const [showMenu, setShowMenu] = useState(false);
    const [userAvatar, setUserAvatar] = useState(null);
    const menuRef = useRef();
    const navigate = useNavigate();
    const { canView } = usePermissions();

    const go = (path) => { navigate(path); setShowMenu(false); };
    const menuKey = (action) => (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action(); }
    };
    const displayName = userAvatar
        ? (userAvatar.last_name || userAvatar.first_name || userEmail?.email)
        : (userEmail?.displayName || userEmail?.email);
    const menuItems = [
        { path: '/', label: 'Home', feature: null },
        { path: '/individual-schedule', label: 'Individual Schedule', feature: 'individual_schedule' },
        { path: '/piket-schedule', label: 'Piket Schedule', feature: 'piket_schedule' },
        { path: '/teacher-assignment', label: 'Teacher Assignment', feature: 'teacher_assignment' },
        { path: '/teacher-utilization', label: 'Teacher Utilization', feature: 'teacher_utilization' },
        { path: '/in-class-assessment', label: 'In Class Assessment', feature: 'in_class_assessment' },
        { path: '/teacher-monitoring', label: 'Teacher Monitoring', feature: 'teacher_monitoring' },
        { path: '/attendance-portal', label: 'Attendance & Stickiness', feature: 'attendance_portal' },
        { path: '/data-management', label: 'Data Management', feature: 'data_management' },
    ].filter(item => !item.feature || canView(item.feature));

    useEffect(() => {
        function handleClickOutside(event) {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setShowMenu(false);
            }
        }

        if (showMenu) {
            document.addEventListener("mousedown", handleClickOutside);
        }

        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [showMenu]);

    useEffect(() => {
        // `userEmail` is actually the Firebase user object on most pages
        const email = typeof userEmail === 'string' ? userEmail : userEmail?.email;
        if (!email) return;

        supabase
            .from('avatars')
            .select('first_name, last_name, url')
            .eq('email', email)
            .maybeSingle()
            .then(({ data }) => setUserAvatar(data));
    }, [userEmail]);

    return (
        <nav className="navbar" aria-label="Main navigation">
            <div
                className="navbar-left"
                role="link"
                tabIndex={0}
                onClick={() => go('/')}
                onKeyDown={menuKey(() => go('/'))}
            >
                <img
                    src="https://media.sessions.colearn.id/assets/other/images/2025-06-30T03:14:43.279Z-unnamed-4.png"
                    alt="Colearn logo"
                    className="navbar-logo"
                />
                <span className="navbar-title">Teacher Portal</span>
            </div>
            <div className="navbar-right">
                <NotificationBell userEmail={userEmail} />
                <span className="navbar-user">{displayName ? `Halo, ${displayName}` : 'Halo!'}</span>
                <img
                    className="user-profile-photo"
                    src={userAvatar ? userAvatar.url : userEmail?.photoURL}
                    alt={displayName ? `Foto profil ${displayName}` : 'Foto profil'}
                />
                <div ref={menuRef} style={{ position: 'relative', display: 'inline-block' }}>
                    <button
                        type="button"
                        className="navbar-profile-btn"
                        aria-haspopup="menu"
                        aria-expanded={showMenu}
                        aria-label={showMenu ? 'Tutup menu' : 'Buka menu'}
                        onClick={() => setShowMenu(prev => !prev)}
                    >
                        <img
                            className="navbar-profile"
                            src={showMenu ? chevronUpIcon : chevronDownIcon}
                            alt=""
                        />
                    </button>
                    {showMenu && (
                        <ul className="navbar-dropdown-menu" role="menu">
                            {menuItems.map(item => (
                                <li
                                    key={item.path}
                                    role="menuitem"
                                    tabIndex={0}
                                    onClick={() => go(item.path)}
                                    onKeyDown={menuKey(() => go(item.path))}
                                >
                                    {item.label}
                                </li>
                            ))}
                            <li
                                className="navbar-dropdown-logout"
                                role="menuitem"
                                tabIndex={0}
                                onClick={onLogoutClick}
                                onKeyDown={menuKey(onLogoutClick)}
                            >
                                Log Out
                            </li>
                        </ul>
                    )}
                </div>
            </div>
        </nav>
    );
}

export default Navbar;
