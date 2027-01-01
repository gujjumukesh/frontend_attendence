import { supabase } from "@/lib/supabase";
import { parseLocalDate } from "@/lib/date";

export interface AttendanceRecordLite {
  date: string;
  status: string;
}

export interface HolidayLite {
  date: string;
  name?: string;
}

export interface AttendanceMetrics {
  workingDays: number;
  present: number;
  absent: number;
  unmarked: number;
  holidaysExcluded: number;
  percentage: number;
}

/**
 * Fetches ALL distinct dates on which the college recorded at least one
 * attendance entry in `today_attendence`. Paginates in chunks of 1000 so
 * Supabase's default row limit never truncates older/newer sessions.
 */
export async function fetchCollegeSessionDates(college: string): Promise<string[]> {
  if (!college) return [];

  const pageSize = 1000;
  let offset = 0;
  const distinctDates = new Set<string>();

  while (true) {
    const { data, error } = await supabase
      .from("today_attendence")
      .select("date")
      .eq("college", college)
      .order("date", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;

    for (const row of data) {
      if (row.date) distinctDates.add(String(row.date));
    }

    if (data.length < pageSize) break;
    offset += pageSize;
  }

  return Array.from(distinctDates).sort();
}

/**
 * Calculates attendance metrics using real "College Session Days":
 * - A College Working Day is a distinct date where at least one attendance
 *   entry exists for the college (and the date is not in `holidays`).
 * - Scoped from the student's earliest recorded date onward so newly joined
 *   students are not penalized for sessions before they enrolled.
 * - Semester breaks, unrecorded gaps, and unlisted holidays never lower a
 *   student's percentage because no session was recorded on those dates.
 */
export function calculateAttendanceMetrics(
  studentRecords: AttendanceRecordLite[],
  collegeSessionDates: string[],
  holidays: HolidayLite[]
): AttendanceMetrics {
  if (studentRecords.length === 0) {
    return {
      workingDays: 0,
      present: 0,
      absent: 0,
      unmarked: 0,
      holidaysExcluded: 0,
      percentage: 0,
    };
  }

  const holidaySet = new Set(holidays.map((h) => String(h.date)));

  // Earliest recorded date for this student
  const studentDatesSorted = studentRecords
    .map((r) => String(r.date))
    .filter(Boolean)
    .sort();
  const firstStudentDate = studentDatesSorted[0];
  const lastRelevantDate =
    collegeSessionDates.length > 0 && collegeSessionDates[collegeSessionDates.length - 1] > studentDatesSorted[studentDatesSorted.length - 1]
      ? collegeSessionDates[collegeSessionDates.length - 1]
      : studentDatesSorted[studentDatesSorted.length - 1];

  // Combine college session dates with the student's own dates in case of any delay
  const allCandidateDates = new Set<string>(collegeSessionDates);
  for (const d of studentDatesSorted) allCandidateDates.add(d);

  const workingDaySet = new Set<string>();
  let holidaysExcluded = 0;

  for (const dateStr of allCandidateDates) {
    if (dateStr < firstStudentDate) continue;
    if (holidaySet.has(dateStr)) {
      holidaysExcluded++;
      continue;
    }
    workingDaySet.add(dateStr);
  }

  // Also count listed holidays between firstStudentDate and lastRelevantDate
  // that didn't already get counted via attendance rows
  const firstMs = parseLocalDate(firstStudentDate).getTime();
  const lastMs = parseLocalDate(lastRelevantDate).getTime();
  for (const hDate of holidaySet) {
    if (allCandidateDates.has(hDate)) continue;
    const hMs = parseLocalDate(hDate).getTime();
    if (hMs >= firstMs && hMs <= lastMs) {
      holidaysExcluded++;
    }
  }

  // Deduplicate student records by date (latest status if duplicated)
  const recordStatusByDate = new Map<string, string>();
  for (const r of studentRecords) {
    if (r.date) recordStatusByDate.set(String(r.date), String(r.status || "").toLowerCase());
  }

  let present = 0;
  let absent = 0;
  let unmarked = 0;

  for (const day of workingDaySet) {
    const status = recordStatusByDate.get(day);
    if (status === "present") present++;
    else if (status === "absent") absent++;
    else unmarked++;
  }

  const workingDays = workingDaySet.size;
  const percentage =
    workingDays > 0 ? Math.min(100, parseFloat(((present / workingDays) * 100).toFixed(2))) : 0;

  return {
    workingDays,
    present,
    absent,
    unmarked,
    holidaysExcluded,
    percentage,
  };
}
