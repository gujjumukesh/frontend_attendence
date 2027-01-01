export interface HolidayPreset {
  date: string; // YYYY-MM-DD
  name: string;
  description: string;
  region: "National" | "AP + TS" | "AP" | "TS";
}

export interface VacationPack {
  id: string;
  year: number;
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  name: string;
  description: string;
}

/**
 * Typical AP + TS College Multi-Day Festival Vacations.
 * Colleges can adjust exact dates using "Add Holiday / Date Range".
 * Imported with ignoreDuplicates so specific festival names (e.g. Bhogi,
 * Makara Sankranti, Vijaya Dasami, Christmas) are preserved.
 */
export const COLLEGE_VACATION_PACKS: Record<number, VacationPack[]> = {
  2026: [
    {
      id: "sankranti-2026",
      year: 2026,
      label: "Sankranti Vacation (5 days)",
      startDate: "2026-01-13",
      endDate: "2026-01-17",
      name: "Sankranti Vacation",
      description: "Typical AP + TS college festival break",
    },
    {
      id: "dasara-2026",
      year: 2026,
      label: "Dasara Vacation (10 days)",
      startDate: "2026-10-12",
      endDate: "2026-10-21",
      name: "Dasara Vacation",
      description: "Typical AP + TS college Dasara / Bathukamma break",
    },
    {
      id: "christmas-2026",
      year: 2026,
      label: "Christmas Break (4 days)",
      startDate: "2026-12-24",
      endDate: "2026-12-27",
      name: "Christmas Break",
      description: "Typical winter / Christmas college break",
    },
  ],
  2027: [
    {
      id: "sankranti-2027",
      year: 2027,
      label: "Sankranti Vacation (5 days)",
      startDate: "2027-01-13",
      endDate: "2027-01-17",
      name: "Sankranti Vacation",
      description: "Typical AP + TS college festival break",
    },
    {
      id: "dasara-2027",
      year: 2027,
      label: "Dasara Vacation (10 days)",
      startDate: "2027-10-02",
      endDate: "2027-10-11",
      name: "Dasara Vacation",
      description: "Typical AP + TS college Dasara / Bathukamma break",
    },
    {
      id: "christmas-2027",
      year: 2027,
      label: "Christmas Break (4 days)",
      startDate: "2027-12-24",
      endDate: "2027-12-27",
      name: "Christmas Break",
      description: "Typical winter / Christmas college break",
    },
  ],
};

/**
 * Telugu / Andhra Pradesh + Telangana General & Festival Holidays.
 * Notes:
 * - Islamic festival dates (Ramzan, Bakrid, Muharram, Milad-un-Nabi) may shift
 *   by 1 day depending on moon sighting.
 * - Admins can edit/add/remove any date in the Holidays page after importing.
 */
