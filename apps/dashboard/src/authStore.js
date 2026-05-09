import { create } from "zustand";
import { setCachedToken } from "./api.js";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";
const SESSION_FLAG = "bvai_has_session";

function getRuntimeConfig() {
  try {
    return JSON.parse(localStorage.getItem("bvai_runtime_config_v1") || "{}");
  } catch {
    return {};
  }
}

function apiBase() {
  const cfg = getRuntimeConfig();
  return cfg.apiBase || API_BASE;
}

function apiHeaders() {
  return {
    "Content-Type": "application/json"
  };
}

function hasSession() {
  try {
    return localStorage.getItem(SESSION_FLAG) === "1";
  } catch {
    return false;
  }
}

function setSession() {
  try { localStorage.setItem(SESSION_FLAG, "1"); } catch {}
}

function clearSession() {
  try { localStorage.removeItem(SESSION_FLAG); } catch {}
}

export const useAuthStore = create((set, get) => ({
  user: null,
  tenants: [],
  activeTenant: null,
  accessToken: null,
  isAuthenticated: false,
  loading: false,

  login: async (email, password) => {
    set({ loading: true });
    try {
      const res = await fetch(`${apiBase()}/v1/auth/login`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ email, password }),
        credentials: "include"
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
        throw new Error(error.error || "Login failed");
      }

      const data = await res.json();
      setSession();
      setCachedToken(data.accessToken);
      set({
        user: data.user,
        tenants: data.tenants || [],
        activeTenant: data.tenants?.[0] || null,
        accessToken: data.accessToken,
        isAuthenticated: true,
        loading: false
      });
      return data;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  signup: async (email, password, name, tenantName) => {
    set({ loading: true });
    try {
      const res = await fetch(`${apiBase()}/v1/auth/signup`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ email, password, name, tenantName }),
        credentials: "include"
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
        throw new Error(error.error || "Signup failed");
      }

      const data = await res.json();
      setSession();
      setCachedToken(data.accessToken);
      set({
        user: data.user,
        tenants: [{ id: data.tenant.id, tenant_name: data.tenant.name, plan: data.tenant.plan, role: data.tenant.role }],
        activeTenant: { id: data.tenant.id, tenant_name: data.tenant.name, plan: data.tenant.plan, role: data.tenant.role },
        accessToken: data.accessToken,
        isAuthenticated: true,
        loading: false
      });
      return data;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  logout: async () => {
    try {
      await fetch(`${apiBase()}/v1/auth/logout`, { method: "POST", headers: apiHeaders(), credentials: "include" });
    } catch {
    }
    clearSession();
    setCachedToken(null);
    set({ user: null, tenants: [], activeTenant: null, accessToken: null, isAuthenticated: false });
  },

  setActiveTenant: (tenant) => {
    set({ activeTenant: tenant });
  },

  checkAuth: async () => {
    if (!hasSession()) {
      return false;
    }
    try {
      const res = await fetch(`${apiBase()}/v1/auth/me`, { headers: apiHeaders(), credentials: "include" });
      if (!res.ok) {
        clearSession();
        set({ user: null, tenants: [], activeTenant: null, accessToken: null, isAuthenticated: false });
        return false;
      }
      const data = await res.json().catch(() => ({}));
      const token = data.accessToken || get().accessToken;
      setCachedToken(token);
      set({
        user: data.user,
        tenants: data.tenants || [],
        activeTenant: data.tenants?.[0] || null,
        accessToken: token,
        isAuthenticated: true
      });
      return true;
    } catch {
      clearSession();
      set({ user: null, tenants: [], activeTenant: null, accessToken: null, isAuthenticated: false });
      return false;
    }
  }
}));
