import { describe, test, expect, beforeAll, jest } from "@jest/globals";

describe("Orchestrator Pipeline", () => {
  test("VoicePipeline class exists and can be constructed", async () => {
    const { VoicePipeline } = await import("../src/pipeline.js");
    const pipeline = new VoicePipeline({
      sessionId: "test-session",
      agentId: "test-agent",
      tenantId: "test-tenant",
      sessionManager: { get: () => null }
    });
    expect(pipeline.sessionId).toBe("test-session");
    expect(pipeline.agentId).toBe("test-agent");
    expect(pipeline.isListening).toBe(true);
    expect(pipeline.isSpeaking).toBe(false);
  });

  test("TurnManager class exists", async () => {
    const { TurnManager } = await import("../src/turn.js");
    const tm = new TurnManager();
    expect(tm).toBeDefined();
  });

  test("AudioBuffer class exists", async () => {
    const { AudioBuffer } = await import("../src/audio.js");
    const ab = new AudioBuffer();
    expect(ab).toBeDefined();
  });
});

describe("SessionManager", () => {
  test("creates and retrieves sessions", async () => {
    const { SessionManager } = await import("../src/session.js");
    const sm = new SessionManager();
    const session = await sm.createSession("sess-1", { agentId: "agent-1" });
    expect(session.id).toBe("sess-1");
    expect(session.status).toBe("active");

    const retrieved = await sm.getSession("sess-1");
    expect(retrieved.id).toBe("sess-1");
  });

  test("removes sessions", async () => {
    const { SessionManager } = await import("../src/session.js");
    const sm = new SessionManager();
    await sm.createSession("sess-2", { agentId: "agent-2" });
    await sm.removeSession("sess-2");
    const retrieved = await sm.getSession("sess-2");
    expect(retrieved ? retrieved.status : "ended").toBe("ended");
  });

  test("getActiveCount returns correct count", async () => {
    const { SessionManager } = await import("../src/session.js");
    const sm = new SessionManager();
    await sm.createSession("active-1", {});
    await sm.createSession("active-2", {});
    expect(sm.getActiveCount()).toBe(2);
  });
});

describe("Audio Utilities", () => {
  test("AudioBuffer handles chunk lifecycle", async () => {
    const { AudioBuffer } = await import("../src/audio.js");
    const ab = new AudioBuffer();
    expect(ab.isSpeechDetected()).toBe(false);
    expect(ab.isCompleteUtterance()).toBe(false);
    ab.addChunk(Buffer.from([1, 2, 3]));
    ab.reset();
    expect(ab.getBuffer().length).toBe(0);
  });

  test("TurnManager handles interrupts", async () => {
    const { TurnManager } = await import("../src/turn.js");
    const mockWs = { send: jest.fn() };
    const tm = new TurnManager();
    tm.activityDetected();
    expect(tm.wasInterrupted()).toBe(false);
    tm.handleInterrupt(mockWs);
    expect(tm.wasInterrupted()).toBe(true);
    tm.clearInterrupt();
    expect(tm.wasInterrupted()).toBe(false);
  });
});
