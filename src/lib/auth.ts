export interface AuthSession {
  isAuthenticated: boolean;
  userId: string;
  name: string;
  role: string;
  college: string;
}

const AUTH_STORAGE_KEY = "bioattend-auth";

export function getAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as AuthSession;
  } catch {
    return null;
  }
}

export function setAuthSession(session: AuthSession): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function clearAuthSession(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

export function getCurrentCollege(): string {
  return getAuthSession()?.college?.trim() || "";
}
