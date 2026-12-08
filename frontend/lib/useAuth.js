import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/router";
import { apiRequest, getStoredToken, setStoredToken } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);

  const logout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(
    async (nextToken = token) => {
      if (!nextToken) {
        throw new Error("No token available");
      }

      const data = await apiRequest(
        "/auth/me",
        { token: nextToken },
        "Failed to fetch user.",
      );
      setUser(data.user);
      return data.user;
    },
    [token],
  );

  const login = useCallback(
    async (email, password) => {
      if (!isInitialized) {
        throw new Error("Auth system is still initializing");
      }

      const trimmedEmail = email.trim();
      const trimmedPassword = password.trim();

      if (!trimmedEmail || !trimmedPassword) {
        throw new Error("Email and password are required");
      }

      const data = await apiRequest(
        "/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            email: trimmedEmail,
            password: trimmedPassword,
          }),
        },
        "Login failed.",
      );

      setStoredToken(data.token);
      setToken(data.token);
      setUser(data.user);
      return data;
    },
    [isInitialized],
  );

  const completeLogin = useCallback((session) => {
    if (!session?.token || !session?.user?.id) {
      throw new Error("Google sign-in returned an invalid session. Please try again.");
    }
    setStoredToken(session.token);
    setToken(session.token);
    setUser(session.user);
    setLoading(false);
    setIsInitialized(true);
    return session;
  }, []);

  const register = useCallback(async (email, password) => {
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedEmail || !trimmedPassword) {
      throw new Error("Email and password are required");
    }

    return apiRequest(
      "/auth/register",
      {
        method: "POST",
        body: JSON.stringify({
          email: trimmedEmail,
          password: trimmedPassword,
        }),
      },
      "Registration failed.",
    );
  }, []);

  useEffect(() => {
    const storedToken = getStoredToken();
    if (storedToken) {
      setToken(storedToken);
    }
    setIsInitialized(true);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isInitialized) {
      return;
    }

    let cancelled = false;

    const loadUser = async () => {
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }

      if (user?.id) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        await refreshUser(token);
      } catch (error) {
        if (!cancelled) {
          // Clear only a token the API has explicitly rejected. Network and
          // server errors must not sign out a user with a valid session.
          if (error.status === 401) logout();
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadUser();
    return () => {
      cancelled = true;
    };
  }, [isInitialized, token, user?.id, refreshUser, logout]);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      isInitialized,
      login,
      completeLogin,
      register,
      logout,
      refreshUser,
      getUser: refreshUser,
      isAuthenticated: Boolean(token),
    }),
    [token, user, loading, isInitialized, login, completeLogin, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}

export function useProtectedAuth() {
  const router = useRouter();
  const auth = useAuth();
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    if (!auth.isInitialized) {
      return;
    }

    if (!auth.isAuthenticated) {
      setCheckingAuth(false);
      router.replace("/login");
      return;
    }

    if (auth.loading) {
      return;
    }

    setCheckingAuth(false);
  }, [auth.isInitialized, auth.isAuthenticated, auth.loading, router]);

  const logoutAndRedirect = useCallback(() => {
    auth.logout();
    router.push("/login");
  }, [auth, router]);

  return {
    ...auth,
    checkingAuth,
    logoutAndRedirect,
  };
}
