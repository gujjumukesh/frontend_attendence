import React, { useState } from "react";
import { motion } from "framer-motion";
import { Save, Bell, Fingerprint, MessageSquare, Info } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const SETTINGS_STORAGE_KEY = "bioattend-settings";

interface AppSettings {
  biometricTimeout: string;
  notifyAbsentees: boolean;
  saveAttendanceLogs: boolean;
}

const loadInitialSettings = (): AppSettings => {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        biometricTimeout: String(parsed.biometricTimeout ?? "5"),
        notifyAbsentees: Boolean(parsed.notifyAbsentees ?? true),
        saveAttendanceLogs: Boolean(parsed.saveAttendanceLogs ?? true),
      };
    }
  } catch {
    // Fallback to defaults
  }
  return {
    biometricTimeout: "5",
    notifyAbsentees: true,
    saveAttendanceLogs: true,
  };
};

const Settings = () => {
  const initial = loadInitialSettings();
  const [biometricTimeout, setBiometricTimeout] = useState(initial.biometricTimeout);
  const [notifyAbsentees, setNotifyAbsentees] = useState(initial.notifyAbsentees);
  const [saveAttendanceLogs, setSaveAttendanceLogs] = useState(initial.saveAttendanceLogs);
  const { toast } = useToast();

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: AppSettings = {
      biometricTimeout,
      notifyAbsentees,
      saveAttendanceLogs,
    };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
    toast({
      title: "Settings Saved",
      description: "Preferences saved locally in this browser.",
    });
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-gray-800">Settings</h1>
        <p className="text-gray-500">Configure your BioAttend system preferences</p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Biometric Settings */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center mb-4">
            <Fingerprint className="text-blue-500 mr-3" size={24} />
            <h2 className="text-xl font-bold text-gray-800">Biometric Settings</h2>
          </div>

          <div className="space-y-2">
            <label htmlFor="biometricTimeout" className="block text-sm font-medium text-gray-700">
              Scanner Timeout (minutes)
            </label>
            <input
              id="biometricTimeout"
              type="number"
              min={1}
              max={30}
              className="w-full sm:w-64 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
              value={biometricTimeout}
              onChange={(e) => setBiometricTimeout(e.target.value)}
            />
            <p className="text-sm text-gray-500">
              Used when a biometric scanner is connected. Not required for Manual Roll-Call mode.
            </p>
          </div>
        </div>

        {/* Notification Settings */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center mb-4">
            <Bell className="text-amber-500 mr-3" size={24} />
            <h2 className="text-xl font-bold text-gray-800">Notification Preferences</h2>
          </div>

          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                checked={notifyAbsentees}
                onChange={(e) => setNotifyAbsentees(e.target.checked)}
              />
              Enable absentee SMS reminders
            </label>

            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                checked={saveAttendanceLogs}
                onChange={(e) => setSaveAttendanceLogs(e.target.checked)}
              />
              Keep detailed attendance logs for reporting
            </label>
          </div>
        </div>

        {/* SMS Backend Info */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 space-y-3">
          <div className="flex items-center">
            <MessageSquare className="text-purple-500 mr-3" size={24} />
            <h2 className="text-xl font-bold text-gray-800">Twilio SMS Backend</h2>
          </div>
          <div className="flex gap-3 p-4 rounded-lg bg-blue-50 border border-blue-100 text-sm text-blue-900">
            <Info className="shrink-0 mt-0.5 text-blue-600" size={18} />
            <div className="space-y-1">
              <p className="font-medium">
                For security, Twilio credentials are configured on the backend server — not in the
                browser.
              </p>
              <p className="text-blue-800">
                Set <code>TWILIO_ACCOUNT_SID</code>, <code>TWILIO_AUTH_TOKEN</code>, and{" "}
                <code>TWILIO_FROM_NUMBER</code> in <code>attendence_sms/backend/.env</code> and run{" "}
                <code>python api/send_sms.py</code>. For production frontend builds, set{" "}
                <code>VITE_API_BASE_URL</code>.
              </p>
            </div>
          </div>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          type="submit"
          className="px-8 py-3 bg-blue-600 text-white rounded-lg font-medium flex items-center hover:bg-blue-700 transition"
        >
          <Save className="mr-2" size={18} />
          Save Settings
        </motion.button>
      </form>
    </div>
  );
};

export default Settings;
