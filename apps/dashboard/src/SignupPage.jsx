import React, { useState } from "react";
import { useAuthStore } from "./authStore.js";

export function SignupPage({ onNavigate }) {
  const signup = useAuthStore((s) => s.signup);
  const loading = useAuthStore((s) => s.loading);
  const [form, setForm] = useState({ email: "", password: "", name: "", tenantName: "" });
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (form.password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }

    try {
      await signup(form.email, form.password, form.name, form.tenantName);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <div className="authHeader">
          <h1>BVAI</h1>
          <p>Create your account</p>
        </div>

        <form onSubmit={handleSubmit} className="authForm">
          {error && <div className="authError">{error}</div>}

          <label>
            Full Name
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="John Doe"
              required
              autoComplete="name"
            />
          </label>

          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="you@company.com"
              required
              autoComplete="email"
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              placeholder="Min 8 characters"
              required
              autoComplete="new-password"
            />
          </label>

          <label>
            Workspace Name (optional)
            <input
              type="text"
              value={form.tenantName}
              onChange={(e) => setForm((p) => ({ ...p, tenantName: e.target.value }))}
              placeholder="My Company"
              autoComplete="organization"
            />
          </label>

          <button type="submit" className="authButton" disabled={loading}>
            {loading ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <div className="authFooter">
          <p>
            Already have an account?{" "}
            <span className="authLink" onClick={() => onNavigate("login")}>
              Sign in
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
