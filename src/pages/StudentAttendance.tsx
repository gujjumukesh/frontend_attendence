import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Calendar } from "@/components/ui/calendar";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  XCircle,
  Coffee,
  Activity,
  TrendingUp,
  CalendarDays,
  Clock,
} from "lucide-react";
import { getAuthSession } from "@/lib/auth";
import { parseLocalDate } from "@/lib/date";
import {
  calculateAttendanceMetrics,
  fetchCollegeSessionDates,
} from "@/lib/attendanceStats";

interface AttendanceRecord {
  date: string;
  status: string;
  verified_by_biometric?: boolean | null;
}

interface Holiday {
  date: string;
  name: string;
}

const StudentAttendance = () => {
  const [attendanceHistory, setAttendanceHistory] = useState<AttendanceRecord[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [attendancePercentage, setAttendancePercentage] = useState<number>(0);
  const [metrics, setMetrics] = useState({
    present: 0,
    absent: 0,
    holidays: 0,
    workingDays: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [month, setMonth] = useState<Date>(new Date());

  const { toast } = useToast();

  useEffect(() => {
    const fetchAttendance = async () => {
      setIsLoading(true);
      try {
        const auth = getAuthSession();
        const rollNo = auth?.userId;

        if (!auth?.isAuthenticated || !rollNo) {
          throw new Error("You must be logged in to view this data.");
        }

        const currentCollege = auth.college?.trim() || "";

        const [{ data: historyData, error: historyError }, { data: holidayData }, sessionDates] =
          await Promise.all([
            supabase
              .from("today_attendence")
              .select("date, status, verified_by_biometric")
              .eq("roll_no", rollNo)
              .eq("college", currentCollege)
              .order("date", { ascending: false }),
            supabase.from("holidays").select("date, name"),
            fetchCollegeSessionDates(currentCollege),
          ]);

        if (historyError) throw historyError;

        const records = (historyData || []) as AttendanceRecord[];
        const fetchedHolidays = (holidayData || []) as Holiday[];
        setAttendanceHistory(records);
        setHolidays(fetchedHolidays);

        const stats = calculateAttendanceMetrics(records, sessionDates, fetchedHolidays);
        setMetrics({
          present: stats.present,
          absent: stats.absent,
          holidays: stats.holidaysExcluded,
          workingDays: stats.workingDays,
        });
        setAttendancePercentage(stats.percentage);
      } catch (error: any) {
        console.error("Error fetching attendance:", error?.message);
        toast({
          title: "Access Denied",
          description: error?.message || "Could not fetch attendance history.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchAttendance();
  }, [toast]);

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

  const holidayDates = useMemo(
    () => holidays.map((h) => parseLocalDate(h.date)),
    [holidays]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-6"
    >
      {/* Hero Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
        <Card className="md:col-span-2 bg-gradient-to-br from-indigo-500 to-purple-600 border-none text-white shadow-lg overflow-hidden relative">
          <div className="absolute top-0 right-0 p-6 opacity-10">
            <TrendingUp className="h-28 w-28" />
          </div>
          <CardHeader>
            <CardTitle className="text-white/95 text-lg">Overall Attendance</CardTitle>
            <CardDescription className="text-white/75">
              Calculated from recorded college session days (excluding holidays)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <span className="text-5xl font-black">{attendancePercentage}%</span>
            <div className="mt-5 flex items-center justify-between text-sm text-white/85">
              <span>Goal: 75% Target</span>
              <span>{metrics.workingDays} Working Days</span>
            </div>
            <Progress value={attendancePercentage} className="mt-2 h-2 bg-white/25" />
          </CardContent>
        </Card>

        <Card className="bg-white shadow-sm border-gray-100 rounded-2xl">
          <CardContent className="p-6 flex flex-col justify-center items-center h-full text-center space-y-2">
            <div className="bg-green-100 p-3 rounded-full">
              <CheckCircle2 className="h-7 w-7 text-green-600" />
            </div>
            <h3 className="text-3xl font-bold text-gray-900">{metrics.present}</h3>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Days Present
            </p>
          </CardContent>
        </Card>

        <Card className="bg-white shadow-sm border-gray-100 rounded-2xl">
          <CardContent className="p-6 flex flex-col justify-center items-center h-full text-center space-y-2">
            <div className="bg-red-100 p-3 rounded-full">
              <XCircle className="h-7 w-7 text-red-600" />
            </div>
            <h3 className="text-3xl font-bold text-gray-900">{metrics.absent}</h3>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Days Absent
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Secondary Metrics Row */}
      <div className="grid grid-cols-2 gap-5">
        <Card className="bg-white shadow-sm border-gray-100 rounded-2xl">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="bg-blue-100 p-3 rounded-full">
              <Clock className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{metrics.workingDays}</p>
              <p className="text-xs font-medium text-gray-500 uppercase">Working Days</p>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-white shadow-sm border-gray-100 rounded-2xl">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="bg-yellow-100 p-3 rounded-full">
              <Coffee className="h-6 w-6 text-yellow-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{metrics.holidays}</p>
              <p className="text-xs font-medium text-gray-500 uppercase">Holidays in Period</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Calendar & Activity Log */}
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
          <CardContent className="p-0 max-h-[420px] overflow-y-auto">
            {isLoading ? (
              <div className="p-12 flex justify-center items-center">
                <Activity className="animate-pulse h-8 w-8 text-primary" />
              </div>
            ) : attendanceHistory.length === 0 ? (
              <div className="p-12 text-center text-gray-500">
                No attendance records logged yet.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {attendanceHistory.map((record, idx) => {
                  const isPresent = record.status?.toLowerCase() === "present";
                  return (
                    <div
                      key={`${record.date}-${idx}`}
                      className="p-4 px-6 flex items-center justify-between hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div
                          className={`p-2 rounded-lg ${
                            isPresent ? "bg-green-100" : "bg-red-100"
                          }`}
                        >
                          {isPresent ? (
                            <CheckCircle2 className="h-5 w-5 text-green-600" />
                          ) : (
                            <XCircle className="h-5 w-5 text-red-600" />
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            {parseLocalDate(record.date).toLocaleDateString(undefined, {
                              weekday: "long",
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </p>
                          <p className="text-xs text-gray-500">
                            {record.verified_by_biometric
                              ? "Verified via Biometric"
                              : "Marked Manually"}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={isPresent ? "default" : "destructive"}
                        className={isPresent ? "bg-green-500 hover:bg-green-600" : ""}
                      >
                        {record.status}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
};

export default StudentAttendance;
