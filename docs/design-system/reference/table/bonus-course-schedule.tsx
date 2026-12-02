import React from "react";
import { BonusCourse } from "./checkout.types";
import {
  BonusCourseTitle,
  CourseGroup,
  ScheduleTable,
  ScheduleTableCell,
  ScheduleTableDayCell,
  ScheduleTableHeader,
  ScheduleTableHeaderCell,
  ScheduleTableHeaderDayCell,
  ScheduleTableRow,
  ScheduleTableWrapper
} from "./checkout.styles";

const DAY_NAMES: Record<string, string> = {
  sen: "Senin",
  sel: "Selasa",
  rab: "Rabu",
  kam: "Kamis",
  jum: "Jumat",
  sab: "Sabtu",
  min: "Minggu"
};

export const BonusCourseSchedule: React.FC<{ course: BonusCourse }> = ({
  course
}) => (
  <CourseGroup>
    <BonusCourseTitle>Jadwal {course.course_name}</BonusCourseTitle>
    <ScheduleTableWrapper>
      <ScheduleTable>
        <thead>
          <ScheduleTableHeader>
            <ScheduleTableHeaderDayCell>Hari</ScheduleTableHeaderDayCell>
            <ScheduleTableHeaderCell>Jam</ScheduleTableHeaderCell>
            <ScheduleTableHeaderCell>Mata pelajaran</ScheduleTableHeaderCell>
          </ScheduleTableHeader>
        </thead>
        <tbody>
          {course.days.map((day, dayIdx) =>
            day.slots.map((slot, slotIdx) => (
              <ScheduleTableRow
                key={`${day.day}-${slotIdx}`}
                $alt={dayIdx % 2 !== 0}
              >
                {slotIdx === 0 && (
                  <ScheduleTableDayCell
                    rowSpan={day.slots.length}
                    $alt={dayIdx % 2 !== 0}
                    $isLast={dayIdx === course.days.length - 1}
                  >
                    {DAY_NAMES[day.day.toLowerCase()] || day.day}
                  </ScheduleTableDayCell>
                )}
                <ScheduleTableCell>
                  {slot.start_time} - {slot.end_time} WIB
                </ScheduleTableCell>
                <ScheduleTableCell>{slot.subject}</ScheduleTableCell>
              </ScheduleTableRow>
            ))
          )}
        </tbody>
      </ScheduleTable>
    </ScheduleTableWrapper>
  </CourseGroup>
);
