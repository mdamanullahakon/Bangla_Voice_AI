import React from "react";
import { createRoot } from "react-dom/client";
import { Router } from "./Router.jsx";
import { useAuthStore } from "./authStore.js";
import { setCachedToken } from "./api.js";
import "./styles.css";

const initialState = useAuthStore.getState();
if (initialState.accessToken) {
  setCachedToken(initialState.accessToken);
}

window.__authStore = useAuthStore;

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Router />
  </React.StrictMode>
);
