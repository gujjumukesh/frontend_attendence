import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Fingerprint,
  Loader2,
  CheckCircle,
  XCircle,
  ClipboardCheck,
  Search,
  Save,
  CalendarDays,
  CheckCheck,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { getCurrentCollege } from "@/lib/auth";
import { getTodayLocalDate } from "@/lib/date";

interface StudentRow {
  roll_no: string;
  name: string;
  branch: string;
  year: number;
  college: string;
}

interface ScannedRecord {
  id: string;
  name: string;
  timestamp: Date;
  status: string;
  verifiedByBiometric: boolean;
}

type AttendanceStatus = "Present" | "Absent";

const BiometricAttendance = () => {
  const [activeTab, setActiveTab] = useState<"manual" | "biometric">("manual");
  const [selectedDate, setSelectedDate] = useState<string>(getTodayLocalDate());
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceStatus>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("All Branches");
  const [selectedYear, setSelectedYear] = useState("All Years");
  const [isLoadingManual, setIsLoadingManual] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Live biometric monitor state
  const [scannerStatus, setScannerStatus] = useState<"idle" | "connected" | "scanning">("idle");
  const [scannedStudents, setScannedStudents] = useState<ScannedRecord[]>([]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const { toast } = useToast();
  const currentCollege = getCurrentCollege();

  const fetchManualData = useCallback(async () => {
    if (!currentCollege) {
      setIsLoadingManual(false);
      return;
    }
    setIsLoadingManual(true);
    try {
      const [{ data: studentRows, error: studentsErr }, { data: attendanceRows, error: attErr }] =
        await Promise.all([
          supabase
            .from("total_students")
            .select("roll_no, name, branch, year, college")
            .eq("college", currentCollege)
            .order("roll_no", { ascending: true }),
          supabase
            .from("today_attendence")
            .select("roll_no, status")
            .eq("college", currentCollege)
            .eq("date", selectedDate),
        ]);

      if (studentsErr) throw studentsErr;
      if (attErr) throw attErr;

      setStudents((studentRows || []) as StudentRow[]);

      const map: Record<string, AttendanceStatus> = {};
      (attendanceRows || []).forEach((row) => {
        if (row.status === "Present" || row.status === "Absent") {
          map[String(row.roll_no)] = row.status;
        }
      });
      setAttendanceMap(map);
    } catch (err: any) {
      toast({
        title: "Failed to Load Attendance",
        description: err?.message || "Could not load students or attendance records.",
        variant: "destructive",
      });
    } finally {
      setIsLoadingManual(false);
    }
  }, [currentCollege, selectedDate, toast]);

  const fetchTodayBiometricLog = useCallback(async () => {
    if (!currentCollege) return;
    const today = getTodayLocalDate();
    const { data, error } = await supabase
      .from("today_attendence")
      .select("roll_no, name, status, verified_by_biometric, verification_timestamp")
      .eq("date", today)
      .eq("college", currentCollege)
      .order("verification_timestamp", { ascending: false });

    if (!error && data) {
      setScannedStudents(
        data.map((item) => ({
          id: String(item.roll_no),
          name: item.name || "Unknown",
          timestamp: item.verification_timestamp ? new Date(item.verification_timestamp) : new Date(),
          status: item.status || "Present",
          verifiedByBiometric: Boolean(item.verified_by_biometric),
        }))
      );
    }
  }, [currentCollege]);

  useEffect(() => {
    fetchManualData();
  }, [fetchManualData]);

  useEffect(() => {
    fetchTodayBiometricLog();
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [fetchTodayBiometricLog]);

  const branches = useMemo(() => {
    const unique = Array.from(new Set(students.map((s) => s.branch).filter(Boolean))).sort();
    return ["All Branches", ...unique];
  }, [students]);

  const years = useMemo(() => {
    const unique = Array.from(new Set(students.map((s) => s.year).filter((y) => y != null))).sort(
      (a, b) => a - b
    );
    return ["All Years", ...unique.map(String)];
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        String(s.roll_no).toLowerCase().includes(q);
      const matchesBranch = selectedBranch === "All Branches" || s.branch === selectedBranch;
      const matchesYear = selectedYear === "All Years" || String(s.year) === selectedYear;
      return matchesSearch && matchesBranch && matchesYear;
    });
  }, [students, searchTerm, selectedBranch, selectedYear]);

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    filteredStudents.forEach((s) => {
      const st = attendanceMap[String(s.roll_no)];
      if (st === "Present") present++;
      else if (st === "Absent") absent++;
    });
    const unmarked = filteredStudents.length - present - absent;
    return { total: filteredStudents.length, present, absent, unmarked };
  }, [filteredStudents, attendanceMap]);

  const setStudentStatus = (rollNo: string, status: AttendanceStatus) => {
    setAttendanceMap((prev) => ({ ...prev, [rollNo]: status }));
  };

  const markAllVisible = (status: AttendanceStatus) => {
    setAttendanceMap((prev) => {
      const next = { ...prev };
      filteredStudents.forEach((s) => {
        next[String(s.roll_no)] = status;
      });
      return next;
    });
  };

  const saveManualAttendance = async () => {
    const rowsToSave = filteredStudents
      .filter((s) => attendanceMap[String(s.roll_no)] === "Present" || attendanceMap[String(s.roll_no)] === "Absent")
      .map((s) => ({
        roll_no: String(s.roll_no),
        college: currentCollege,
        date: selectedDate,
        name: s.name,
        branch: s.branch,
        year: s.year,
        status: attendanceMap[String(s.roll_no)],
        verified_by_biometric: false,
        fingerprint_confidence: null,
        verification_timestamp: new Date().toISOString(),
      }));

    if (rowsToSave.length === 0) {
      toast({
        title: "Nothing to Save",
        description: "Mark at least one student as Present or Absent first.",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase
        .from("today_attendence")
        .upsert(rowsToSave, { onConflict: "roll_no,date,college" });

      if (error) throw error;

      toast({
        title: "Attendance Saved",
        description: `Saved ${rowsToSave.length} record(s) for ${selectedDate}.`,
      });
      fetchTodayBiometricLog();
    } catch (err: any) {
      toast({
        title: "Save Failed",
        description: err?.message || "Could not save attendance records.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const connectScanner = () => {
    setScannerStatus("connected");
    toast({
      title: "Scanner Linked",
      description: "Ready to receive biometric data from Supabase.",
    });
  };

  const startScanning = () => {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }
    setScannerStatus("scanning");
    toast({
      title: "Live Monitoring Active",
      description: "Waiting for attendance updates...",
    });

    channelRef.current = supabase
      .channel("attendance_realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "today_attendence",
          filter: `college=eq.${currentCollege}`,
        },
        (payload) => {
          const newRecord = payload.new as Record<string, any> | null;
          if (!newRecord || newRecord.date !== getTodayLocalDate()) return;

          const updated: ScannedRecord = {
            id: String(newRecord.roll_no),
            name: newRecord.name || "Unknown",
            timestamp: newRecord.verification_timestamp
              ? new Date(newRecord.verification_timestamp)
              : new Date(),
            status: newRecord.status || "Present",
            verifiedByBiometric: Boolean(newRecord.verified_by_biometric),
          };

          setScannedStudents((prev) => [
            updated,
            ...prev.filter((item) => item.id !== updated.id),
          ]);

          toast({
            title: "Attendance Updated",
            description: `${updated.name} marked ${updated.status}`,
          });
        }
      )
      .subscribe();
  };

  const stopScanning = () => {
    setScannerStatus("connected");
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    toast({ title: "Monitoring Stopped" });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Attendance</h1>
          <p className="text-gray-500">
            Mark daily attendance manually or monitor live biometric scans
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="inline-flex bg-gray-100 p-1 rounded-xl border border-gray-200 self-start">
          <button
            type="button"
            onClick={() => setActiveTab("manual")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
              activeTab === "manual"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <ClipboardCheck size={16} />
            Manual Roll-Call
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("biometric")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
              activeTab === "biometric"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <Fingerprint size={16} />
            Biometric Live
          </button>
        </div>
      </div>

      {activeTab === "manual" ? (
        <div className="space-y-6">
          {/* Controls */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="relative">
                <CalendarDays
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                />
                <input
                  type="date"
                  value={selectedDate}
                  max={getTodayLocalDate()}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                />
              </div>

              <div className="relative">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                />
                <input
                  type="text"
                  placeholder="Search name or roll no..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                />
              </div>

              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white"
              >
                {branches.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white"
              >
                {years.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr === "All Years" ? yr : `Year ${yr}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
              <div className="flex flex-wrap gap-3 text-sm">
                <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 font-medium">
                  Total: {summary.total}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-green-100 text-green-700 font-medium">
                  Present: {summary.present}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-700 font-medium">
                  Absent: {summary.absent}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 font-medium">
                  Unmarked: {summary.unmarked}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => markAllVisible("Present")}
                  disabled={filteredStudents.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm bg-green-50 text-green-700 border border-green-200 rounded-lg hover:bg-green-100 disabled:opacity-50"
                >
                  <CheckCheck size={16} /> Mark All Present
                </button>
                <button
                  type="button"
                  onClick={() => markAllVisible("Absent")}
                  disabled={filteredStudents.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm bg-red-50 text-red-700 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-50"
                >
                  <XCircle size={16} /> Mark All Absent
                </button>
                <button
                  type="button"
                  onClick={saveManualAttendance}
                  disabled={isSaving || filteredStudents.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-black text-white rounded-lg hover:bg-gray-800 disabled:opacity-50"
                >
                  {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  {isSaving ? "Saving..." : "Save Attendance"}
                </button>
              </div>
            </div>
          </div>

          {/* Manual Student Roll-Call Table */}
          <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-100">
            {isLoadingManual ? (
              <div className="flex items-center justify-center py-12 text-gray-500 gap-2">
                <Loader2 className="animate-spin" size={20} /> Loading students...
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="py-12 text-center text-gray-400">
                No students found for the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500 border-b">
                    <tr>
                      <th className="px-6 py-3">Roll No</th>
                      <th className="px-6 py-3">Student Name</th>
                      <th className="px-6 py-3">Branch</th>
                      <th className="px-6 py-3">Year</th>
                      <th className="px-6 py-3 text-right">Mark Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredStudents.map((student) => {
                      const roll = String(student.roll_no);
                      const status = attendanceMap[roll];
                      return (
                        <tr key={roll} className="hover:bg-gray-50">
                          <td className="px-6 py-3 font-medium text-gray-900">{roll}</td>
                          <td className="px-6 py-3 text-gray-700">{student.name}</td>
                          <td className="px-6 py-3 text-gray-600">{student.branch}</td>
                          <td className="px-6 py-3 text-gray-600">{student.year}</td>
                          <td className="px-6 py-3 text-right">
                            <div className="inline-flex gap-2">
                              <button
                                type="button"
                                onClick={() => setStudentStatus(roll, "Present")}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium border transition ${
                                  status === "Present"
                                    ? "bg-green-600 text-white border-green-600"
                                    : "bg-white text-gray-600 border-gray-200 hover:bg-green-50 hover:text-green-700"
                                }`}
                              >
                                <CheckCircle size={14} /> Present
                              </button>
                              <button
                                type="button"
                                onClick={() => setStudentStatus(roll, "Absent")}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium border transition ${
                                  status === "Absent"
                                    ? "bg-red-600 text-white border-red-600"
                                    : "bg-white text-gray-600 border-gray-200 hover:bg-red-50 hover:text-red-700"
                                }`}
                              >
                                <XCircle size={14} /> Absent
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Biometric Control Panel */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex items-center">
                <div
                  className={`p-3 rounded-full mr-4 ${
                    scannerStatus === "idle"
                      ? "bg-gray-200"
                      : scannerStatus === "connected"
                      ? "bg-blue-500"
                      : "bg-green-500"
                  } text-white`}
                >
                  <Fingerprint size={24} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-800">Biometric Monitor</h2>
                  <p className="text-gray-500 capitalize">
                    Status: {scannerStatus} (optional — use Manual Roll-Call without hardware)
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                {scannerStatus === "idle" && (
                  <button
                    type="button"
                    onClick={connectScanner}
                    className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                  >
                    Connect to Database
                  </button>
                )}

                {scannerStatus === "connected" && (
                  <button
                    type="button"
                    onClick={startScanning}
                    className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
                  >
                    Start Live Monitoring
                  </button>
                )}

                {scannerStatus === "scanning" && (
                  <button
                    type="button"
                    onClick={stopScanning}
                    className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition flex items-center"
                  >
                    <Loader2 className="animate-spin mr-2" size={18} />
                    Stop Monitoring
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Today's Attendance Log */}
          <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-100">
            <div className="p-4 border-b border-gray-100 bg-gray-50/50">
              <h2 className="font-bold text-gray-700">Today's Attendance Log</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-xs uppercase text-gray-400 font-semibold bg-gray-50">
                    <th className="px-6 py-4">Roll No</th>
                    <th className="px-6 py-4">Student Name</th>
                    <th className="px-6 py-4">Time</th>
                    <th className="px-6 py-4">Source</th>
                    <th className="px-6 py-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {scannedStudents.length > 0 ? (
                    scannedStudents.map((student, index) => (
                      <motion.tr
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        key={`${student.id}-${index}`}
                      >
                        <td className="px-6 py-4 font-medium text-gray-900">{student.id}</td>
                        <td className="px-6 py-4 text-gray-600">{student.name}</td>
                        <td className="px-6 py-4 text-gray-500">
                          {student.timestamp.toLocaleTimeString()}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500">
                          {student.verifiedByBiometric ? "Biometric" : "Manual"}
                        </td>
                        <td className="px-6 py-4">
                          {student.status === "Present" ? (
                            <span className="flex items-center text-green-600 text-sm font-medium">
                              <CheckCircle size={16} className="mr-1" /> Present
                            </span>
                          ) : (
                            <span className="flex items-center text-red-600 text-sm font-medium">
                              <XCircle size={16} className="mr-1" /> Absent
                            </span>
                          )}
                        </td>
                      </motion.tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-gray-400">
                        No attendance records logged yet today.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BiometricAttendance;
