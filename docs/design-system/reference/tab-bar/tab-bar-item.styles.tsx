import styled from "styled-components";
import {
  colors,
  opacity,
  radius,
  shadow,
  spacing,
  stroke,
  textStyles,
  toCSS
} from "design-system/foundation";
import { TabBarItemVariant } from "./tab-bar-item.types";

const UNDERLINE_RADIUS = "4px";

export const TAB_TRANSITION = "0.25s ease";

export const underlineIndicatorStyles = `
  height: 4px;
  border-radius: ${UNDERLINE_RADIUS} ${UNDERLINE_RADIUS} 0 0;
  background: ${colors.bg.base.primary};
`;

export const buttonIndicatorStyles = `
  border-radius: ${radius.sm};
  background: ${colors.bg.base.default};
  box-shadow: inset 0 0 0 ${stroke.xs} ${colors.border.state.default},
    ${shadow.xs};
`;

const underlineStyles = (active: boolean) => `
  ${toCSS(textStyles.caption.caption6)}
  flex-direction: column;
  justify-content: flex-end;
  gap: ${spacing.xl};
  min-height: 40px;
  padding: 0;
  color: ${active ? colors.text.state.brandDefault : colors.text.base.secondary};
`;

const buttonStyles = (active: boolean, filled: boolean) => `
  ${toCSS(textStyles.body.body4Bold)}
  flex-direction: row;
  padding: ${spacing.lg} ${spacing["2xl"]};
  color: ${active ? colors.text.base.primary : colors.text.base.secondary};
  ${filled ? buttonIndicatorStyles : `border-radius: ${radius.sm};`}

  ${
    active
      ? ""
      : `
        &:hover:not(:disabled) {
          background: ${colors.bg.brand.secondarySoft};
        }
      `
  }
`;

export const TabBarItemContainer = styled.button<{
  $variant: TabBarItemVariant;
  $active: boolean;
  $filled: boolean;
}>`
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  display: inline-flex;
  align-items: stretch;
  margin: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  white-space: nowrap;
  transition:
    color ${TAB_TRANSITION},
    background-color ${TAB_TRANSITION};

  ${({ $variant, $active, $filled }) =>
    $variant === "underline"
      ? underlineStyles($active)
      : buttonStyles($active, $filled)}

  &:disabled {
    cursor: not-allowed;
    opacity: ${opacity.disabled};
  }

  &:focus-visible {
    outline: ${stroke.md} solid ${colors.border.state.focus};
    outline-offset: ${stroke.md};
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const TabBarItemContent = styled.span<{ $variant: TabBarItemVariant }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: ${spacing.md};
  padding: ${({ $variant }) =>
    $variant === "underline" ? `0 ${spacing.xl}` : "0"};

  .icon {
    font-size: 20px;
    line-height: 1;
  }
`;

export const TabBarItemUnderline = styled.span<{ $filled: boolean }>`
  display: block;
  ${underlineIndicatorStyles}
  ${({ $filled }) => ($filled ? "" : "background: transparent;")}
`;
