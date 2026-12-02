import React from "react";
import { TabBarItem } from "./tab-bar-item/tab-bar-item";
import { TabBarContainer, TabBarIndicator } from "./tab-bar.styles";
import { TabBarProps } from "./tab-bar.types";

interface IndicatorRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

const sameRect = (a: IndicatorRect | null, b: IndicatorRect | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.left === b.left &&
    a.top === b.top &&
    a.width === b.width &&
    a.height === b.height);

export const TabBar: React.FC<TabBarProps> = ({
  items,
  value,
  onChange,
  variant = "underline",
  fullWidth = false,
  "aria-label": ariaLabel
}) => {
  const listRef = React.useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = React.useState<IndicatorRect | null>(null);
  const [animate, setAnimate] = React.useState(false);

  const activeIndex = items.findIndex((item) => item.value === value);
  const enabled = items.filter((item) => !item.disabled);
  const focusableValue = enabled.some((item) => item.value === value)
    ? value
    : enabled[0]?.value;

  const measure = React.useCallback(() => {
    const tab =
      listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[
        activeIndex
      ];
    const next = tab
      ? {
          left: tab.offsetLeft,
          top: tab.offsetTop,
          width: tab.offsetWidth,
          height: tab.offsetHeight
        }
      : null;
    setIndicator((prev) => (sameRect(prev, next) ? prev : next));
  }, [activeIndex]);

  useIsomorphicLayoutEffect(measure, [measure, items]);

  React.useEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    Array.from(list.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [measure, items]);

  React.useEffect(() => {
    if (!indicator || animate) return undefined;
    const frame = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(frame);
  }, [indicator, animate]);

  const select = (next: string) => {
    if (next !== value) onChange(next);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (enabled.length === 0) return;
    event.preventDefault();

    const step = event.key === "ArrowRight" ? 1 : -1;
    const current = enabled.findIndex((item) => item.value === value);
    const nextIndex =
      current === -1
        ? step > 0
          ? 0
          : enabled.length - 1
        : (current + step + enabled.length) % enabled.length;
    const next = enabled[nextIndex];

    select(next.value);
    listRef.current
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      [items.indexOf(next)]?.focus();
  };

  return (
    <TabBarContainer
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      $variant={variant}
      $fullWidth={fullWidth}
      onKeyDown={handleKeyDown}
    >
      {indicator && (
        <TabBarIndicator
          data-testid="tab-bar-indicator"
          aria-hidden="true"
          $variant={variant}
          $animate={animate}
          style={{
            width: indicator.width,
            height: variant === "button" ? indicator.height : undefined,
            transform:
              variant === "button"
                ? `translate(${indicator.left}px, ${indicator.top}px)`
                : `translateX(${indicator.left}px)`
          }}
        />
      )}
      {items.map((item) => (
        <TabBarItem
          key={item.value}
          label={item.label}
          icon={item.icon}
          badge={item.badge}
          disabled={item.disabled}
          variant={variant}
          active={item.value === value}
          showIndicator={!indicator}
          tabIndex={item.value === focusableValue ? 0 : -1}
          onClick={() => select(item.value)}
        />
      ))}
    </TabBarContainer>
  );
};
