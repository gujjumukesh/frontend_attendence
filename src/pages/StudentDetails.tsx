import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Pencil,
  CheckCircle2,
  XCircle,
  CalendarDays,
  Clock,
  TrendingUp,
  User,
  Phone,
  Building2,
  GraduationCap,
  Fingerprint,
  Loader2,
  Plus,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getCurrentCollege } from "@/lib/auth";
import { getTodayLocalDate, parseLocalDate } from "@/lib/date";
import {
  calculateAttendanceMetrics,
  fetchCollegeSessionDates,
} from "@/lib/attendanceStats";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";

interface StudentRecord {
  roll_no: string;
  college: string;
  name: string;
  branch: string;
  year: number;
  mobile_no: string | null;
  biometric_id: string | null;
}

interface AttendanceRecord {
  date: string;
  status: "Present" | "Absent" | string;
  verified_by_biometric: boolean | null;
  fingerprint_confidence: number | null;
  verification_timestamp: string | null;
}

interface Holiday {
  date: string;
  name: string;
}

const StudentDetails = () => {
  const { rollNo: rawRollNo } = useParams<{ rollNo: string }>();
  const rollNo = rawRollNo ? decodeURIComponent(rawRollNo) : "";
  const navigate = useNavigate();
  const { toast } = useToast();
  const currentCollege = getCurrentCollege();

  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [attendanceHistory, setAttendanceHistory] = useState<AttendanceRecord[]>([]);
  const [collegeSessionDates, setCollegeSessionDates] = useState<string[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [month, setMonth] = useState<Date>(new Date());

  // Edit student profile modal state
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: "",
    branch: "",
    year: 1,
    mobile_no: "",
    biometric_id: "",
  });

  // Add / modify attendance record modal state
  const [isEditAttendanceOpen, setIsEditAttendanceOpen] = useState(false);
  const [isSavingAttendance, setIsSavingAttendance] = useState(false);
  const [attendanceForm, setAttendanceForm] = useState<{
    date: string;
    status: "Present" | "Absent";
  }>({
    date: getTodayLocalDate(),
    status: "Present",
  });

  const fetchDetails = useCallback(async () => {
    if (!currentCollege || !rollNo) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const [
        { data: studentRow, error: studentErr },
        { data: historyRows, error: historyErr },
        { data: holidayRows, error: holidayErr },
        sessionDates,
      ] = await Promise.all([
        supabase
          .from("total_students")
          .select("*")
          .eq("roll_no", rollNo)
          .eq("college", currentCollege)
          .maybeSingle(),
        supabase
          .from("today_attendence")
          .select("date, status, verified_by_biometric, fingerprint_confidence, verification_timestamp")
          .eq("roll_no", rollNo)
          .eq("college", currentCollege)
          .order("date", { ascending: false }),
        supabase.from("holidays").select("date, name"),
        fetchCollegeSessionDates(currentCollege),
      ]);

      if (studentErr) throw studentErr;
      if (historyErr) throw historyErr;
      if (holidayErr) {
        console.warn("Could not load holidays:", holidayErr.message);
      }

      setStudent((studentRow as StudentRecord) || null);
      setAttendanceHistory((historyRows || []) as AttendanceRecord[]);
      setHolidays((holidayRows || []) as Holiday[]);
      setCollegeSessionDates(sessionDates);
    } catch (err: any) {
      toast({
        title: "Error Loading Student Details",
        description: err?.message || "Could not load student data.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [currentCollege, rollNo, toast]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  const metrics = useMemo(
    () => calculateAttendanceMetrics(attendanceHistory, collegeSessionDates, holidays),
    [attendanceHistory, collegeSessionDates, holidays]
  );

  const presentDates = useMemo(
    () =>
      attendanceHistory
        .filter((r) => r.status?.toLowerCase() === "present")
        .map((r) => parseLocalDate(r.date)),
    [attendanceHistory]
  );

  const absentDates = useMemo(
    () =>
      attendanceHistory
        .filter((r) => r.status?.toLowerCase() === "absent")
        .map((r) => parseLocalDate(r.date)),
    [attendanceHistory]
  );

  const holidayDates = useMemo(() => holidays.map((h) => parseLocalDate(h.date)), [holidays]);

  const openEditProfileModal = () => {
    if (!student) return;
    setProfileForm({
      name: student.name,
      branch: student.branch,
      year: student.year,
      mobile_no: student.mobile_no || "",
      biometric_id: student.biometric_id || "",
    });
    setIsEditProfileOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!student) return;
    const name = profileForm.name.trim();
    const branch = profileForm.branch.trim();
    if (!name || !branch) {
      toast({
        title: "Missing Required Fields",
        description: "Name and Branch are required.",
        variant: "destructive",
      });
      return;
    }
    if (profileForm.year < 1 || profileForm.year > 6) {
      toast({
        title: "Invalid Year",
        description: "Year must be between 1 and 6.",
        variant: "destructive",
      });
      return;
    }

    setIsSavingProfile(true);
    try {
      const { error } = await supabase
        .from("total_students")
        .update({
          name,
          branch,
          year: profileForm.year,
          mobile_no: profileForm.mobile_no.trim() || null,
          biometric_id: profileForm.biometric_id.trim() || null,
        })
        .eq("roll_no", student.roll_no)
        .eq("college", currentCollege);

      if (error) throw error;

      toast({ title: "Student Updated", description: `${name}'s details have been saved.` });
      setIsEditProfileOpen(false);
      fetchDetails();
    } catch (err: any) {
      toast({
        title: "Update Failed",
        description: err?.message || "Could not update student details.",
        variant: "destructive",
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const openAttendanceModal = (record?: AttendanceRecord) => {
    setAttendanceForm({
      date: record?.date || getTodayLocalDate(),
      status: record?.status?.toLowerCase() === "absent" ? "Absent" : "Present",
    });
    setIsEditAttendanceOpen(true);
  };

  const handleSaveAttendance = async () => {
    if (!student || !attendanceForm.date) return;

    setIsSavingAttendance(true);
    try {
      const { error } = await supabase.from("today_attendence").upsert(
        [
          {
            roll_no: student.roll_no,
            college: currentCollege,
            date: attendanceForm.date,
            name: student.name,
            branch: student.branch,
            year: student.year,
            status: attendanceForm.status,
            verified_by_biometric: false,
            fingerprint_confidence: null,
            verification_timestamp: new Date().toISOString(),
          },
        ],
        { onConflict: "roll_no,date,college" }
      );

      if (error) throw error;

      toast({
        title: "Attendance Saved",
        description: `Marked ${student.name} as ${attendanceForm.status} on ${attendanceForm.date}.`,
      });
      setIsEditAttendanceOpen(false);
      fetchDetails();
    } catch (err: any) {
      toast({
        title: "Save Failed",
        description: err?.message || "Could not save attendance record.",
        variant: "destructive",
      });
    } finally {
      setIsSavingAttendance(false);
    }
  };

  const percentageGradient =
    metrics.percentage >= 75
      ? "from-emerald-500 to-teal-600"
      : metrics.percentage >= 60
      ? "from-amber-500 to-orange-600"
      : "from-rose-500 to-red-600";

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-gray-500 gap-2">
        <Loader2 className="animate-spin" size={22} /> Loading student details...
      </div>
    );
  }

  if (!student) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate("/dashboard/students")}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft size={16} /> Back to Students
        </button>
        <div className="bg-white rounded-xl p-10 text-center border border-gray-100 shadow-sm">
          <p className="text-lg font-semibold text-gray-800">Student not found</p>
          <p className="text-sm text-gray-500 mt-1">
            No student with roll number <code>{rollNo}</code> was found for {currentCollege}.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate("/dashboard/students")}
          className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft size={16} /> Back to Students
        </button>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => openAttendanceModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-white border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-700"
          >
            <Plus size={16} /> Add / Edit Attendance
          </button>
          <button
            type="button"
            onClick={openEditProfileModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-black text-white rounded-lg hover:bg-gray-800"
          >
            <Pencil size={15} /> Modify Details
          </button>
        </div>
      </div>

      {/* Student Profile Card */}
      <Card className="bg-white shadow-sm border-gray-100 rounded-2xl">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-black text-white flex items-center justify-center shrink-0">
                <User size={28} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold text-gray-900">{student.name}</h1>
                  <Badge variant="outline" className="font-mono">
                    Roll: {student.roll_no}
                  </Badge>
                </div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2 text-sm text-gray-600">
                  <span className="flex items-center gap-1.5">
                    <GraduationCap size={15} className="text-gray-400" />
                    <strong className="text-gray-800">Branch:</strong> {student.branch}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CalendarDays size={15} className="text-gray-400" />
                    <strong className="text-gray-800">Year:</strong> {student.year}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Building2 size={15} className="text-gray-400" />
                    <strong className="text-gray-800">College:</strong> {student.college}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Phone size={15} className="text-gray-400" />
                    <strong className="text-gray-800">Phone:</strong>{" "}
                    {student.mobile_no || "Not set"}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Fingerprint size={15} className="text-gray-400" />
                    <strong className="text-gray-800">Biometric ID:</strong>{" "}
                    {student.biometric_id || "Not set"}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              aria-label="Modify student details"
              title="Modify student details"
              onClick={openEditProfileModal}
              className="self-start p-2.5 rounded-lg border border-gray-200 text-blue-600 hover:bg-blue-50 hover:border-blue-200 transition"
            >
              <Pencil size={18} />
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Attendance Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
        <Card
          className={`md:col-span-2 bg-gradient-to-br ${percentageGradient} border-none text-white shadow-md overflow-hidden relative`}
        >
          <div className="absolute top-0 right-0 p-6 opacity-10">
            <TrendingUp className="h-24 w-24" />
          </div>
          <CardHeader className="pb-2">
            <CardTitle className="text-white/95 text-lg">Attendance Percentage</CardTitle>
            <CardDescription className="text-white/80">
              {metrics.workingDays > 0
                ? `${metrics.present} present out of ${metrics.workingDays} recorded college day(s)`
                : "No attendance records yet to calculate percentage"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <span className="text-5xl font-black">{metrics.percentage}%</span>
            <div className="mt-4 flex items-center justify-between text-xs text-white/85">
              <span>Target: 75%</span>
              <span>{metrics.holidaysExcluded} Holiday(s) excluded</span>
            </div>
            <Progress value={metrics.percentage} className="mt-2 h-2 bg-white/25" />
          </CardContent>
        </Card>

        <Card className="bg-white shadow-sm border-gray-100 rounded-2xl">
          <CardContent className="p-6 flex flex-col items-center justify-center h-full text-center space-y-2">
            <div className="bg-blue-100 p-3 rounded-full">
              <Clock className="h-6 w-6 text-blue-600" />
            </div>
            <h3 className="text-3xl font-bold text-gray-900">{metrics.workingDays}</h3>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              College Working Days
            </p>
            {metrics.unmarked > 0 && (
              <p className="text-xs text-amber-600">{metrics.unmarked} unmarked</p>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-1 gap-4">
          <Card className="bg-white shadow-sm border-gray-100 rounded-2xl">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="bg-green-100 p-2.5 rounded-full">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{metrics.present}</p>
                <p className="text-xs font-medium text-gray-500 uppercase">Total Present</p>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white shadow-sm border-gray-100 rounded-2xl">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="bg-red-100 p-2.5 rounded-full">
                <XCircle className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{metrics.absent}</p>
                <p className="text-xs font-medium text-gray-500 uppercase">Total Absent</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Calendar & History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1 shadow-sm border-gray-100 rounded-2xl">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              <CardTitle>Attendance Calendar</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col items-center p-0 pb-6">
            <Calendar
              mode="multiple"
              month={month}
              onMonthChange={setMonth}
              modifiers={{
                present: presentDates,
                absent: absentDates,
                holiday: holidayDates,
              }}
              modifiersStyles={{
                present: { backgroundColor: "#10b981", color: "white", borderRadius: "10px" },
                absent: { backgroundColor: "#ef4444", color: "white", borderRadius: "10px" },
                holiday: {
                  backgroundColor: "#f59e0b",
                  color: "black",
                  borderRadius: "10px",
                  fontWeight: "bold",
                },
              }}
              className="bg-transparent"
            />
            <div className="flex flex-wrap gap-3 text-xs text-gray-500 px-4 mt-2">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Present
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Absent
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Holiday
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 shadow-sm border-gray-100 rounded-2xl overflow-hidden">
          <CardHeader className="bg-gray-50/70 border-b border-gray-100">
            <div className="flex items-center justify-between">
              <CardTitle>Attendance History</CardTitle>
              <Badge variant="outline" className="font-mono">
                {attendanceHistory.length} Record(s)
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[420px] overflow-y-auto">
            {attendanceHistory.length === 0 ? (
              <div className="p-12 text-center text-gray-400">
                No attendance records yet for this student.
              </div>
            ) : (
              <table className="w-full text-left min-w-[480px]">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500 border-b sticky top-0">
                  <tr>
                    <th className="px-6 py-3">Date</th>
                    <th className="px-6 py-3">Source</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Modify</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {attendanceHistory.map((record) => {
                    const isPresent = record.status?.toLowerCase() === "present";
                    return (
                      <tr key={record.date} className="hover:bg-gray-50">
                        <td className="px-6 py-3 text-sm font-medium text-gray-900">
                          {parseLocalDate(record.date).toLocaleDateString(undefined, {
                            weekday: "short",
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </td>
                        <td className="px-6 py-3 text-sm text-gray-500">
                          {record.verified_by_biometric ? "Biometric" : "Manual"}
                        </td>
                        <td className="px-6 py-3">
                          <Badge
                            variant={isPresent ? "default" : "destructive"}
                            className={isPresent ? "bg-green-500 hover:bg-green-600" : ""}
                          >
                            {record.status}
                          </Badge>
                        </td>
                        <td className="px-6 py-3 text-right">
                          <button
                            type="button"
                            aria-label={`Modify attendance for ${record.date}`}
                            title="Modify attendance"
                            onClick={() => openAttendanceModal(record)}
                            className="p-1.5 rounded-md text-blue-600 hover:bg-blue-50 transition"
                          >
                            <Pencil size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Edit Student Profile Modal */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-2xl w-full max-w-md space-y-4 shadow-xl">
            <h2 className="text-xl font-bold">Modify Student Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Roll No</label>
                <input
                  type="text"
                  disabled
                  className="w-full p-2 border rounded-lg bg-gray-100 text-gray-500"
                  value={student.roll_no}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">College</label>
                <input
                  type="text"
                  disabled
                  className="w-full p-2 border rounded-lg bg-gray-100 text-gray-500"
                  value={student.college}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-gray-500 mb-1 block">Full Name *</label>
                <input
                  type="text"
                  className="w-full p-2 border rounded-lg"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Branch *</label>
                <input
                  type="text"
                  className="w-full p-2 border rounded-lg"
                  value={profileForm.branch}
                  onChange={(e) => setProfileForm({ ...profileForm, branch: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Year *</label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  className="w-full p-2 border rounded-lg"
                  value={profileForm.year}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, year: parseInt(e.target.value, 10) || 1 })
                  }
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Mobile Number</label>
                <input
                  type="text"
                  className="w-full p-2 border rounded-lg"
                  value={profileForm.mobile_no}
                  onChange={(e) => setProfileForm({ ...profileForm, mobile_no: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">
                  Biometric ID (optional)
                </label>
                <input
                  type="text"
                  className="w-full p-2 border rounded-lg"
                  value={profileForm.biometric_id}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, biometric_id: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="flex gap-2 pt-4">
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(false)}
                className="flex-1 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingProfile}
                onClick={handleSaveProfile}
                className="flex-1 py-2 bg-black text-white rounded-lg hover:bg-gray-800 disabled:opacity-50"
              >
                {isSavingProfile ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Modify Attendance Record Modal */}
      {isEditAttendanceOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-2xl w-full max-w-sm space-y-4 shadow-xl">
            <h2 className="text-xl font-bold">Modify Attendance</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Date</label>
                <input
                  type="date"
                  max={getTodayLocalDate()}
                  className="w-full p-2 border rounded-lg"
                  value={attendanceForm.date}
                  onChange={(e) => setAttendanceForm({ ...attendanceForm, date: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Status</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAttendanceForm({ ...attendanceForm, status: "Present" })}
                    className={`py-2 rounded-lg border text-sm font-medium transition ${
                      attendanceForm.status === "Present"
                        ? "bg-green-600 text-white border-green-600"
                        : "bg-white text-gray-700 border-gray-200 hover:bg-green-50"
                    }`}
                  >
                    Present
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceForm({ ...attendanceForm, status: "Absent" })}
                    className={`py-2 rounded-lg border text-sm font-medium transition ${
                      attendanceForm.status === "Absent"
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-white text-gray-700 border-gray-200 hover:bg-red-50"
                    }`}
                  >
                    Absent
                  </button>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-3">
              <button
                type="button"
                onClick={() => setIsEditAttendanceOpen(false)}
                className="flex-1 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingAttendance}
                onClick={handleSaveAttendance}
                className="flex-1 py-2 bg-black text-white rounded-lg hover:bg-gray-800 disabled:opacity-50"
              >
                {isSavingAttendance ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentDetails;
