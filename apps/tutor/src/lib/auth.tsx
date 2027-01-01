// apps/tutor/src/lib/auth.tsx
import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import {
  clearStoredSession,
  getProfile,
  getStoredSession,
  isAccessTokenExpired,
  login as apiLogin,
  logout as apiLogout,
} from "./api";
import { getAccessTokenExpirationTime } from "../../../auth-resilience";

export interface User {
  id?: string;
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  second_name?: string;
  full_name?: string;
  country?: string;
  role?: string;
  avatar?: string;
  bio?: string;
  headline?: string;
  phone?: string;
  website?: string;
  linkedin?: string;
  twitter?: string;
  youtube?: string;
  expertise?: string;
  experience?: string;
  momo_number?: string;
  momo_provider?: string;
  bank_name?: string;
  bank_account?: string;
  bank_account_name?: string;
  avg_rating?: number;
  total_students?: number;
  total_revenue?: number;
  total_courses?: number;
}

interface AuthContextType {
  user: User | null;
  setUser: (user: User | null) => void;
  login: (email: string, password: string, keepSignedIn?: boolean) => Promise<any>;
  logout: () => Promise<void>;
  isLoading: boolean;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function canAccessTutorPortal(role: string | undefined) {
  const normalizedRole = role?.toLowerCase();
  return normalizedRole === "tutor" || normalizedRole === "admin";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadUser = async () => {
      const session = getStoredSession();
      if ((!session?.access || isAccessTokenExpired(session.access)) && !session?.refresh) {
        clearStoredSession();
        setUser(null);
        setIsLoading(false);
        return;
      }

      try {
        const profile = await getProfile();
        if (canAccessTutorPortal(profile?.role)) {
          setUser(profile);
        } else {
          clearStoredSession();
          setUser(null);
        }
      } catch (error) {
        console.error("Failed to load user profile:", error);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };
    loadUser();
  }, []);

  useEffect(() => {
    if (!user) return;
    let timeout: number | undefined;
    let active = true;

    const scheduleSessionCheck = (retryDelay = 0) => {
      const session = getStoredSession();
      if (!session?.refresh) {
        clearStoredSession();
        setUser(null);
        return;
      }
      const expirationTime = getAccessTokenExpirationTime(session.access);
      const delay = Math.max(
        retryDelay,
        !session.access
          ? 0
          : expirationTime === null
            ? 30_000
            : Math.max(0, expirationTime - Date.now() - 30_000),
      );
      timeout = window.setTimeout(async () => {
        try {
          const profile = await getProfile();
          if (!canAccessTutorPortal(profile?.role)) {
            clearStoredSession();
            if (active) setUser(null);
            return;
          }
          if (active) setUser(profile);
        } catch (error) {
          console.error("Failed to validate the tutor session:", error);
          const currentSession = getStoredSession();
          if (!currentSession?.refresh) {
            clearStoredSession();
            if (active) setUser(null);
            return;
          }
          if (active) scheduleSessionCheck(30_000);
          return;
        }
        if (active) scheduleSessionCheck();
      }, delay);
    };

    scheduleSessionCheck();
    return () => {
      active = false;
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
  }, [user?.id]);

  const login = async (email: string, password: string, keepSignedIn = true) => {
    const session = await apiLogin(email, password, keepSignedIn);
    try {
      const profile = await getProfile();
      if (!profile) {
        throw new Error("Sign-in succeeded, but your tutor profile could not be loaded.");
      }
      if (!canAccessTutorPortal(profile.role)) {
        throw new Error(
          "This account does not have Tutor access. Sign up through the Tutor portal to create a Tutor account.",
        );
      }
      setUser(profile);
    } catch (error) {
      clearStoredSession();
      setUser(null);
      throw error;
    }
    return session;
  };

  const logout = async () => {
    await apiLogout();
    setUser(null);
    // Force reload to clear all state
    window.location.href = "/tutor";
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        login,
        logout,
        isLoading,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
