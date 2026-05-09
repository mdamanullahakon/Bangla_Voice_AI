import React, { useEffect, useState } from "react";
import { fetchCallTranscripts, fetchCallAudit } from "./api.js";

export function CallDetailDrawer({ callId, config, onClose }) {
  const [transcripts, setTranscripts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!callId) return;
    let cancelled = false;
    async function loadDetails() {
      setLoading(true);
      try {
        const [items, auditItems] = await Promise.all([
          fetchCallTranscripts(callId, config),
          fetchCallAudit(callId, config)
        ]);
        if (!cancelled) {
          setTranscripts(items);
          setLogs(auditItems);
        }
      } catch (err) {
        console.error("Failed to load call details:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadDetails();
    return () => { cancelled = true; };
  }, [callId, config]);

  function formatTime(iso) {
    return iso ? new Date(iso).toLocaleTimeString() : "-";
  }

  return (
    <div className="drawer" onClick={onClose}>
      <div className="drawerContent" onClick={e => e.stopPropagation()}>
        <header className="drawerHeader">
          <h3>Call Details</h3>
          <button onClick={onClose} className="btn btnWhite">Close</button>
        </header>
        
        <div className="drawerBody">
          <h4>Transcripts ({transcripts.length})</h4>
          {loading ? <p>Loading...</p> : transcripts.length === 0 ? (
            <div className="emptyState">No transcripts recorded for this call.</div>
          ) : (
            <ul className="transcriptList">
              {transcripts.map(t => (
                <li key={t.id} className={`msg msg-${t.speaker}`}>
                  <span className="msgMeta">
                    <strong>{t.speaker}</strong> · {formatTime(t.createdAt)}
                  </span>
                  <p>{t.content}</p>
                </li>
              ))}
            </ul>
          )}

          <h4 style={{ marginTop: "20px" }}>Event Timeline ({logs.length})</h4>
          {logs.length === 0 ? (
            <div className="emptyState">No audit events recorded.</div>
          ) : (
            <div className="timeline">
              {logs.map(log => (
                <div key={log.id} className="timelineItem">
                  <span className="timelineTime">{formatTime(log.createdAt)}</span>
                  <span className="timelineType">{log.event_type}</span>
                  <span className="timelineStatus">{log.from_status || "start"} → {log.to_status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
