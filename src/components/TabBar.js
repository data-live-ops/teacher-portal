import React, { useRef, useState, useCallback, useEffect, useLayoutEffect } from 'react';

/**
 * Port of the Colearn design-system TabBar
 * (colearn_id_frontend/src/design-system/components/tab-bar).
 *
 *   <TabBar items={[{ value, label, icon?, badge?, badgeTone?, disabled? }]}
 *           value={active} onChange={setActive} variant="underline" | "button" fullWidth />
 *
 * - "underline": 4px brand indicator that slides under the active tab.
 * - "button":    filled pill that slides behind the active tab.
 * - role=tablist/tab, roving tabindex, ArrowLeft/ArrowRight skip disabled tabs.
 * - `icon` is a React node (we use lucide icons, DS uses its icon font).
 * - `badgeTone`: "alert" (DS default, red) | "neutral" (soft, for plain counts).
 */
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const sameRect = (a, b) =>
    a === b || (!!a && !!b && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height);

const TabBar = ({
    items,
    value,
    onChange,
    variant = 'underline',
    fullWidth = false,
    className = '',
    'aria-label': ariaLabel,
}) => {
    const listRef = useRef(null);
    const [indicator, setIndicator] = useState(null);
    const [animate, setAnimate] = useState(false);

    const activeIndex = items.findIndex((i) => i.value === value);
    const enabled = items.filter((i) => !i.disabled);
    const focusableValue = enabled.some((i) => i.value === value) ? value : enabled[0]?.value;

    const measure = useCallback(() => {
        const tab = listRef.current?.querySelectorAll('[role="tab"]')[activeIndex];
        const next = tab
            ? { left: tab.offsetLeft, top: tab.offsetTop, width: tab.offsetWidth, height: tab.offsetHeight }
            : null;
        setIndicator((prev) => (sameRect(prev, next) ? prev : next));
    }, [activeIndex]);

    useIsoLayoutEffect(measure, [measure, items]);

    useEffect(() => {
        const list = listRef.current;
        if (!list) return undefined;
        if (typeof ResizeObserver === 'undefined') {
            window.addEventListener('resize', measure);
            return () => window.removeEventListener('resize', measure);
        }
        const observer = new ResizeObserver(measure);
        observer.observe(list);
        Array.from(list.children).forEach((child) => observer.observe(child));
        return () => observer.disconnect();
    }, [measure, items]);

    // Avoid animating the very first placement
    useEffect(() => {
        if (!indicator || animate) return undefined;
        const frame = requestAnimationFrame(() => setAnimate(true));
        return () => cancelAnimationFrame(frame);
    }, [indicator, animate]);

    const select = (next) => { if (next !== value) onChange(next); };

    const onKeyDown = (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        if (enabled.length === 0) return;
        e.preventDefault();
        const step = e.key === 'ArrowRight' ? 1 : -1;
        const current = enabled.findIndex((i) => i.value === value);
        const nextIndex = current === -1
            ? (step > 0 ? 0 : enabled.length - 1)
            : (current + step + enabled.length) % enabled.length;
        const next = enabled[nextIndex];
        select(next.value);
        listRef.current?.querySelectorAll('[role="tab"]')[items.indexOf(next)]?.focus();
    };

    return (
        <div
            ref={listRef}
            role="tablist"
            aria-label={ariaLabel}
            className={`cl-tabbar cl-tabbar--${variant} ${fullWidth ? 'cl-tabbar--full' : ''} ${className}`}
            onKeyDown={onKeyDown}
        >
            {indicator && (
                <span
                    aria-hidden="true"
                    data-testid="tab-bar-indicator"
                    className={`cl-tabbar-indicator ${animate ? 'is-animated' : ''}`}
                    style={{
                        width: indicator.width,
                        height: variant === 'button' ? indicator.height : undefined,
                        transform: variant === 'button'
                            ? `translate(${indicator.left}px, ${indicator.top}px)`
                            : `translateX(${indicator.left}px)`,
                    }}
                />
            )}
            {items.map((item) => {
                const active = item.value === value;
                return (
                    <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        disabled={item.disabled}
                        tabIndex={item.value === focusableValue ? 0 : -1}
                        className={`cl-tab ${active ? 'is-active' : ''} ${active && !indicator ? 'is-filled' : ''}`}
                        onClick={() => select(item.value)}
                    >
                        <span className="cl-tab-content">
                            {item.icon && <span className="cl-tab-icon" aria-hidden="true">{item.icon}</span>}
                            <span>{item.label}</span>
                            {item.badge !== undefined && item.badge !== null && (
                                <span className={`cl-tab-badge cl-tab-badge--${item.badgeTone || 'alert'}`}>{item.badge}</span>
                            )}
                        </span>
                        {variant === 'underline' && <span className="cl-tab-underline" aria-hidden="true" />}
                    </button>
                );
            })}
        </div>
    );
};

export default TabBar;
