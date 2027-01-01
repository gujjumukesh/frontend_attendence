import { Navigate } from "react-router-dom";
import { getAuthSession } from "@/lib/auth";

interface RoleGuardProps {
  children: React.ReactNode;
  requiredRole: "admin" | "student";
}

const RoleGuard = ({ children, requiredRole }: RoleGuardProps) => {
  const auth = getAuthSession();
  const role: string | null = auth?.role ? String(auth.role).toLowerCase() : null;

  if (!role) return <Navigate to="/login" replace />;

  if (requiredRole === "admin" && role !== "admin") return <Navigate to="/student" replace />;
  if (requiredRole === "student" && role !== "student") return <Navigate to="/dashboard" replace />;

  return <>{children}</>;
};

export default RoleGuard;
