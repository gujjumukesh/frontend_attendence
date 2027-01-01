/**
 * Date helpers that stay in the user's local timezone (avoids UTC drift
 * caused by `new Date().toISOString().split('T')[0]`, e.g. in IST +05:30).
 */

export function formatLocalDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayLocalDate(): string {
  return formatLocalDate(new Date());
}

/**
 * Parses a "YYYY-MM-DD" date string as local midnight instead of UTC midnight.
 */
export function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.split("-").map(Number);
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return new Date(dateStr);
}

export function getAcademicYear(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0 = Jan, 5 = June
  return month >= 5 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}
