import React, { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Users,
  UserCheck,
  UserX,
  BarChart3,
  ClipboardCheck,
  MessageCircle,
  Clock,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { getAuthSession } from "@/lib/auth";
import { getAcademicYear, getTodayLocalDate, parseLocalDate } from "@/lib/date";

interface RecentDaySummary {
  date: string;
  present: number;
  absent: number;
  total: number;
}

const Dashboard = () => {
  const navigate = useNavigate();

  const auth = getAuthSession();
  const currentCollege = auth?.college?.trim() || "";
  const adminName = auth?.name || "Admin";

  const [stats, setStats] = useState([
    { label: "Total Students", value: "0", icon: Users, color: "bg-blue-500" },
    { label: "Present Today", value: "0", icon: UserCheck, color: "bg-green-500" },
    { label: "Absent Today", value: "0", icon: UserX, color: "bg-red-500" },
    { label: "Attendance Rate", value: "0%", icon: BarChart3, color: "bg-purple-500" },
  ]);
  const [unmarkedCount, setUnmarkedCount] = useState(0);
  const [recentActivity, setRecentActivity] = useState<RecentDaySummary[]>([]);
  const [isLoadingActivity, setIsLoadingActivity] = useState(true);

  const fetchDashboardData = useCallback(async () => {
    if (!currentCollege) {
      setIsLoadingActivity(false);
      return;
    }

    try {
      const today = getTodayLocalDate();

      const [{ data: students }, { data: todayAtt }, { data: absentData }, { data: recentRows }] =
        await Promise.all([
          supabase
            .from("total_students")
            .select("roll_no")
            .eq("college", currentCollege),
          supabase
            .from("today_attendence")
            .select("roll_no, status")
            .eq("date", today)
            .eq("college", currentCollege),
          supabase
            .from("today_absent")
            .select("roll_no")
            .eq("date", today)
            .eq("college", currentCollege),
          supabase
            .from("today_attendence")
            .select("date, status")
            .eq("college", currentCollege)
            .order("date", { ascending: false })
            .limit(500),
        ]);

      const totalStudents = students?.length || 0;
      const presentStudents = todayAtt?.filter((a) => a.status === "Present").length || 0;
      const explicitAbsent = todayAtt?.filter((a) => a.status === "Absent").length || 0;
      const absentStudents = Math.max(absentData?.length || 0, explicitAbsent);
      const unmarked = Math.max(totalStudents - presentStudents - absentStudents, 0);
      const attendanceRate =
        totalStudents > 0 ? Math.round((presentStudents / totalStudents) * 100) : 0;

      setUnmarkedCount(unmarked);
      setStats([
        { label: "Total Students", value: String(totalStudents), icon: Users, color: "bg-blue-500" },
        { label: "Present Today", value: String(presentStudents), icon: UserCheck, color: "bg-green-500" },
        { label: "Absent Today", value: String(absentStudents), icon: UserX, color: "bg-red-500" },
        { label: "Attendance Rate", value: `${attendanceRate}%`, icon: BarChart3, color: "bg-purple-500" },
      ]);

      // Build real recent daily summaries (up to 5 most recent dates)
      const grouped: Record<string, { present: number; absent: number }> = {};
      (recentRows || []).forEach((row) => {
        if (!row.date) return;
        if (!grouped[row.date]) grouped[row.date] = { present: 0, absent: 0 };
        if (row.status === "Present") grouped[row.date].present += 1;
        else if (row.status === "Absent") grouped[row.date].absent += 1;
      });

      const summaries: RecentDaySummary[] = Object.entries(grouped)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 5)
        .map(([date, counts]) => ({
          date,
          present: counts.present,
          absent: counts.absent,
          total: counts.present + counts.absent,
        }));

      setRecentActivity(summaries);
    } catch (error) {
      console.error("Error fetching dashboard stats:", error);
    } finally {
      setIsLoadingActivity(false);
    }
  }, [currentCollege]);

  useEffect(() => {
    fetchDashboardData();

    if (!currentCollege) return;

    const channel = supabase
      .channel("attendance_changes_dashboard")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "today_attendence",
          filter: `college=eq.${currentCollege}`,
        },
        fetchDashboardData
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "today_absent",
          filter: `college=eq.${currentCollege}`,
        },
        fetchDashboardData
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentCollege, fetchDashboardData]);

  const quickActions = [
    {
      label: "Mark Daily Attendance",
      description: "Manual roll-call or live biometric monitoring",
      icon: ClipboardCheck,
      color: "bg-blue-500",
      path: "/dashboard/biometric",
    },
    {
      label: "Send Absence Notifications",
      description: "Message students who are absent today",
      icon: MessageCircle,
      color: "bg-amber-500",
      path: "/dashboard/messaging",
    },
    {
      label: "View Attendance Reports",
      description: "Analyze attendance patterns and statistics",
      icon: BarChart3,
      color: "bg-green-500",
      path: "/dashboard/reports",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Dashboard</h1>
          <p className="text-gray-500">
            Welcome back, {adminName}
            {currentCollege ? ` • ${currentCollege}` : ""}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-lg font-medium">{new Date().toLocaleDateString()}</p>
          <p className="text-gray-500">Academic Year {getAcademicYear()}</p>
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.08, duration: 0.4 }}
            className="bg-white p-6 rounded-xl shadow-sm border border-gray-100"
          >
            <div className="flex items-center space-x-4">
              <div className={`p-3 rounded-full ${stat.color} text-white`}>
                <stat.icon size={24} />
              </div>
              <div>
                <p className="text-gray-500 text-sm">{stat.label}</p>
                <h3 className="text-2xl font-bold">{stat.value}</h3>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {unmarkedCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="flex items-center gap-2 font-medium">
            <Clock size={16} />
            {unmarkedCount} student(s) have not been marked Present or Absent yet today.
          </span>
          <button
            type="button"
            onClick={() => navigate("/dashboard/biometric")}
            className="text-amber-900 font-semibold underline hover:no-underline"
          >
            Mark Attendance →
          </button>
        </div>
      )}

      {/* Quick actions */}
      <div>
        <h2 className="text-xl font-bold text-gray-800 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {quickActions.map((action, index) => (
            <motion.div
              key={action.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + index * 0.08, duration: 0.4 }}
              className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => navigate(action.path)}
            >
              <div className={`p-3 rounded-full ${action.color} text-white w-fit mb-4`}>
                <action.icon size={24} />
              </div>
              <h3 className="text-lg font-bold mb-2">{action.label}</h3>
              <p className="text-gray-500 text-sm">{action.description}</p>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Real recent activity */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold text-gray-800 mb-4">Recent Attendance Sessions</h2>
        {isLoadingActivity ? (
          <p className="text-sm text-gray-400">Loading recent sessions...</p>
        ) : recentActivity.length === 0 ? (
          <p className="text-sm text-gray-400">
            No attendance records yet. Start by marking attendance for today.
          </p>
        ) : (
          <div className="space-y-4">
            {recentActivity.map((day) => (
              <div
                key={day.date}
                className="border-b border-gray-100 pb-4 last:border-0 last:pb-0 flex flex-wrap justify-between items-center gap-2"
              >
                <div>
                  <p className="font-medium text-gray-800">
                    {parseLocalDate(day.date).toLocaleDateString(undefined, {
                      weekday: "long",
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                  <p className="text-gray-500 text-sm">
                    Recorded {day.total} student(s) —{" "}
                    <span className="text-green-600 font-medium">{day.present} present</span>,{" "}
                    <span className="text-red-600 font-medium">{day.absent} absent</span>
                  </p>
                </div>
                <span className="text-sm font-semibold text-gray-700 bg-gray-100 px-3 py-1 rounded-full">
                  {day.total > 0 ? Math.round((day.present / day.total) * 100) : 0}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
