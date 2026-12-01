"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from "react";

const TOKEN_KEY = "medicore_patient_token";
const USER_KEY = "medicore_patient_user";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const afterLoginRef = useRef(null);

  useEffect(() => {
    try {
      const t = localStorage.getItem(TOKEN_KEY);
      const u = localStorage.getItem(USER_KEY);
      if (t) setToken(t);
      if (u) setUser(JSON.parse(u));
    } catch {
      /* ignore corrupted storage */
    }
    setReady(true);
  }, []);

  const openLogin = useCallback((onSuccess) => {
    afterLoginRef.current = typeof onSuccess === "function" ? onSuccess : null;
    setLoginOpen(true);
  }, []);

  const closeLogin = useCallback(() => {
    afterLoginRef.current = null;
    setLoginOpen(false);
  }, []);

  // pass the verify-otp response straight in
  const login = useCallback((data) => {
    const profile = { ...data.user, patient: data.patient };
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(profile));
    setToken(data.token);
    setUser(profile);
    setLoginOpen(false);

    const cb = afterLoginRef.current;
    afterLoginRef.current = null;
    if (cb) setTimeout(cb, 0);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ token, user, ready, loginOpen, openLogin, closeLogin, login, logout }),
    [token, user, ready, loginOpen, openLogin, closeLogin, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}