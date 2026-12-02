// === Bonus Course Schedule Table (Grade 12) ===

export const BonusCourseTitle = styled.h3`
  margin: 0;
  font-family: ${textStyles.body.body4Bold.fontFamily};
  font-size: ${textStyles.body.body4Bold.fontSize};
  line-height: ${textStyles.body.body4Bold.lineHeight};
  font-weight: ${textStyles.body.body4Bold.fontWeight};
  color: ${colors.text.base.primary};
`;

export const ScheduleTableWrapper = styled.div`
  overflow-x: auto;
  border-radius: ${radius.xs};
  border: ${stroke.xs} solid ${colors.border.state.default};
  max-width: 100%;
`;

export const ScheduleTable = styled.table`
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;

  @media (max-width: 767px) {
    width: 480px;
  }
`;

export const ScheduleTableHeader = styled.tr`
  background: ${colors.bg.base.primary};
`;

const scheduleHeaderBase = `
  padding: ${spacing.md} ${spacing.xl};
  font-family: ${textStyles.caption.caption7.fontFamily};
  font-size: ${textStyles.caption.caption7.fontSize};
  line-height: ${textStyles.caption.caption7.lineHeight};
  font-weight: ${textStyles.caption.caption7.fontWeight};
  color: ${colors.text.base.invert};
  text-align: center;
  white-space: nowrap;
`;

export const ScheduleTableHeaderDayCell = styled.th`
  ${scheduleHeaderBase}
  width: 120px;
  box-sizing: border-box;
  position: sticky;
  left: 0;
  z-index: 2;
  background: ${colors.bg.base.primary};

  @media (max-width: 767px) {
    box-shadow: 6px 0 6px rgba(0, 0, 0, 0.06);
  }
`;

export const ScheduleTableHeaderCell = styled.th`
  ${scheduleHeaderBase}

  @media (max-width: 767px) {
    box-sizing: border-box;

    &:nth-child(2) {
      width: 160px;
    }
    &:nth-child(3) {
      width: 200px;
    }
  }
`;

export const ScheduleTableRow = styled.tr<{ $alt?: boolean }>`
  background: ${({ $alt }) =>
    $alt ? colors.bg.base.disabled : colors.bg.base.default};

  td {
    border-bottom: ${stroke.xs} solid ${colors.border.state.default};
  }

  &:last-child td {
    border-bottom: none;
  }
`;

export const ScheduleTableDayCell = styled.td<{
  $alt?: boolean;
  $isLast?: boolean;
}>`
  && {
    border-bottom: none;
  }
  padding: ${spacing.md} ${spacing.xl};
  font-family: ${textStyles.body.body5Regular.fontFamily};
  font-size: ${textStyles.body.body5Regular.fontSize};
  line-height: ${textStyles.body.body5Regular.lineHeight};
  font-weight: ${textStyles.body.body5Regular.fontWeight};
  color: ${colors.text.base.primary};
  text-align: center;
  vertical-align: middle;
  border-right: ${stroke.xs} solid ${colors.border.state.default};
  position: sticky;
  left: 0;
  z-index: 1;
  background: ${({ $alt }) =>
    $alt ? colors.bg.base.disabled : colors.bg.base.default};
  box-shadow: ${({ $isLast }) =>
    $isLast ? "none" : `inset 0 -1px 0 ${colors.border.state.default}`};

  @media (max-width: 767px) {
    box-shadow: ${({ $isLast }) =>
      $isLast
        ? "6px 0 6px rgba(0, 0, 0, 0.06)"
        : `6px 0 6px rgba(0, 0, 0, 0.06), inset 0 -1px 0 ${colors.border.state.default}`};
  }
`;

export const ScheduleTableCell = styled.td`
  padding: ${spacing.md} ${spacing.xl};
  white-space: nowrap;
  font-family: ${textStyles.body.body5Regular.fontFamily};
  font-size: ${textStyles.body.body5Regular.fontSize};
  line-height: ${textStyles.body.body5Regular.lineHeight};
  font-weight: ${textStyles.body.body5Regular.fontWeight};
  color: ${colors.text.base.primary};
  text-align: center;
`;

// === Error Infobox ===

const slideIn = keyframes`
  from { transform: translateY(-100%); opacity: 0; }
