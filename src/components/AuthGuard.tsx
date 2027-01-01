import { Navigate } from "react-router-dom";
import { getAuthSession } from "@/lib/auth";

const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const auth = getAuthSession();

  if (!auth || !auth.isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

export default AuthGuard;
