import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

/**
 * Colearn-DS styled select. Drop-in for native <select>:
 *   <Select value={v} onChange={(e) => set(e.target.value)}>
 *     <option value="">All</option> ...
 *   </Select>
 * (onChange receives a native-like event: { target: { value } }). Options can also be passed via `options`.
 * The native option list is rendered by the OS and cannot be styled, hence this component.
 */
const Select = ({
    value,
    onChange,
    children,
    options: optionsProp,
    placeholder = 'Pilih...',
    disabled = false,
    className = '',
    triggerClassName = '',
    style,
    id,
    name,
    'aria-label': ariaLabel,
    align = 'left',
}) => {
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const rootRef = useRef(null);
    const listRef = useRef(null);
    const triggerRef = useRef(null);
    const [menuPos, setMenuPos] = useState(null);
    const listId = useId();

    const options = useMemo(() => {
        if (optionsProp) return optionsProp;
        const flatten = (nodes) => React.Children.toArray(nodes).flatMap((c) => (
            React.isValidElement(c) && c.type === React.Fragment ? flatten(c.props.children) : [c]
        ));
        return flatten(children)
            .filter((c) => React.isValidElement(c) && c.type === 'option')
            .map((c) => ({
                value: c.props.value !== undefined ? String(c.props.value) : React.Children.toArray(c.props.children).join(''),
                label: React.Children.toArray(c.props.children).join(''),
                disabled: !!c.props.disabled,
            }));
    }, [children, optionsProp]);

    const selectedIndex = options.findIndex((o) => String(o.value) === String(value ?? ''));
    const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

    const close = useCallback(() => { setOpen(false); setActiveIndex(-1); }, []);

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => {
            if (rootRef.current?.contains(e.target) || listRef.current?.contains(e.target)) return;
            close();
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
    }, [open, close]);

    // Menu is portaled to <body> (position: fixed) so modals / scroll wrappers with overflow can't clip it
    const place = useCallback(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const anchor = trigger.closest('.filter-dropdown') || trigger;
        const r = anchor.getBoundingClientRect();
        const menuH = Math.min(listRef.current?.scrollHeight || 0, 280) + 8;
        const below = window.innerHeight - r.bottom;
        const flip = below < menuH + 8 && r.top > below;
        setMenuPos({
            left: align === 'right' ? undefined : Math.max(8, Math.min(r.left, window.innerWidth - 8 - r.width)),
            right: align === 'right' ? Math.max(8, window.innerWidth - r.right) : undefined,
            top: flip ? undefined : r.bottom + 4,
            bottom: flip ? window.innerHeight - r.top + 4 : undefined,
            minWidth: r.width,
        });
    }, [align]);

    useLayoutEffect(() => {
        if (!open) { setMenuPos(null); return undefined; }
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
    }, [open, place]);

    useEffect(() => {
        if (open && activeIndex >= 0) {
            listRef.current?.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
        }
    }, [open, activeIndex]);

    const choose = (opt) => {
        if (opt.disabled) return;
        if (String(opt.value) !== String(value ?? '')) {
            onChange?.({ target: { value: opt.value, name } });
        }
        close();
    };

    const openList = () => {
        if (disabled) return;
        setOpen(true);
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : options.findIndex((o) => !o.disabled));
    };

    const move = (step) => {
        if (!options.length) return;
        let i = activeIndex;
        for (let n = 0; n < options.length; n += 1) {
            i = (i + step + options.length) % options.length;
            if (!options[i].disabled) break;
        }
        setActiveIndex(i);
    };

    const onKeyDown = (e) => {
        if (disabled) return;
        switch (e.key) {
            case 'ArrowDown': e.preventDefault(); open ? move(1) : openList(); break;
            case 'ArrowUp': e.preventDefault(); open ? move(-1) : openList(); break;
            case 'Home': if (open) { e.preventDefault(); setActiveIndex(options.findIndex((o) => !o.disabled)); } break;
            case 'End': if (open) { e.preventDefault(); setActiveIndex(options.length - 1); } break;
            case 'Enter':
            case ' ':
                e.preventDefault();
                if (!open) openList();
                else if (activeIndex >= 0) choose(options[activeIndex]);
                break;
            case 'Escape': if (open) { e.preventDefault(); close(); } break;
            case 'Tab': if (open) close(); break;
            default: {
                if (e.key.length === 1 && /\S/.test(e.key)) {
                    const k = e.key.toLowerCase();
                    const from = open ? activeIndex : selectedIndex;
                    const hit = [...options.keys()]
                        .map((n) => (n + from + 1) % options.length)
                        .find((n) => !options[n].disabled && String(options[n].label).toLowerCase().startsWith(k));
                    if (hit !== undefined) { if (!open) openList(); setActiveIndex(hit); }
                }
            }
        }
    };

    return (
        <div ref={rootRef} className={`cl-select ${open ? 'is-open' : ''} ${className}`} style={style}>
            <button
                type="button"
                id={id}
                ref={triggerRef}
                className={`cl-select-trigger ${triggerClassName}`}
                role="combobox"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={listId}
                aria-label={ariaLabel}
                disabled={disabled}
                onClick={() => (open ? close() : openList())}
                onKeyDown={onKeyDown}
            >
                <span className={`cl-select-value ${selected ? '' : 'is-placeholder'}`}>
                    {selected ? selected.label : placeholder}
                </span>
                <ChevronDown size={16} className="cl-select-chevron" aria-hidden="true" />
            </button>
            {open && createPortal(
                <ul
                    ref={listRef}
                    id={listId}
                    role="listbox"
                    className="cl-select-menu"
                    style={menuPos || { visibility: 'hidden', top: 0, left: 0 }}
                >
                    {options.map((opt, i) => {
                        const isSel = i === selectedIndex;
                        return (
                            <li
                                key={`${opt.value}-${i}`}
                                role="option"
                                aria-selected={isSel}
                                aria-disabled={opt.disabled || undefined}
                                className={`cl-select-option ${isSel ? 'is-selected' : ''} ${i === activeIndex ? 'is-active' : ''} ${opt.disabled ? 'is-disabled' : ''}`}
                                onMouseEnter={() => !opt.disabled && setActiveIndex(i)}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => choose(opt)}
                            >
                                <span>{opt.label}</span>
                                {isSel && <Check size={16} aria-hidden="true" />}
                            </li>
                        );
                    })}
                </ul>
            ,
                document.body
            )}
        </div>
    );
};

export default Select;
