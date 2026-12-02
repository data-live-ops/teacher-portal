import styled from "styled-components";
import { colors, spacing, textStyles } from "design-system/foundation";
import { BadgeStatus, BadgeVariant, BadgeSize } from "./badge-status.types";

const statusColors: Record<
  BadgeStatus,
  { bg: string; text: string; icon: string }
> = {
  neutral: {
    bg: colors.bg.neutral.secondarySoft,
    text: colors.text.semantic.neutral,
    icon: colors.icon.semantic.neutral
  },
  information: {
    bg: colors.bg.information.secondarySoft,
    text: colors.text.semantic.information,
    icon: colors.icon.semantic.information
  },
  warning: {
    bg: colors.bg.warning.secondarySoft,
    text: colors.text.semantic.warning,
    icon: colors.icon.semantic.warning
  },
  success: {
    bg: colors.bg.success.secondarySoft,
    text: colors.text.semantic.success,
    icon: colors.icon.semantic.success
  },
  error: {
    bg: colors.bg.error.secondarySoft,
    text: colors.text.semantic.error,
    icon: colors.icon.semantic.error
  },
  disabled: {
    bg: colors.bg.base.disabled,
    text: colors.text.base.secondary,
    icon: colors.icon.base.secondary
  }
};

const sizeStyles: Record<
  BadgeSize,
  {
    fontSize: string;
    lineHeight: string;
    fontWeight: number;
    fontFamily: string;
    iconSize: string;
  }
> = {
  sm: {
    fontSize: textStyles.body.body5Bold.fontSize,
    lineHeight: textStyles.body.body5Bold.lineHeight,
    fontWeight: textStyles.body.body5Bold.fontWeight,
    fontFamily: textStyles.body.body5Bold.fontFamily,
    iconSize: "16px"
  },
  md: {
    fontSize: textStyles.body.body4Bold.fontSize,
    lineHeight: textStyles.body.body4Bold.lineHeight,
    fontWeight: textStyles.body.body4Bold.fontWeight,
    fontFamily: textStyles.body.body4Bold.fontFamily,
    iconSize: "20px"
  }
};

export const BadgeContainer = styled.span<{
  $status: BadgeStatus;
  $variant: BadgeVariant;
  $size: BadgeSize;
}>`
  display: inline-flex;
  align-items: center;
  gap: ${spacing.sm};
  border-radius: 999px;
  color: ${({ $status }) => statusColors[$status].text};
  font-family: ${({ $size }) => sizeStyles[$size].fontFamily};
  font-size: ${({ $size }) => sizeStyles[$size].fontSize};
  line-height: ${({ $size }) => sizeStyles[$size].lineHeight};
  font-weight: ${({ $size }) => sizeStyles[$size].fontWeight};

  ${({ $variant, $status }) =>
    $variant === "basic"
      ? `
          background: ${statusColors[$status].bg};
          padding: ${spacing.xs} ${spacing.md};
        `
      : `
          background: transparent;
          padding: 0;
        `}

  .icon {
    color: ${({ $status }) => statusColors[$status].icon};
    font-size: ${({ $size }) => sizeStyles[$size].iconSize};
    display: inline-flex;
    align-items: center;
    line-height: 1;
  }
`;
