import React from 'react';

/**
 * Port Colearn-DS `design-system/components/checkbox` (kotak 20px, radius xs, centang putih beranimasi).
 * Memakai <input type="checkbox"> asli (tersembunyi secara visual) di dalam <label>, jadi keyboard,
 * klik pada label, dan pembaca layar bekerja bawaan. Gaya: `.cl-checkbox*` di src/styles/ui.css.
 *
 *   <Checkbox checked={v} onChange={(checked) => setV(checked)}>Reminder aktif</Checkbox>
 *   <Checkbox aria-label="Pilih baris" checked={v} onChange={setV} />   // tanpa teks
 */
const Checkbox = ({ checked = false, onChange, disabled = false, children, className = '', 'aria-label': ariaLabel, id, name }) => (
    <label className={`cl-checkbox${disabled ? ' is-disabled' : ''} ${className}`.trim()}>
        <input
            type="checkbox"
            className="cl-checkbox__input"
            id={id}
            name={name}
            checked={checked}
            disabled={disabled}
            aria-label={ariaLabel}
            onChange={(e) => onChange?.(e.target.checked)}
        />
        <span className="cl-checkbox__box" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
                <path d="M6.6 12.18 L10.91 16.21 L17.4 7.79" pathLength="1" stroke="currentColor" strokeWidth="4.14"
                    strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        </span>
        {children != null && <span className="cl-checkbox__label">{children}</span>}
    </label>
);

export default Checkbox;
