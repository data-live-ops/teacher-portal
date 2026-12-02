import styled from "styled-components";
import { colors, radius, spacing, stroke } from "design-system/foundation";
import { TabBarItemVariant } from "./tab-bar-item/tab-bar-item.types";
import {
  TAB_TRANSITION,
  buttonIndicatorStyles,
  underlineIndicatorStyles
} from "./tab-bar-item/tab-bar-item.styles";

const underlineStyles = `
  box-shadow: inset 0 -${stroke.xs} 0 ${colors.border.state.default};
`;

const buttonStyles = `
  gap: ${spacing.sm};
  padding: ${spacing.sm};
  border-radius: ${radius.lg};
  background: ${colors.bg.base.disabled};
`;

const fullWidthStyles = (variant: TabBarItemVariant) => `
  display: flex;
  width: 100%;
  ${
    variant === "button"
      ? `
    & > [role="tab"] {
      flex: 1;
      justify-content: center;
    }
  `
      : ""
  }
`;

export const TabBarContainer = styled.div<{
  $variant: TabBarItemVariant;
  $fullWidth: boolean;
}>`
  position: relative;
  box-sizing: border-box;
  display: inline-flex;
  align-items: stretch;
  ${({ $variant }) =>
    $variant === "underline" ? underlineStyles : buttonStyles}
  ${({ $variant, $fullWidth }) => ($fullWidth ? fullWidthStyles($variant) : "")}
`;

export const TabBarIndicator = styled.span<{
  $variant: TabBarItemVariant;
  $animate: boolean;
}>`
  position: absolute;
  left: 0;
  z-index: 0;
  pointer-events: none;
  ${({ $variant }) =>
    $variant === "underline"
      ? `bottom: 0; ${underlineIndicatorStyles}`
      : `top: 0; ${buttonIndicatorStyles}`}
  transition: ${({ $animate }) =>
    $animate
      ? `transform ${TAB_TRANSITION}, width ${TAB_TRANSITION}, height ${TAB_TRANSITION}`
      : "none"};

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