export const TELUGU_HOLIDAYS_BY_YEAR: Record<number, HolidayPreset[]> = {
  2026: [
    { date: "2026-01-01", name: "New Year's Day", description: "Optional / College Holiday", region: "AP + TS" },
    { date: "2026-01-14", name: "Bhogi", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2026-01-15", name: "Makara Sankranti / Pongal", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2026-01-16", name: "Kanuma", description: "Telugu Festival (Optional/College Holiday, AP & TS)", region: "AP + TS" },
    { date: "2026-01-26", name: "Republic Day", description: "National Holiday", region: "National" },
    { date: "2026-02-15", name: "Maha Shivaratri", description: "Telugu Festival (Sunday)", region: "AP + TS" },
    { date: "2026-03-03", name: "Holi", description: "General Holiday (AP & TS)", region: "AP + TS" },
    { date: "2026-03-19", name: "Ugadi", description: "Telugu New Year (AP & TS)", region: "AP + TS" },
    { date: "2026-03-20", name: "Eid-ul-Fitr (Ramzan) - AP", description: "AP General Holiday (subject to moon sighting)", region: "AP" },
    { date: "2026-03-21", name: "Eid-ul-Fitr (Ramzan) - TS", description: "TS General Holiday (subject to moon sighting)", region: "TS" },
    { date: "2026-03-27", name: "Sri Rama Navami", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2026-04-03", name: "Good Friday", description: "General Holiday (AP & TS)", region: "AP + TS" },
    { date: "2026-04-14", name: "Dr. B.R. Ambedkar Jayanti", description: "General Holiday (AP & TS)", region: "AP + TS" },
    { date: "2026-05-01", name: "May Day (Labour Day)", description: "General Holiday (AP & TS)", region: "AP + TS" },
    { date: "2026-05-27", name: "Eid-ul-Adha (Bakrid)", description: "General Holiday (subject to moon sighting)", region: "AP + TS" },
    { date: "2026-06-02", name: "Telangana Formation Day", description: "State Holiday (Telangana)", region: "TS" },
    { date: "2026-06-25", name: "Muharram - AP", description: "AP General Holiday (subject to moon sighting)", region: "AP" },
    { date: "2026-06-26", name: "Muharram - TS", description: "TS General Holiday (subject to moon sighting)", region: "TS" },
    { date: "2026-08-15", name: "Independence Day", description: "National Holiday", region: "National" },
    { date: "2026-08-25", name: "Milad-un-Nabi", description: "General Holiday (subject to moon sighting)", region: "AP + TS" },
    { date: "2026-09-04", name: "Sri Krishna Ashtami", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2026-09-14", name: "Vinayaka Chavithi", description: "Ganesh Chaturthi (AP & TS)", region: "AP + TS" },
    { date: "2026-10-02", name: "Gandhi Jayanti", description: "National Holiday", region: "National" },
    { date: "2026-10-19", name: "Durgashtami / Saddula Bathukamma", description: "Dasara Festival (AP & TS)", region: "AP + TS" },
    { date: "2026-10-20", name: "Vijaya Dasami (Dasara)", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2026-10-21", name: "Day Following Dasara", description: "General Holiday (Telangana)", region: "TS" },
    { date: "2026-11-08", name: "Deepavali / Naraka Chaturdashi", description: "Telugu Festival (Sunday)", region: "AP + TS" },
    { date: "2026-12-25", name: "Christmas", description: "National / General Holiday", region: "National" },
    { date: "2026-12-26", name: "Boxing Day", description: "Optional / Post-Christmas Holiday (AP & TS)", region: "AP + TS" },
  ],
  2027: [
    { date: "2027-01-01", name: "New Year's Day", description: "Optional / College Holiday", region: "AP + TS" },
    { date: "2027-01-14", name: "Bhogi", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2027-01-15", name: "Makara Sankranti / Pongal", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2027-01-16", name: "Kanuma", description: "Telugu Festival (Optional/College Holiday, AP & TS)", region: "AP + TS" },
    { date: "2027-01-26", name: "Republic Day", description: "National Holiday", region: "National" },
    { date: "2027-03-06", name: "Maha Shivaratri", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2027-03-10", name: "Eid-ul-Fitr (Ramzan)", description: "Tentative (subject to moon sighting)", region: "AP + TS" },
    { date: "2027-03-22", name: "Holi", description: "General Holiday (AP & TS)", region: "AP + TS" },
    { date: "2027-03-26", name: "Good Friday", description: "General Holiday (AP & TS)", region: "AP + TS" },
    { date: "2027-04-07", name: "Ugadi", description: "Telugu New Year - Plavanga Nama Samvatsaram", region: "AP + TS" },
    { date: "2027-04-14", name: "Dr. B.R. Ambedkar Jayanti", description: "General Holiday (AP & TS)", region: "AP + TS" },
    { date: "2027-04-15", name: "Sri Rama Navami", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2027-05-01", name: "May Day (Labour Day)", description: "General Holiday (AP & TS)", region: "AP + TS" },
    { date: "2027-05-17", name: "Eid-ul-Adha (Bakrid)", description: "Tentative (subject to moon sighting)", region: "AP + TS" },
    { date: "2027-06-02", name: "Telangana Formation Day", description: "State Holiday (Telangana)", region: "TS" },
    { date: "2027-08-13", name: "Varalakshmi Vratam", description: "Optional Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2027-08-15", name: "Independence Day", description: "National Holiday", region: "National" },
    { date: "2027-08-24", name: "Sri Krishna Janmashtami", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2027-09-04", name: "Vinayaka Chavithi", description: "Ganesh Chaturthi (AP & TS)", region: "AP + TS" },
    { date: "2027-10-02", name: "Gandhi Jayanti", description: "National Holiday", region: "National" },
    { date: "2027-10-09", name: "Maha Navami / Dasara", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2027-10-28", name: "Naraka Chaturdashi", description: "Optional Telugu Festival (day before Deepavali)", region: "AP + TS" },
    { date: "2027-10-29", name: "Deepavali", description: "Telugu Festival (AP & TS)", region: "AP + TS" },
    { date: "2027-12-25", name: "Christmas", description: "National / General Holiday", region: "National" },
    { date: "2027-12-26", name: "Boxing Day", description: "Optional / Post-Christmas Holiday (AP & TS)", region: "AP + TS" },
  ],
};

export function getPresetsForSelection(
  year: number,
  regionFilter: "ALL" | "AP" | "TS"
): HolidayPreset[] {
  const list = TELUGU_HOLIDAYS_BY_YEAR[year] || [];
  if (regionFilter === "ALL") return list;
  return list.filter(
    (h) => h.region === "National" || h.region === "AP + TS" || h.region === regionFilter
  );
}
