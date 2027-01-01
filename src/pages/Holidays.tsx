import React, { useState, useEffect, useMemo, useCallback } from "react";
import { CalendarDays, Plus, Pencil, Trash2, Download, Loader2, Info } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { formatLocalDate, parseLocalDate, getTodayLocalDate } from "@/lib/date";
import {
  COLLEGE_VACATION_PACKS,
  getPresetsForSelection,
  TELUGU_HOLIDAYS_BY_YEAR,
  type VacationPack,
} from "@/data/teluguHolidays";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

interface HolidayRow {
  date: string;
  name: string;
  description: string | null;
}

const expandDateRange = (startStr: string, endStr: string, maxDays = 90): string[] => {
  const start = parseLocalDate(startStr);
  const end = parseLocalDate(endStr || startStr);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];

  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < maxDays) {
    dates.push(formatLocalDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
};

const Holidays = () => {
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [yearFilter, setYearFilter] = useState<string>("All");
  const [regionFilter, setRegionFilter] = useState<"ALL" | "AP" | "TS">("ALL");
  const [isImporting, setIsImporting] = useState<string | null>(null);

  // Add / Edit modal (supports single date OR multi-day range when adding)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formState, setFormState] = useState({
    startDate: getTodayLocalDate(),
    endDate: getTodayLocalDate(),
    name: "",
    description: "",
  });

  const { toast } = useToast();

  const fetchHolidays = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("holidays")
        .select("date, name, description")
        .order("date", { ascending: true });

      if (error) throw error;
      setHolidays((data || []) as HolidayRow[]);
    } catch (err: any) {
      toast({
        title: "Error Loading Holidays",
        description: err?.message || "Could not load holidays table.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchHolidays();
  }, [fetchHolidays]);

  const availableYears = useMemo(() => {
    const years = new Set<string>(Object.keys(TELUGU_HOLIDAYS_BY_YEAR));
    holidays.forEach((h) => {
      if (h.date?.length >= 4) years.add(h.date.slice(0, 4));
    });
    return ["All", ...Array.from(years).sort()];
  }, [holidays]);

  const filteredHolidays = useMemo(() => {
    if (yearFilter === "All") return holidays;
    return holidays.filter((h) => h.date?.startsWith(yearFilter));
  }, [holidays, yearFilter]);

  const handleImportYear = async (year: number) => {
    const presets = getPresetsForSelection(year, regionFilter);
    if (presets.length === 0) return;

    setIsImporting(`year-${year}`);
    try {
      const rows = presets.map((h) => ({
        date: h.date,
        name: h.name,
        description: h.description,
      }));

      const { error } = await supabase
        .from("holidays")
        .upsert(rows, { onConflict: "date" });

      if (error) throw error;

      toast({
        title: `Loaded ${year} Telugu Calendar`,
        description: `Synced ${rows.length} AP + TS holidays into Supabase.`,
      });
      setYearFilter(String(year));
      fetchHolidays();
    } catch (err: any) {
      toast({
        title: "Import Failed",
        description: err?.message || "Could not import holiday presets.",
        variant: "destructive",
      });
    } finally {
      setIsImporting(null);
    }
  };

  const handleImportVacationPack = async (pack: VacationPack) => {
    const dates = expandDateRange(pack.startDate, pack.endDate);
    if (dates.length === 0) return;

    setIsImporting(pack.id);
    try {
      const rows = dates.map((d) => ({
        date: d,
        name: pack.name,
        description: pack.description,
      }));

      // ignoreDuplicates keeps specific festival names (e.g. Bhogi, Ugadi, Christmas) intact
      const { error } = await supabase
        .from("holidays")
        .upsert(rows, { onConflict: "date", ignoreDuplicates: true });

      if (error) throw error;

      toast({
        title: `Added ${pack.name}`,
        description: `Filled ${dates.length} day(s) (${pack.startDate} to ${pack.endDate}). Existing festival names kept.`,
      });
      setYearFilter(String(pack.year));
      fetchHolidays();
    } catch (err: any) {
      toast({
        title: "Import Failed",
        description: err?.message || "Could not add vacation pack.",
        variant: "destructive",
      });
    } finally {
      setIsImporting(null);
    }
  };

  const openAddModal = () => {
    const today = getTodayLocalDate();
    setEditingDate(null);
    setFormState({ startDate: today, endDate: today, name: "", description: "" });
    setIsModalOpen(true);
  };

  const openEditModal = (holiday: HolidayRow) => {
    setEditingDate(holiday.date);
    setFormState({
      startDate: holiday.date,
      endDate: holiday.date,
      name: holiday.name,
      description: holiday.description || "",
    });
    setIsModalOpen(true);
  };

  const modalDateCount = useMemo(() => {
    if (editingDate) return 1;
    return expandDateRange(formState.startDate, formState.endDate).length;
  }, [editingDate, formState.startDate, formState.endDate]);

  const handleSaveHoliday = async () => {
    const startDate = formState.startDate.trim();
    const endDate = formState.endDate.trim() || startDate;
    const name = formState.name.trim();
    const description = formState.description.trim();

    if (!startDate || !name) {
      toast({
        title: "Missing Fields",
        description: "Start Date and Holiday Name are required.",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);
    try {
      if (editingDate) {
        const { error } = await supabase
          .from("holidays")
          .update({ name, description: description || null })
          .eq("date", editingDate);
        if (error) throw error;
        toast({ title: "Holiday Updated", description: `${name} (${editingDate}) updated.` });
      } else {
        const dates = expandDateRange(startDate, endDate);
        if (dates.length === 0) {
          toast({
            title: "Invalid Date Range",
            description: "End Date must be on or after Start Date.",
            variant: "destructive",
          });
          return;
        }
        const rows = dates.map((d) => ({
          date: d,
          name,
          description: description || null,
        }));
        const { error } = await supabase
          .from("holidays")
          .upsert(rows, { onConflict: "date" });
        if (error) throw error;
        toast({
          title: dates.length > 1 ? "Vacation Range Saved" : "Holiday Saved",
          description:
            dates.length > 1
              ? `Saved ${dates.length} day(s) for "${name}" (${startDate} to ${endDate}).`
              : `${name} (${startDate}) saved.`,
        });
      }
      setIsModalOpen(false);
      fetchHolidays();
    } catch (err: any) {
      toast({
        title: "Save Failed",
        description: err?.message || "Could not save holiday.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteHoliday = async (holiday: HolidayRow) => {
    const confirmed = window.confirm(`Remove holiday "${holiday.name}" on ${holiday.date}?`);
    if (!confirmed) return;

    try {
      const { error } = await supabase.from("holidays").delete().eq("date", holiday.date);
      if (error) throw error;
      toast({ title: "Holiday Deleted", description: `Removed ${holiday.name}.` });
      fetchHolidays();
    } catch (err: any) {
      toast({
        title: "Delete Failed",
        description: err?.message || "Could not delete holiday.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Holidays (Telugu Calendar)</h1>
          <p className="text-gray-500 text-sm">
            Manage AP + TS festival holidays and custom college closed days
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 text-sm font-medium"
        >
          <Plus size={16} /> Add Holiday
        </button>
      </div>

      {/* Info Banner */}
      <div className="flex gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
        <Info className="shrink-0 mt-0.5 text-amber-600" size={18} />
        <p>
          All holidays saved here are automatically excluded from attendance percentage
          calculations and highlighted in amber on the <strong>Student Details</strong> and{" "}
          <strong>Student Portal</strong> calendars. Islamic festival dates may vary by 1 day
          depending on moon sighting — click the edit icon to adjust any date.
        </p>
      </div>

      {/* One-Click AP + TS Preset Loader */}
      <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-800">
              Load Telugu Calendar (AP + TS) Presets
            </h2>
            <p className="text-xs text-gray-500">
              Safely upserts official holidays into your <code>holidays</code> table without
              duplicates.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="regionFilter" className="text-xs font-medium text-gray-500">
              Region:
            </label>
            <select
              id="regionFilter"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value as "ALL" | "AP" | "TS")}
              className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm bg-white"
            >
              <option value="ALL">AP + TS (Both)</option>
              <option value="AP">Andhra Pradesh Only</option>
              <option value="TS">Telangana Only</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {Object.keys(TELUGU_HOLIDAYS_BY_YEAR).map((yrStr) => {
            const yr = Number(yrStr);
            const count = getPresetsForSelection(yr, regionFilter).length;
            const busy = isImporting === `year-${yr}`;
            return (
              <button
                key={yr}
                type="button"
                disabled={isImporting !== null}
                onClick={() => handleImportYear(yr)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm font-medium transition"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                Load {yr} Holidays ({count})
              </button>
            );
          })}
        </div>

        {/* Multi-day College Festival Vacations */}
        <div className="pt-4 border-t border-gray-100 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-gray-700">
              Multi-Day College Vacations (Optional Presets)
            </h3>
            <p className="text-xs text-gray-500">
              Fills typical multi-day breaks without overwriting existing festival names like
              Bhogi, Vijaya Dasami, or Christmas. For custom dates, use <strong>Add Holiday</strong>.
            </p>
          </div>
          {Object.entries(COLLEGE_VACATION_PACKS).map(([yr, packs]) => (
            <div key={yr} className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-gray-500 w-10">{yr}:</span>
              {packs.map((pack) => {
                const busy = isImporting === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    disabled={isImporting !== null}
                    onClick={() => handleImportVacationPack(pack)}
                    title={`${pack.startDate} to ${pack.endDate}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-50 transition"
                  >
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                    {pack.label}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Filter & Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 bg-gray-50/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="text-gray-500" size={18} />
            <h2 className="font-bold text-gray-700">Saved Holidays</h2>
            <Badge variant="outline" className="font-mono">
              {filteredHolidays.length}
            </Badge>
          </div>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm bg-white"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y === "All" ? "All Years" : y}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[600px]">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500 border-b">
              <tr>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3">Day</th>
                <th className="px-6 py-3">Holiday Name</th>
                <th className="px-6 py-3">Description</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-gray-400">
                    Loading holidays...
                  </td>
                </tr>
              ) : filteredHolidays.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-gray-400">
                    No holidays saved yet. Click <strong>Load 2026 Holidays</strong> above or add
                    one manually.
                  </td>
                </tr>
              ) : (
                filteredHolidays.map((holiday) => {
                  const localDate = parseLocalDate(holiday.date);
                  const dayName = localDate.toLocaleDateString("en-US", { weekday: "long" });
                  const isWeekendDay = dayName === "Saturday" || dayName === "Sunday";
                  return (
                    <tr key={holiday.date} className="hover:bg-gray-50">
                      <td className="px-6 py-3 font-mono text-sm font-medium text-gray-900">
                        {holiday.date}
                      </td>
                      <td className="px-6 py-3 text-sm">
                        <span className={isWeekendDay ? "text-amber-600 font-medium" : "text-gray-600"}>
                          {dayName}
                        </span>
                      </td>
                      <td className="px-6 py-3 font-medium text-gray-900">{holiday.name}</td>
                      <td className="px-6 py-3 text-sm text-gray-500">
                        {holiday.description || "—"}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="inline-flex gap-3">
                          <button
                            type="button"
                            aria-label={`Edit ${holiday.name}`}
                            title="Edit holiday"
                            onClick={() => openEditModal(holiday)}
                            className="text-blue-600 hover:text-blue-800"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${holiday.name}`}
                            title="Delete holiday"
                            onClick={() => handleDeleteHoliday(holiday)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-2xl w-full max-w-md space-y-4 shadow-xl">
            <h2 className="text-xl font-bold">
              {editingDate ? "Edit Holiday" : "Add Holiday / Vacation Range"}
            </h2>
            <div className="space-y-3">
              <div className={editingDate ? "" : "grid grid-cols-2 gap-3"}>
                <div>
                  <label className="text-xs font-medium text-gray-500 mb-1 block">
                    {editingDate ? "Date *" : "Start Date *"}
                  </label>
                  <input
                    type="date"
                    disabled={Boolean(editingDate)}
                    className="w-full p-2 border rounded-lg disabled:bg-gray-100 disabled:text-gray-500"
                    value={formState.startDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setFormState((prev) => ({
                        ...prev,
                        startDate: nextStart,
                        endDate: prev.endDate < nextStart ? nextStart : prev.endDate,
                      }));
                    }}
                  />
                </div>
                {!editingDate && (
                  <div>
                    <label className="text-xs font-medium text-gray-500 mb-1 block">
                      End Date (optional)
                    </label>
                    <input
                      type="date"
                      min={formState.startDate}
                      className="w-full p-2 border rounded-lg"
                      value={formState.endDate}
                      onChange={(e) => setFormState({ ...formState, endDate: e.target.value })}
                    />
                  </div>
                )}
              </div>
              {!editingDate && modalDateCount > 0 && (
                <p className="text-xs text-blue-600 font-medium">
                  Will save {modalDateCount} day(s)
                  {modalDateCount > 1 ? " (max 90 days per batch)" : ""}.
                </p>
              )}
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">
                  Holiday Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ugadi or Semester Break"
                  className="w-full p-2 border rounded-lg"
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">
                  Description (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Telugu New Year (AP & TS)"
                  className="w-full p-2 border rounded-lg"
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                />
              </div>
            </div>
            <div className="flex gap-2 pt-3">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="flex-1 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveHoliday}
                className="flex-1 py-2 bg-black text-white rounded-lg hover:bg-gray-800 disabled:opacity-50"
              >
                {isSaving ? "Saving..." : editingDate ? "Update Holiday" : "Save Holiday"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Holidays;
