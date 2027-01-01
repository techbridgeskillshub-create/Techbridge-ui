// apps/student/src/lib/auth.tsx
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

interface User {
  id?: string;
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  second_name?: string;
  full_name?: string;
  country?: string;
  role?: string;
  avatar?: string | null;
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isClient, setIsClient] = useState(false);

  // Only run on client-side
  useEffect(() => {
    setIsClient(true);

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
        setUser(profile);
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
          if (active) setUser(profile);
        } catch (error) {
          console.error("Failed to validate the student session:", error);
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
      setUser(profile);
      return session;
    } catch (error) {
      console.error("Failed to load profile after login:", error);
      return session;
    }
  };

  const logout = async () => {
    await apiLogout();
    setUser(null);
  };

  // During SSR, render with default values
  // This prevents the "useAuth must be used within AuthProvider" error during SSR
  if (!isClient) {
    return (
      <AuthContext.Provider
        value={{
          user: null,
          setUser: () => {},
          login: async () => ({}),
          logout: async () => {},
          isLoading: true,
          isAuthenticated: false,
        }}
      >
        {children}
      </AuthContext.Provider>
    );
  }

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
    // During SSR, return a default context instead of throwing
    if (typeof window === "undefined") {
      return {
        user: null,
        setUser: () => {},
        login: async () => ({}),
        logout: async () => {},
        isLoading: false,
        isAuthenticated: false,
      };
    }
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
