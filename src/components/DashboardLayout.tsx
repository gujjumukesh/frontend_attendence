import React, { useState, useEffect } from "react";
import { useNavigate, useLocation, Outlet } from "react-router-dom";
import {
  Home,
  Users,
  BarChart3,
  MessageCircle,
  ClipboardCheck,
  CalendarDays,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { clearAuthSession, getAuthSession } from "@/lib/auth";

const DashboardLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true
  );
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  const auth = getAuthSession();
  const adminName = auth?.name || "Admin";
  const collegeName = auth?.college || "";

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsSidebarOpen(true);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleLogout = () => {
    clearAuthSession();
    toast({
      title: "Logged out",
      description: "You have been successfully logged out",
    });
    navigate("/login");
  };

  const navItems = [
    { icon: Home, label: "Dashboard", path: "/dashboard", exact: true },
    { icon: ClipboardCheck, label: "Attendance", path: "/dashboard/biometric", exact: false },
    { icon: MessageCircle, label: "Messaging", path: "/dashboard/messaging", exact: false },
    { icon: Users, label: "Students", path: "/dashboard/students", exact: false },
    { icon: BarChart3, label: "Reports", path: "/dashboard/reports", exact: false },
    { icon: CalendarDays, label: "Holidays", path: "/dashboard/holidays", exact: false },
    { icon: Settings, label: "Settings", path: "/dashboard/settings", exact: false },
  ];

  const handleNavClick = (path: string) => {
    navigate(path);
    if (window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  const isActive = (path: string, exact: boolean) =>
    exact ? location.pathname === path : location.pathname.startsWith(path);

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Mobile sidebar toggle */}
      <button
        type="button"
        aria-label={isSidebarOpen ? "Close menu" : "Open menu"}
        onClick={() => setIsSidebarOpen((prev) => !prev)}
        className="md:hidden fixed top-4 left-4 z-50 p-2 bg-white rounded-md shadow-md border border-gray-200"
      >
        {isSidebarOpen ? <X size={22} /> : <Menu size={22} />}
      </button>

      {/* Mobile backdrop */}
      {isSidebarOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/30 z-30"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-64 shrink-0 bg-white shadow-lg border-r border-gray-200 overflow-y-auto transition-transform duration-200 ease-in-out ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Sidebar header */}
          <div className="px-6 py-6 border-b border-gray-200">
            <h1 className="text-2xl font-bold text-[#1d1d1f]">BioAttend</h1>
            <p className="text-sm text-gray-600 font-medium truncate" title={adminName}>
              {adminName}
            </p>
            {collegeName && (
              <p className="text-xs text-gray-400 truncate mt-0.5" title={collegeName}>
                {collegeName}
              </p>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 py-6 px-4">
            <ul className="space-y-1">
              {navItems.map((item) => {
                const active = isActive(item.path, item.exact);
                return (
                  <li key={item.path}>
                    <button
                      type="button"
                      onClick={() => handleNavClick(item.path)}
                      className={`flex items-center w-full px-4 py-3 rounded-lg transition font-medium ${
                        active
                          ? "bg-black text-white shadow-sm"
                          : "text-gray-700 hover:bg-gray-100"
                      }`}
                    >
                      <item.icon className="w-5 h-5 mr-3 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Logout button */}
          <div className="p-4 border-t border-gray-200">
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center w-full px-4 py-3 text-red-600 rounded-lg hover:bg-red-50 transition font-medium"
            >
              <LogOut className="w-5 h-5 mr-3" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 min-w-0 overflow-y-auto">
        <main className="p-4 pt-16 md:p-6 md:pt-6 max-w-7xl mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
