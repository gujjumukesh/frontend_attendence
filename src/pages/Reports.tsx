import React, { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { BarChart3, CalendarRange, DownloadCloud, Filter, Users } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getCurrentCollege } from "@/lib/auth";
import { formatLocalDate, parseLocalDate } from "@/lib/date";
import { sanitizeSpreadsheetCell } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import Papa from "papaparse";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const WEEKDAY_ORDER = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEK_BUCKET_ORDER = ["Week 1", "Week 2", "Week 3", "Week 4", "Week 5"];
const MONTH_ORDER = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8"];

interface ChartPoint {
  label: string;
  present: number;
  absent: number;
}

interface BranchStat {
  name: string;
  attendance: number;
  totalRecords: number;
}

const Reports = () => {
  const [dateRange, setDateRange] = useState("All Time");
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    return formatLocalDate(new Date(d.getFullYear() - 1, d.getMonth(), d.getDate()));
  });
  const [customEnd, setCustomEnd] = useState(() => formatLocalDate(new Date()));
  const [course, setCourse] = useState("All Branches");
  const [branchOptions, setBranchOptions] = useState<string[]>(["All Branches"]);
  const [weeklyData, setWeeklyData] = useState<ChartPoint[]>([]);
  const [courseData, setCourseData] = useState<BranchStat[]>([]);
  const [dailyAggregates, setDailyAggregates] = useState<
    Record<string, { total_presents: number; total_absents: number }>
  >({});
  const [isLoading, setIsLoading] = useState(true);

  const { toast } = useToast();
  const currentCollege = getCurrentCollege();

  // Load actual branch list from students table so filters always match DB values
  useEffect(() => {
    if (!currentCollege) return;
    const loadBranches = async () => {
      const { data } = await supabase
        .from("total_students")
        .select("branch")
        .eq("college", currentCollege);
      if (data) {
        const unique = Array.from(new Set(data.map((r) => r.branch).filter(Boolean))).sort();
        setBranchOptions(["All Branches", ...unique]);
      }
    };
    loadBranches();
  }, [currentCollege]);

  const fetchWeeklyAttendance = useCallback(async () => {
    if (!currentCollege) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const today = new Date();
      let startDate: string | null = formatLocalDate(today);
      let endDate: string | null = startDate;

      switch (dateRange) {
        case "Today":
          startDate = formatLocalDate(today);
          endDate = startDate;
          break;
        case "This Week": {
          const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
          const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);
          startDate = formatLocalDate(weekStart);
          endDate = formatLocalDate(weekEnd);
          break;
        }
        case "This Month": {
          const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
          const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
          startDate = formatLocalDate(monthStart);
          endDate = formatLocalDate(monthEnd);
          break;
        }
        case "This Semester": {
          const isFirstHalf = today.getMonth() < 6;
          const semesterStart = new Date(today.getFullYear(), isFirstHalf ? 0 : 6, 1);
          // Day 0 of next month gives the exact last day of the month (June 30 / Dec 31)
          const semesterEnd = new Date(today.getFullYear(), isFirstHalf ? 6 : 12, 0);
          startDate = formatLocalDate(semesterStart);
          endDate = formatLocalDate(semesterEnd);
          break;
        }
        case "This Year":
          startDate = formatLocalDate(new Date(today.getFullYear(), 0, 1));
          endDate = formatLocalDate(new Date(today.getFullYear(), 11, 31));
          break;
        case "Last Year":
          startDate = formatLocalDate(new Date(today.getFullYear() - 1, 0, 1));
          endDate = formatLocalDate(new Date(today.getFullYear() - 1, 11, 31));
          break;
        case "All Time":
          startDate = null;
          endDate = null;
          break;
        case "Custom Range":
          startDate = customStart || null;
          endDate = customEnd || null;
          break;
        default:
          break;
      }

      // Paginate in chunks of 1000 so Supabase's default row cap never truncates reports
      const pageSize = 1000;
      let offset = 0;
      const attendanceData: { date: string; branch: string; status: string }[] = [];

      while (true) {
        let query = supabase
          .from("today_attendence")
          .select("date, branch, status")
          .eq("college", currentCollege)
          .order("date", { ascending: true })
          .range(offset, offset + pageSize - 1);

        if (startDate) query = query.gte("date", startDate);
        if (endDate) query = query.lte("date", endDate);

        const { data, error } = await query;
        if (error) throw error;
        if (!data || data.length === 0) break;

        attendanceData.push(...data);
        if (data.length < pageSize) break;
        offset += pageSize;
      }

      if (attendanceData.length === 0) {
        setWeeklyData([]);
        setCourseData([]);
        setDailyAggregates({});
        return;
      }

      // Ensure any branches present in historical rows also appear in dropdown
      const branchesFromHistory = attendanceData.map((r) => r.branch).filter(Boolean);
      if (branchesFromHistory.length > 0) {
        setBranchOptions((prev) => [
          "All Branches",
          ...Array.from(
            new Set([...prev.filter((b) => b !== "All Branches"), ...branchesFromHistory])
          ).sort(),
        ]);
      }

      const filteredData =
        course === "All Branches"
          ? attendanceData
          : attendanceData.filter((record) => record.branch === course);

      const dailyMap: Record<string, { total_presents: number; total_absents: number }> = {};
      const chartMap: Record<string, { present: number; absent: number; sortKey: string }> = {};

      filteredData.forEach((record) => {
        if (!record?.date) return;
        const dateKey = record.date;
        if (!dailyMap[dateKey]) dailyMap[dateKey] = { total_presents: 0, total_absents: 0 };
        if (record.status === "Present") dailyMap[dateKey].total_presents += 1;
        else if (record.status === "Absent") dailyMap[dateKey].total_absents += 1;

        const recordDate = parseLocalDate(dateKey);
        let label = dateKey;
        let sortKey = dateKey;

        if (dateRange === "Today") {
          label = "Today";
          sortKey = "0";
        } else if (dateRange === "This Week") {
          label = recordDate.toLocaleDateString("en-US", { weekday: "long" });
          sortKey = String(WEEKDAY_ORDER.indexOf(label));
        } else if (dateRange === "This Month") {
          const weekNum = Math.ceil(recordDate.getDate() / 7);
          label = `Week ${weekNum}`;
          sortKey = String(WEEK_BUCKET_ORDER.indexOf(label));
        } else if (dateRange === "This Semester" || dateRange === "This Year" || dateRange === "Last Year") {
          label = recordDate.toLocaleDateString("en-US", { month: "short" });
          sortKey = String(MONTH_ORDER.indexOf(label)).padStart(2, "0");
        } else {
          // All Time / Custom Range: include year so multi-year months stay distinct and ordered
          label = recordDate.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
          sortKey = `${recordDate.getFullYear()}-${String(recordDate.getMonth() + 1).padStart(2, "0")}`;
        }

        if (!chartMap[label]) chartMap[label] = { present: 0, absent: 0, sortKey };
        if (record.status === "Present") chartMap[label].present += 1;
        else if (record.status === "Absent") chartMap[label].absent += 1;
      });

      const formattedWeeklyData: ChartPoint[] = Object.entries(chartMap)
        .sort(([, a], [, b]) => a.sortKey.localeCompare(b.sortKey))
        .map(([label, stats]) => ({ label, present: stats.present, absent: stats.absent }));

      const branches = Array.from(
        new Set(filteredData.map((record) => record.branch).filter(Boolean))
      );

      const branchStats: BranchStat[] = branches.map((branchName) => {
        const branchRecords = filteredData.filter((r) => r.branch === branchName);
        const totalPresent = branchRecords.filter((r) => r.status === "Present").length;
        const totalAbsent = branchRecords.filter((r) => r.status === "Absent").length;
        const total = totalPresent + totalAbsent;
        return {
          name: branchName || "Unknown",
          attendance: total > 0 ? Math.round((totalPresent / total) * 100) : 0,
          totalRecords: total,
        };
      });

      setWeeklyData(formattedWeeklyData);
      setCourseData(branchStats);
      setDailyAggregates(dailyMap);
    } catch (error: any) {
      console.error("Error fetching attendance data:", error);
      toast({
        title: "Error Loading Reports",
        description: error?.message || "Could not load attendance reports.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [currentCollege, dateRange, customStart, customEnd, course, toast]);

  useEffect(() => {
    fetchWeeklyAttendance();
  }, [fetchWeeklyAttendance]);

  useEffect(() => {
    if (!currentCollege) return;
    const channel = supabase
      .channel("attendance_changes_reports")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "today_attendence",
          filter: `college=eq.${currentCollege}`,
        },
        fetchWeeklyAttendance
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentCollege, fetchWeeklyAttendance]);

  const handleExportCsv = () => {
    if (Object.keys(dailyAggregates).length === 0) {
      toast({
        title: "No Data to Export",
        description: "There are no attendance records in the selected period.",
        variant: "destructive",
      });
      return;
    }

    const exportData = [
      ["Date", "Branch", "Present", "Absent", "Total Records", "Attendance Rate (%)"],
      ...Object.entries(dailyAggregates)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, stats]) => {
          const total = stats.total_presents + stats.total_absents;
          const rate = total > 0 ? Math.round((stats.total_presents / total) * 100) : 0;
          return [
            sanitizeSpreadsheetCell(date),
            sanitizeSpreadsheetCell(course),
            stats.total_presents,
            stats.total_absents,
            total,
            rate,
          ];
        }),
    ];

    const csv = Papa.unparse(exportData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `attendance_report_${course.toLowerCase().replace(/\s+/g, "_")}_${dateRange
        .toLowerCase()
        .replace(/\s+/g, "_")}_${formatLocalDate()}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const totalPresent = weeklyData.reduce((sum, day) => sum + day.present, 0);
  const totalAbsent = weeklyData.reduce((sum, day) => sum + day.absent, 0);
  const totalRecords = totalPresent + totalAbsent;
  const averageAttendance =
    totalRecords > 0 ? Math.round((totalPresent / totalRecords) * 100) : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-gray-800">Reports & Analytics</h1>
        <p className="text-gray-500">Monitor attendance patterns and generate insights</p>
      </div>

      {/* Filter controls */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <div className="flex flex-wrap gap-4 justify-between items-center">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center">
              <CalendarRange className="text-gray-500 mr-2" size={20} />
              <select
                className="py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
              >
                <option>All Time</option>
                <option>Today</option>
                <option>This Week</option>
                <option>This Month</option>
                <option>This Semester</option>
                <option>This Year</option>
                <option>Last Year</option>
                <option>Custom Range</option>
              </select>
            </div>

            {dateRange === "Custom Range" && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="py-2 px-2.5 border border-gray-300 bg-white rounded-md shadow-sm text-sm"
                />
                <span className="text-gray-400 text-sm">to</span>
                <input
                  type="date"
                  value={customEnd}
                  min={customStart}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="py-2 px-2.5 border border-gray-300 bg-white rounded-md shadow-sm text-sm"
                />
              </div>
            )}

            <div className="flex items-center">
              <Filter className="text-gray-500 mr-2" size={20} />
              <select
                className="py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
              >
                {branchOptions.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
            onClick={handleExportCsv}
          >
            <DownloadCloud className="mr-2" size={18} />
            Export Report
          </motion.button>
        </div>
      </div>

      {/* Attendance Overview Chart */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold text-gray-800 mb-6">Attendance Overview</h2>
        <div className="h-80">
          {isLoading ? (
            <div className="h-full flex items-center justify-center text-gray-400">
              Loading chart...
            </div>
          ) : weeklyData.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-3">
              <p>
                No attendance records found for {dateRange} ({course}).
              </p>
              {dateRange !== "All Time" && (
                <button
                  type="button"
                  onClick={() => setDateRange("All Time")}
                  className="px-4 py-1.5 text-sm font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100 transition"
                >
                  View All Time
                </button>
              )}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} margin={{ top: 20, right: 30, left: 20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="present" name="Present" fill="#22c55e" />
                <Bar dataKey="absent" name="Absent" fill="#ef4444" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Branch-wise Distribution */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-xl font-bold text-gray-800 mb-6">Branch-wise Distribution</h2>
          <div className="h-64">
            {courseData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 text-sm">
                No branch data available for this selection.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={courseData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, value }) => `${name}: ${value} records`}
                    outerRadius={80}
                    dataKey="totalRecords"
                  >
                    {courseData.map((entry, index) => (
                      <Cell key={`cell-${entry.name}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => `${value} records`} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Attendance Summary */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-xl font-bold text-gray-800 mb-6">Attendance Summary</h2>
          <div className="space-y-4">
            <div className="flex justify-between items-center p-4 bg-blue-50 rounded-lg">
              <div className="flex items-center">
                <Users className="text-blue-600 mr-3" size={20} />
                <span className="font-medium">Total Records</span>
              </div>
              <span className="text-xl font-bold">{totalRecords}</span>
            </div>

            <div className="flex justify-between items-center p-4 bg-purple-50 rounded-lg">
              <div className="flex items-center">
                <BarChart3 className="text-purple-600 mr-3" size={20} />
                <span className="font-medium">Average Attendance</span>
              </div>
              <span className="text-xl font-bold">{averageAttendance}%</span>
            </div>

            <div className="flex justify-between items-center p-4 bg-green-50 rounded-lg">
              <div className="flex items-center">
                <BarChart3 className="text-green-600 mr-3" size={20} />
                <span className="font-medium">Total Present</span>
              </div>
              <span className="text-xl font-bold">{totalPresent}</span>
            </div>

            <div className="flex justify-between items-center p-4 bg-red-50 rounded-lg">
              <div className="flex items-center">
                <BarChart3 className="text-red-600 mr-3" size={20} />
                <span className="font-medium">Total Absent</span>
              </div>
              <span className="text-xl font-bold">{totalAbsent}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Reports;
