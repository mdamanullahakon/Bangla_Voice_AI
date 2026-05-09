import React from "react";

export function Toast({ message, type, onClose }) {
  if (!message) return null;
  return (
    <div className={`toast toast-${type}`} onClick={onClose}>
      <span>{message}</span>
      <button className="toastClose" onClick={(e) => { e.stopPropagation(); onClose(); }}>×</button>
    </div>
  );
}
