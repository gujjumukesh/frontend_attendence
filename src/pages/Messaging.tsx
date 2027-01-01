import React, { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  MessageCircle,
  Send,
  Users,
  UserX,
  Loader2,
  AlertCircle,
  UserCheck,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { getCurrentCollege } from "@/lib/auth";
import { getTodayLocalDate } from "@/lib/date";
import { maskPhoneNumber } from "@/lib/utils";

interface Student {
  id: string;
  name: string;
  studentId: string;
  phone: string;
  course: string;
  hasValidPhone: boolean;
}

interface HistoryEntry {
  id: number;
  timestamp: string;
  message: string;
  recipients: Student[];
  successCount: number;
  failureCount: number;
}

const MESSAGE_TEMPLATES = [
  {
    label: "Standard Absence Alert",
    text: "Dear Parent, your ward {name} (Roll No: {roll_no}) was marked absent on {date}. Please contact the college office for details.",
  },
  {
    label: "Friendly Check-in",
    text: "Hello, {name} (Roll No: {roll_no}) missed classes today ({date}). Kindly inform the department if there is an emergency.",
  },
  {
    label: "Attendance Warning",
    text: "Notice: {name} (Roll No: {roll_no}) was absent on {date}. Regular attendance is required to maintain eligibility.",
  },
];

const isValidPhoneNumber = (phone: string): boolean => {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
};

const Messaging: React.FC = () => {
  const currentCollege = getCurrentCollege();
  const historyStorageKey = `bioattend-sms-history-${currentCollege || "default"}`;

  const [messageText, setMessageText] = useState<string>(MESSAGE_TEMPLATES[0].text);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [sentHistory, setSentHistory] = useState<HistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem(historyStorageKey);
      return saved ? (JSON.parse(saved) as HistoryEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [absentStudents, setAbsentStudents] = useState<Student[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUpdatingAbsents, setIsUpdatingAbsents] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    try {
      localStorage.setItem(historyStorageKey, JSON.stringify(sentHistory.slice(0, 30)));
    } catch {
      // Ignore storage quota errors
    }
  }, [historyStorageKey, sentHistory]);

  const fetchAbsentStudents = useCallback(
    async (showLoading = true) => {
      if (!currentCollege) {
        setIsLoading(false);
        return;
      }

      try {
        if (showLoading) setIsLoading(true);
        setError(null);

        const today = getTodayLocalDate();

        const { data, error: fetchError } = await supabase
          .from("today_absent")
          .select("roll_no, name, mobile_no, branch")
          .eq("date", today)
          .eq("college", currentCollege)
          .order("roll_no", { ascending: true });

        if (fetchError) throw fetchError;

        if (data && data.length > 0) {
          const formattedData: Student[] = data.map((item) => {
            const roll = String(item.roll_no);
            const phone = String(item.mobile_no || "").trim();
            return {
              id: roll,
              name: item.name || "Unknown Name",
              studentId: roll,
              phone: phone || "N/A",
              course: item.branch || "N/A",
              hasValidPhone: isValidPhoneNumber(phone),
            };
          });
          setAbsentStudents(formattedData);
          setSelectedStudents([]);
        } else {
          setAbsentStudents([]);
          setSelectedStudents([]);
        }
      } catch (err: any) {
        console.error("Error fetching absent students:", err);
        const errorMessage = err?.message || "An unknown error occurred.";
        setError(`Failed to load absent students: ${errorMessage}`);
        toast({
          title: "Error Loading Data",
          description: `Failed to load absent students data: ${errorMessage}`,
          variant: "destructive",
        });
      } finally {
        if (showLoading) setIsLoading(false);
      }
    },
    [currentCollege, toast]
  );

  useEffect(() => {
    fetchAbsentStudents();
  }, [fetchAbsentStudents]);

  const toggleStudentSelection = (studentId: string) => {
    setSelectedStudents((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const selectAllStudents = () => {
    if (selectedStudents.length === absentStudents.length) {
      setSelectedStudents([]);
    } else {
      setSelectedStudents(absentStudents.map((student) => student.id));
    }
  };

  const handleUpdateAbsents = async () => {
    setIsUpdatingAbsents(true);
    setError(null);
    try {
      await fetchAbsentStudents(false);
      toast({
        title: "List Refreshed",
        description: "Loaded the latest absent students for today.",
      });
    } finally {
      setIsUpdatingAbsents(false);
    }
  };

  const renderMessage = (template: string, student: Student, today: string) =>
    template
      .replace(/\{name\}/g, student.name)
      .replace(/\{roll_no\}/g, student.studentId)
      .replace(/\{date\}/g, today);

  const sendMessages = async () => {
    if (!messageText.trim()) {
      toast({
        title: "Message Required",
        description: "Please enter a message to send.",
        variant: "destructive",
      });
      return;
    }
    if (selectedStudents.length === 0) {
      toast({
        title: "Recipient Required",
        description: "Please select at least one student.",
        variant: "destructive",
      });
      return;
    }

    const today = getTodayLocalDate();
    setIsSending(true);
    try {
      const selectedStudentDetails = absentStudents.filter((student) =>
        selectedStudents.includes(student.id)
      );

      const baseUrl = import.meta.env.DEV ? "" : import.meta.env.VITE_API_BASE_URL || "";

      const results = await Promise.all(
        selectedStudentDetails.map(async (student) => {
          try {
            if (!student.hasValidPhone) {
              throw new Error("Invalid phone number");
            }

            const personalizedMessage = renderMessage(messageText, student, today);

            const response = await fetch(`${baseUrl}/api/send-sms`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                mobile_no: student.phone,
                message: personalizedMessage,
                roll_no: student.studentId,
              }),
            });

            if (!response.ok) {
              let errorBody = response.statusText || "Unknown API error";
              try {
                const errorData = await response.json();
                errorBody = errorData.message || errorData.error || JSON.stringify(errorData);
              } catch {
                // Keep status text
              }
              throw new Error(`API Error ${response.status}: ${errorBody}`);
            }

            return { success: true as const, student };
          } catch (err: any) {
            return {
              success: false as const,
              student,
              error: err?.message || "Sending failed",
            };
          }
        })
      );

      const successfulSends = results.filter((r) => r.success);
      const failedSends = results.filter((r) => !r.success);

      const newHistoryEntry: HistoryEntry = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        message: messageText,
        recipients: successfulSends.map((r) => ({
          ...r.student,
          phone: maskPhoneNumber(r.student.phone),
        })),
        successCount: successfulSends.length,
        failureCount: failedSends.length,
      };

      setSentHistory((prev) => [newHistoryEntry, ...prev]);
      setSelectedStudents([]);

      if (failedSends.length > 0) {
        const failedNames = failedSends
          .map((f) => `${f.student.name} (${f.error})`)
          .join(", ");
        toast({
          title: successfulSends.length > 0 ? "Partial Success" : "Sending Failed",
          description: `Sent: ${successfulSends.length}, Failed: ${failedSends.length}. ${failedNames}`,
          variant: "destructive",
          duration: 9000,
        });
      } else {
        toast({
          title: "Messages Sent",
          description: `Successfully sent SMS to ${successfulSends.length} student(s).`,
        });
      }
    } catch {
      toast({
        title: "Sending Error",
        description: "An unexpected error occurred while trying to send messages.",
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-gray-800">Messaging</h1>
        <p className="text-gray-500">Send SMS notifications to today's absent students</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Absent Students List */}
        <div className="bg-white p-4 md:p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex flex-wrap items-center justify-between mb-4 gap-2">
            <div className="flex items-center">
              <UserX className="text-red-500 mr-2" size={24} />
              <h2 className="text-xl font-bold text-gray-800">Absent Students Today</h2>
            </div>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={handleUpdateAbsents}
              disabled={isUpdatingAbsents || isLoading}
              className={`px-4 py-2 bg-indigo-500 text-white text-sm rounded-lg font-medium flex items-center transition ${
                isUpdatingAbsents || isLoading
                  ? "opacity-70 cursor-not-allowed"
                  : "hover:bg-indigo-600"
              }`}
            >
              {isUpdatingAbsents ? (
                <>
                  <Loader2 className="animate-spin mr-2" size={16} /> Updating...
                </>
              ) : (
                <>
                  <RefreshCw className="mr-2" size={16} /> Refresh List
                </>
              )}
            </motion.button>
          </div>

          {!isLoading && !error && absentStudents.length > 0 && (
            <div className="text-right mb-3">
              <button
                type="button"
                onClick={selectAllStudents}
                className="text-sm text-blue-600 hover:underline font-medium"
              >
                {selectedStudents.length === absentStudents.length ? "Deselect All" : "Select All"}
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="h-8 w-8 text-blue-500 animate-spin mb-4" />
              <p className="text-gray-500">Loading absent students...</p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <AlertCircle className="h-8 w-8 text-red-500 mb-4" />
              <p className="text-red-500 font-medium mb-2">Error Loading Data</p>
              <p className="text-gray-500 text-sm">{error}</p>
            </div>
          ) : absentStudents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <UserCheck className="h-8 w-8 text-green-500 mb-4" />
              <p className="text-gray-600 font-medium">No absent students recorded for today.</p>
              <p className="text-sm text-gray-400 mt-1">
                Mark absent students in the Attendance page or click Refresh List.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-96 border border-gray-200 rounded-lg">
              <table className="w-full min-w-[520px] divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Select
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Roll No
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Name
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Branch
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Phone
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {absentStudents.map((student) => (
                    <tr key={student.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedStudents.includes(student.id)}
                          onChange={() => toggleStudentSelection(student.id)}
                          className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">
                        {student.studentId}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">{student.name}</td>
                      <td className="px-4 py-3 text-sm text-gray-500">{student.course}</td>
                      <td className="px-4 py-3 text-sm">
                        {student.hasValidPhone ? (
                          <span className="text-gray-700">{student.phone}</span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                            Invalid / Missing
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Message Composer */}
        <div className="bg-white p-4 md:p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center mb-4">
            <MessageCircle className="text-blue-500 mr-3" size={24} />
            <h2 className="text-xl font-bold text-gray-800">Compose Message</h2>
          </div>

          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-gray-500 mb-2">Quick Templates</p>
              <div className="flex flex-wrap gap-2">
                {MESSAGE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => setMessageText(tpl.text)}
                    className="text-xs px-3 py-1.5 rounded-full bg-gray-100 hover:bg-blue-50 hover:text-blue-700 border border-gray-200 transition"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="message" className="block text-sm font-medium text-gray-700 mb-1">
                Message
              </label>
              <textarea
                id="message"
                rows={5}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none text-sm"
                placeholder="Type your absence notification message here..."
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
              />
              <p className="text-xs text-gray-400 mt-1">
                Placeholders: <code>{"{name}"}</code>, <code>{"{roll_no}"}</code>,{" "}
                <code>{"{date}"}</code>
              </p>
            </div>

            <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex items-center justify-between text-sm">
              <span className="flex items-center text-gray-700 font-medium">
                <Users className="text-gray-500 mr-2" size={18} />
                {selectedStudents.length} student(s) selected
              </span>
              <span className="text-xs text-gray-400">{messageText.length} chars</span>
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              type="button"
              onClick={sendMessages}
              disabled={
                isSending ||
                isLoading ||
                isUpdatingAbsents ||
                absentStudents.length === 0 ||
                selectedStudents.length === 0
              }
              className={`w-full px-6 py-3 bg-blue-600 text-white rounded-lg font-medium flex items-center justify-center transition ${
                isSending ||
                isLoading ||
                isUpdatingAbsents ||
                absentStudents.length === 0 ||
                selectedStudents.length === 0
                  ? "opacity-60 cursor-not-allowed"
                  : "hover:bg-blue-700"
              }`}
            >
              {isSending ? (
                <>
                  <Loader2 className="animate-spin mr-2" size={18} /> Sending...
                </>
              ) : (
                <>
                  <Send className="mr-2" size={18} /> Send Messages
                </>
              )}
            </motion.button>
          </div>
        </div>
      </div>

      {/* Persistent Message History (localStorage) */}
      {sentHistory.length > 0 && (
        <div className="bg-white p-4 md:p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-800">Message History</h2>
            <button
              type="button"
              onClick={() => setSentHistory([])}
              className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
            >
              <Trash2 size={14} /> Clear History
            </button>
          </div>
          <div className="space-y-4 max-h-96 overflow-y-auto">
            {sentHistory.map((entry) => (
              <motion.div
                key={entry.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex flex-wrap justify-between items-center mb-2 gap-2">
                  <p className="font-medium text-gray-900">
                    {entry.successCount} sent, {entry.failureCount} failed
                  </p>
                  <span className="text-xs text-gray-500">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="text-gray-700 bg-gray-50 p-3 rounded-lg mb-2 text-sm">
                  "{entry.message}"
                </p>
                {entry.recipients?.length > 0 && (
                  <p className="text-xs text-gray-500">
                    Sent to: {entry.recipients.map((s) => s.name).join(", ")}
                  </p>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default Messaging;
