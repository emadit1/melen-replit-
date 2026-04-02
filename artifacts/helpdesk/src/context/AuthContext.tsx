import React, { createContext, useContext, useEffect, useState } from "react";
import {
  User,
  LoginRequest,
  login as apiLogin,
  getCurrentUser,
  logout as apiLogout,
  ApiError,
} from "@workspace/api-client-react";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (data: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** نسخة احتياطية عند انقطاع مؤقت للـ API (503/شبكة) حتى لا يُطرد المستخدم لصفحة الدخول */
const USER_CACHE_KEY = "helpdesk_auth_user_cache";

function readCachedUser(): User | null {
  try {
    const raw = sessionStorage.getItem(USER_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem("auth_token");
      if (token) {
        try {
          const userData = await getCurrentUser({
            headers: { Authorization: `Bearer ${token}` },
          });
          setUser(userData);
          sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(userData));
        } catch (error) {
          console.error("Auth init failed", error);
          if (error instanceof ApiError && error.status === 401) {
            localStorage.removeItem("auth_token");
            sessionStorage.removeItem(USER_CACHE_KEY);
          } else {
            const cached = readCachedUser();
            if (cached) setUser(cached);
          }
        }
      }
      setIsLoading(false);
    };
    initAuth();
  }, []);

  const login = async (data: LoginRequest) => {
    const res = await apiLogin(data);
    localStorage.setItem("auth_token", res.token);
    setUser(res.user);
    sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(res.user));
  };

  const logout = async () => {
    try {
      const token = localStorage.getItem("auth_token");
      if (token) {
        await apiLogout({ headers: { Authorization: `Bearer ${token}` } });
      }
    } catch (e) {
      console.error(e);
    } finally {
      localStorage.removeItem("auth_token");
      sessionStorage.removeItem(USER_CACHE_KEY);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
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
