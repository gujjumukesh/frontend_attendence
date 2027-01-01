import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Download, UserPlus, Pencil, Trash2, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { getCurrentCollege } from "@/lib/auth";
import { sanitizeSpreadsheetCell } from "@/lib/utils";
import * as XLSX from "xlsx";

interface StudentRecord {
  roll_no: string;
  college: string;
  name: string;
  branch: string;
  year: number;
  mobile_no: string | null;
  biometric_id: string | null;
}

const emptyForm = (college: string) => ({
  roll_no: "",
  name: "",
  branch: "CSE",
  year: 1,
  mobile_no: "",
  biometric_id: "",
  college,
});

const Students = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("All Branches");
  const [studentsData, setStudentsData] = useState<StudentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRollNo, setEditingRollNo] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const navigate = useNavigate();
  const { toast } = useToast();
  const currentCollege = getCurrentCollege();
  const [formState, setFormState] = useState(() => emptyForm(currentCollege));

  const fetchStudents = useCallback(async () => {
    if (!currentCollege) {
      setIsLoading(false);
      return;
    }
    try {
      const { data, error } = await supabase
        .from("total_students")
        .select("*")
        .eq("college", currentCollege)
        .order("roll_no", { ascending: true });

      if (error) throw error;
      setStudentsData((data || []) as StudentRecord[]);
    } catch (err: any) {
      toast({
        title: "Error Loading Students",
        description: err?.message || "Could not load student list.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [currentCollege, toast]);

  useEffect(() => {
    fetchStudents();
    if (!currentCollege) return;

    const sub = supabase
      .channel("students_sync")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "total_students",
          filter: `college=eq.${currentCollege}`,
        },
        fetchStudents
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sub);
    };
  }, [currentCollege, fetchStudents]);

  const branchOptions = useMemo(() => {
    const fromData = studentsData.map((s) => s.branch).filter(Boolean);
    const defaults = ["CSE", "ECE", "ME", "AI", "CE", "EEE"];
    return ["All Branches", ...Array.from(new Set([...fromData, ...defaults])).sort()];
  }, [studentsData]);

  const openAddModal = () => {
    setEditingRollNo(null);
    setFormState(emptyForm(currentCollege));
    setIsModalOpen(true);
  };

  const openEditModal = (student: StudentRecord) => {
    setEditingRollNo(student.roll_no);
    setFormState({
      roll_no: student.roll_no,
      name: student.name,
      branch: student.branch,
      year: student.year,
      mobile_no: student.mobile_no || "",
      biometric_id: student.biometric_id || "",
      college: student.college,
    });
    setIsModalOpen(true);
  };

  const handleSaveStudent = async () => {
    const rollNo = formState.roll_no.trim();
    const name = formState.name.trim();
    const branch = formState.branch.trim();
    const mobileNo = formState.mobile_no.trim();
    const biometricId = formState.biometric_id.trim();

    if (!rollNo || !name || !branch) {
      toast({
        title: "Missing Required Fields",
        description: "Roll No, Full Name, and Branch are required.",
        variant: "destructive",
      });
      return;
    }

    if (formState.year < 1 || formState.year > 6) {
      toast({
        title: "Invalid Year",
        description: "Year must be between 1 and 6.",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);
    try {
      if (editingRollNo !== null) {
        const { error } = await supabase
          .from("total_students")
          .update({
            name,
            branch,
            year: formState.year,
            mobile_no: mobileNo || null,
            biometric_id: biometricId || null,
          })
          .eq("roll_no", editingRollNo)
          .eq("college", currentCollege);

        if (error) throw error;

        toast({ title: "Updated", description: `${name}'s record has been updated.` });
      } else {
        const { error } = await supabase.from("total_students").insert([
          {
            roll_no: rollNo,
            college: currentCollege,
            name,
            branch,
            year: formState.year,
            mobile_no: mobileNo || null,
            biometric_id: biometricId || null,
          },
        ]);

        if (error) throw error;

        toast({ title: "Success", description: "Student added successfully." });
      }

      setIsModalOpen(false);
      setEditingRollNo(null);
      setFormState(emptyForm(currentCollege));
      fetchStudents();
    } catch (err: any) {
      toast({
        title: "Save Failed",
        description: err?.message || "Could not save student record.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteStudent = async (student: StudentRecord) => {
    const confirmed = window.confirm(
      `Delete ${student.name} (${student.roll_no})? This will also remove their attendance and absentee history.`
    );
    if (!confirmed) return;

    try {
      // Remove dependent records first because the existing FK has no ON DELETE CASCADE
      const { error: absentErr } = await supabase
        .from("today_absent")
        .delete()
        .eq("roll_no", student.roll_no)
        .eq("college", currentCollege);
      if (absentErr) throw absentErr;

      const { error: attErr } = await supabase
        .from("today_attendence")
        .delete()
        .eq("roll_no", student.roll_no)
        .eq("college", currentCollege);
      if (attErr) throw attErr;

      const { error } = await supabase
        .from("total_students")
        .delete()
        .eq("roll_no", student.roll_no)
        .eq("college", currentCollege);
      if (error) throw error;

      toast({ title: "Deleted", description: `${student.name} has been removed.` });
      fetchStudents();
    } catch (err: any) {
      toast({
        title: "Delete Failed",
        description: err?.message || "Could not delete student record.",
        variant: "destructive",
      });
    }
  };

  const handleExport = () => {
    if (filteredStudents.length === 0) {
      toast({
        title: "Nothing to Export",
        description: "There are no students matching your current filter.",
        variant: "destructive",
      });
      return;
    }
    const sanitizedRows = filteredStudents.map((s) => ({
      roll_no: sanitizeSpreadsheetCell(s.roll_no),
      college: sanitizeSpreadsheetCell(s.college),
      name: sanitizeSpreadsheetCell(s.name),
      branch: sanitizeSpreadsheetCell(s.branch),
      year: s.year,
      mobile_no: sanitizeSpreadsheetCell(s.mobile_no || ""),
      biometric_id: sanitizeSpreadsheetCell(s.biometric_id || ""),
    }));
    const worksheet = XLSX.utils.json_to_sheet(sanitizedRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Students");
    XLSX.writeFile(workbook, `Students_${currentCollege || "List"}.xlsx`);
  };

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return studentsData.filter(
      (s) =>
        (!q ||
          s.name.toLowerCase().includes(q) ||
          String(s.roll_no).toLowerCase().includes(q)) &&
        (selectedBranch === "All Branches" || s.branch === selectedBranch)
    );
  }, [studentsData, searchTerm, selectedBranch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Student Management</h1>
          <p className="text-gray-500 text-sm">
            {filteredStudents.length} of {studentsData.length} student(s)
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition text-sm font-medium"
          >
            <UserPlus className="mr-2" size={18} /> Add Student
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium"
          >
            <Download className="mr-2" size={18} /> Export
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
        <div className="relative flex-grow">
          <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Search name or roll no..."
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <select
          className="border border-gray-200 rounded-lg px-4 py-2 bg-white text-sm"
          value={selectedBranch}
          onChange={(e) => setSelectedBranch(e.target.value)}
        >
          {branchOptions.map((branch) => (
            <option key={branch} value={branch}>
              {branch}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-left min-w-[700px]">
          <thead className="bg-gray-50 border-b text-xs uppercase text-gray-500">
            <tr>
              <th className="px-6 py-4">Roll No</th>
              <th className="px-6 py-4">Name</th>
              <th className="px-6 py-4">Branch</th>
              <th className="px-6 py-4">Year</th>
              <th className="px-6 py-4">Mobile No</th>
              <th className="px-6 py-4">College</th>
              <th className="px-6 py-4">Biometric ID</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="px-6 py-10 text-center text-gray-400">
                  Loading students...
                </td>
              </tr>
            ) : filteredStudents.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-10 text-center text-gray-400">
                  No students found.
                </td>
              </tr>
            ) : (
              filteredStudents.map((student) => (
                <tr
                  key={`${student.roll_no}-${student.college}`}
                  className="hover:bg-gray-50"
                >
                  <td className="px-6 py-4 font-medium">{student.roll_no}</td>
                  <td className="px-6 py-4 font-medium text-gray-900">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/dashboard/students/${encodeURIComponent(student.roll_no)}`)
                      }
                      className="text-left hover:text-blue-600 hover:underline transition"
                    >
                      {student.name}
                    </button>
                  </td>
                  <td className="px-6 py-4">{student.branch}</td>
                  <td className="px-6 py-4">{student.year}</td>
                  <td className="px-6 py-4">{student.mobile_no || <span className="text-gray-400">—</span>}</td>
                  <td
                    className="px-6 py-4 text-sm max-w-[150px] truncate"
                    title={student.college}
                  >
                    {student.college}
                  </td>
                  <td className="px-6 py-4">
                    {student.biometric_id ? (
                      <span className="text-green-600 font-mono text-sm">
                        {student.biometric_id}
                      </span>
                    ) : (
                      <span className="text-gray-400 italic text-sm">Not set</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="inline-flex gap-3">
                      <button
                        type="button"
                        aria-label={`View details for ${student.name}`}
                        title="View student details"
                        onClick={() =>
                          navigate(`/dashboard/students/${encodeURIComponent(student.roll_no)}`)
                        }
                        className="text-gray-600 hover:text-black"
                      >
                        <Eye size={17} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${student.name}`}
                        title="Modify student"
                        onClick={() => openEditModal(student)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        <Pencil size={17} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${student.name}`}
                        onClick={() => handleDeleteStudent(student)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-2xl w-full max-w-md space-y-4 shadow-xl">
            <h2 className="text-xl font-bold">
              {editingRollNo !== null ? "Edit Student" : "Register Student"}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Roll No *</label>
                <input
                  type="text"
                  placeholder="e.g. 101"
                  disabled={editingRollNo !== null}
                  className="w-full p-2 border rounded-lg disabled:bg-gray-100 disabled:text-gray-500"
                  value={formState.roll_no}
                  onChange={(e) => setFormState({ ...formState, roll_no: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Full Name *</label>
                <input
                  type="text"
                  placeholder="Student Name"
                  className="w-full p-2 border rounded-lg"
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Branch *</label>
                <input
                  type="text"
                  placeholder="e.g. CSE"
                  className="w-full p-2 border rounded-lg"
                  value={formState.branch}
                  onChange={(e) => setFormState({ ...formState, branch: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Year *</label>
                <input
                  type="number"
                  placeholder="1-6"
                  className="w-full p-2 border rounded-lg"
                  min={1}
                  max={6}
                  value={formState.year}
                  onChange={(e) =>
                    setFormState({ ...formState, year: parseInt(e.target.value, 10) || 1 })
                  }
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">Mobile Number</label>
                <input
                  type="text"
                  placeholder="e.g. 9876543210"
                  className="w-full p-2 border rounded-lg"
                  value={formState.mobile_no}
                  onChange={(e) => setFormState({ ...formState, mobile_no: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">College</label>
                <input
                  type="text"
                  readOnly
                  className="w-full p-2 border rounded-lg bg-gray-100 text-gray-600"
                  value={currentCollege}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-gray-500 mb-1 block">
                  Biometric ID (optional)
                </label>
                <input
                  type="text"
                  placeholder="Leave blank if no scanner is connected"
                  className="w-full p-2 border rounded-lg"
                  value={formState.biometric_id}
                  onChange={(e) => setFormState({ ...formState, biometric_id: e.target.value })}
                />
              </div>
            </div>

            <div className="flex gap-2 pt-4">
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
                onClick={handleSaveStudent}
                className="flex-1 py-2 bg-black text-white rounded-lg hover:bg-gray-800 disabled:opacity-50"
              >
                {isSaving
                  ? "Saving..."
                  : editingRollNo !== null
                  ? "Update Student"
                  : "Save Student"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Students;
