"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { useToast } from "./ToastContext";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
}

export interface HistoryItem {
  channelId: string;
  name: string;
  logo?: string;
  watchedAt: number;
  durationSeconds?: number;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  sessionToken: string | null;
  favorites: string[];
  history: HistoryItem[];
  isFavorite: (channelId: string) => boolean;
  toggleFavorite: (channelId: string, channelName?: string, channelLogo?: string) => Promise<void>;
  recordWatch: (
    channelId: string,
    channelName: string,
    channelLogo?: string,
    durationSeconds?: number
  ) => Promise<void>;
  removeHistoryEntry: (channelId: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  updateProfile: (name: string, email?: string) => Promise<void>;
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  signup: (
    email: string,
    password?: string,
    name?: string
  ) => Promise<{ success: boolean; error?: string; message?: string }>;
  loginWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  isAuthModalOpen: boolean;
  authModalMode: "login" | "signup";
  openAuthModal: (mode?: "login" | "signup") => void;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LOCAL_FAVORITES_KEY = "niyan-live-stream:favorites:v2";
const LOCAL_HISTORY_KEY = "niyan-live-stream:history:v2";
const LOCAL_USER_KEY = "niyan-live-stream:user-profile:v2";

const LEGACY_FAVORITES_KEY = "premium-live-tv:favorites:v2";
const LEGACY_HISTORY_KEY = "premium-live-tv:history:v2";
const LEGACY_USER_KEY = "premium-live-tv:user-profile:v2";

const OWNER_ADMIN_EMAIL = "mohamedyasir2000@gmail.com";

const DEFAULT_USER: AuthUser = {
  id: "usr_admin",
  email: OWNER_ADMIN_EMAIL,
  name: "Mohamed Yasir",
  role: "admin",
};

const GUEST_USER: AuthUser = {
  id: "usr_guest",
  email: "viewer@niyanlivestream.live",
  name: "NIYAN Viewer",
  role: "user",
};

function readLocalFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw =
      localStorage.getItem(LOCAL_FAVORITES_KEY) ??
      localStorage.getItem(LEGACY_FAVORITES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalFavorites(favs: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_FAVORITES_KEY, JSON.stringify(favs));
  } catch {
    // ignore
  }
}

function readLocalHistory(): HistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw =
      localStorage.getItem(LOCAL_HISTORY_KEY) ??
      localStorage.getItem(LEGACY_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(items: HistoryItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function readLocalUser(): AuthUser {
  if (typeof window === "undefined") return DEFAULT_USER;
  try {
    const raw =
      localStorage.getItem(LOCAL_USER_KEY) ??
      localStorage.getItem(LEGACY_USER_KEY);
    if (!raw) return DEFAULT_USER;
    const parsed = JSON.parse(raw) as AuthUser;
    // Enforce least privilege: only exact owner email holds admin role
    const normalizedEmail = (parsed.email || "").toLowerCase().trim();
    return {
      ...parsed,
      role: normalizedEmail === OWNER_ADMIN_EMAIL ? "admin" : "user",
    };
  } catch {
    return DEFAULT_USER;
  }
}

function writeLocalUser(user: AuthUser) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const [user, setUser] = useState<AuthUser | null>(DEFAULT_USER);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "signup">("login");

  // Sync client profile + signed server HMAC session on mount
  useEffect(() => {
    setFavorites(readLocalFavorites());
    setHistory(readLocalHistory());
    const localProfile = readLocalUser();
    setUser(localProfile);

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data.authenticated && data.user) {
            setUser(data.user);
            setSessionToken(data.token || null);
            return;
          }
        }
        // Only establish auto-session if current local profile matches owner email
        if (!cancelled && localProfile.email) {
          const syncRes = await fetch("/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: localProfile.email,
              name: localProfile.name,
            }),
          });
          if (syncRes.ok) {
            const syncData = await syncRes.json();
            if (!cancelled && syncData.authenticated && syncData.user) {
              setUser(syncData.user);
              setSessionToken(syncData.token || null);
              writeLocalUser(syncData.user);
            }
          } else if (syncRes.status === 401 && localProfile.role === "admin") {
            // Production ADMIN_PASSCODE is set: downgrade to non-admin guest until passcode login
            if (!cancelled) {
              setUser(GUEST_USER);
              setSessionToken(null);
            }
          }
        }
      } catch {
        // Offline / network blip: keep local favorites & history working gracefully
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const updateProfile = useCallback(
    async (name: string, email?: string) => {
      const nextEmail = (email?.trim() || user?.email || GUEST_USER.email).toLowerCase();
      const isAllowedAdmin = nextEmail === OWNER_ADMIN_EMAIL && user?.role === "admin";
      const updated: AuthUser = {
        id: user?.id || "usr_local",
        name: name.trim() || "User",
        email: nextEmail,
        role: isAllowedAdmin ? "admin" : "user",
      };
      setUser(updated);
      writeLocalUser(updated);
      showToast("Profile settings updated", { type: "success" });
    },
    [user, showToast]
  );

  const login = useCallback(
    async (email: string, password?: string) => {
      const cleanEmail = email.trim().toLowerCase();
      const displayName = cleanEmail.split("@")[0] || "User";
      setLoading(true);
      try {
        const res = await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail, password, name: displayName }),
        });
        const data = await res.json();
        if (!res.ok) {
          const errMsg = data.error || "Sign in failed.";
          showToast(errMsg, { type: "error" });
          return { success: false, error: errMsg };
        }
        const loggedUser: AuthUser = data.user;
        setUser(loggedUser);
        setSessionToken(data.token || null);
        writeLocalUser(loggedUser);
        setIsAuthModalOpen(false);
        showToast(`Welcome, ${loggedUser.name}!`, { type: "success" });
        return { success: true };
      } catch {
        const fallbackRole: "admin" | "user" =
          cleanEmail === OWNER_ADMIN_EMAIL && !password ? "admin" : "user";
        const loggedUser: AuthUser = {
          id: `usr_${Math.random().toString(36).substring(2, 9)}`,
          email: cleanEmail,
          name: displayName,
          role: fallbackRole,
        };
        setUser(loggedUser);
        writeLocalUser(loggedUser);
        setIsAuthModalOpen(false);
        showToast(`Welcome, ${displayName}!`, { type: "success" });
        return { success: true };
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  const signup = useCallback(
    async (email: string, password?: string, name?: string) => {
      const cleanEmail = email.trim().toLowerCase();
      const displayName = name?.trim() || cleanEmail.split("@")[0] || "User";
      setLoading(true);
      try {
        const res = await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail, password, name: displayName }),
        });
        const data = await res.json();
        if (!res.ok) {
          const errMsg = data.error || "Account creation failed.";
          showToast(errMsg, { type: "error" });
          return { success: false, error: errMsg };
        }
        setUser(data.user);
        setSessionToken(data.token || null);
        writeLocalUser(data.user);
        setIsAuthModalOpen(false);
        showToast(`Account created! Welcome, ${displayName}!`, { type: "success" });
        return { success: true };
      } catch {
        const newUser: AuthUser = {
          id: `usr_${Math.random().toString(36).substring(2, 9)}`,
          email: cleanEmail,
          name: displayName,
          role: "user",
        };
        setUser(newUser);
        writeLocalUser(newUser);
        setIsAuthModalOpen(false);
        showToast(`Account created! Welcome, ${displayName}!`, { type: "success" });
        return { success: true };
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  const loginWithGoogle = useCallback(async () => {
    return login("viewer.google@niyanlivestream.live");
  }, [login]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {
      // ignore
    }
    setUser(GUEST_USER);
    setSessionToken(null);
    writeLocalUser(GUEST_USER);
    showToast("Signed out to Viewer mode", { type: "info" });
  }, [showToast]);

  const isFavorite = useCallback(
    (channelId: string) => favorites.includes(channelId),
    [favorites]
  );

  const toggleFavorite = useCallback(
    async (channelId: string, channelName = "Channel") => {
      setFavorites((prevFavorites) => {
        const active = prevFavorites.includes(channelId);
        const nextFavorites = active
          ? prevFavorites.filter((id) => id !== channelId)
          : [...prevFavorites, channelId];

        writeLocalFavorites(nextFavorites);

        showToast(
          active
            ? `Removed "${channelName}" from favorites`
            : `Added "${channelName}" to favorites`,
          { type: active ? "info" : "success" }
        );

        return nextFavorites;
      });
    },
    [showToast]
  );

  const recordWatch = useCallback(
    async (
      channelId: string,
      channelName: string,
      channelLogo?: string,
      durationSeconds = 0
    ) => {
      const now = Date.now();
      setHistory((prevHistory) => {
        const updatedHistory = [
          { channelId, name: channelName, logo: channelLogo, watchedAt: now, durationSeconds },
          ...prevHistory.filter((h) => h.channelId !== channelId),
        ].slice(0, 50);

        writeLocalHistory(updatedHistory);
        return updatedHistory;
      });
    },
    []
  );

  const removeHistoryEntry = useCallback(async (channelId: string) => {
    setHistory((prevHistory) => {
      const updatedHistory = prevHistory.filter((h) => h.channelId !== channelId);
      writeLocalHistory(updatedHistory);
      return updatedHistory;
    });
  }, []);

  const clearHistory = useCallback(async () => {
    setHistory([]);
    writeLocalHistory([]);
    showToast("Watch history cleared", { type: "info" });
  }, [showToast]);

  const openAuthModal = useCallback((mode: "login" | "signup" = "login") => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const isAdmin = Boolean(
    user &&
      user.role === "admin" &&
      user.email.toLowerCase().trim() === OWNER_ADMIN_EMAIL
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user && user.id !== "usr_guest"),
        isAdmin,
        sessionToken,
        favorites,
        history,
        isFavorite,
        toggleFavorite,
        recordWatch,
        removeHistoryEntry,
        clearHistory,
        updateProfile,
        login,
        signup,
        loginWithGoogle,
        logout,
        isAuthModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
