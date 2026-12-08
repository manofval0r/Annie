import { describe, expect, it } from "vitest";
import { buildAgUiEvent } from "../../src/core/ag-ui.js";

describe("Round 43: AG-UI Typed Stream Events", () => {
  it("constructs RUN_STARTED, TOOL_CALL_START, and RUN_FINISHED frames with ISO timestamps", () => {
    const start = buildAgUiEvent("RUN_STARTED", "r-abc123", { channel: "web" });
    expect(start.type).toBe("RUN_STARTED");
    expect(start.runId).toBe("r-abc123");
    expect(start.channel).toBe("web");
    expect(Date.parse(start.timestamp)).not.toBeNaN();

    const tool = buildAgUiEvent("TOOL_CALL_START", "r-abc123", {
      intent: "daily_briefing",
      toolName: "daily_briefing",
    });
    expect(tool.type).toBe("TOOL_CALL_START");
    expect(tool.toolName).toBe("daily_briefing");

    const done = buildAgUiEvent("RUN_FINISHED", "r-abc123", {
      intent: "daily_briefing",
      status: "completed",
    });
    expect(done.type).toBe("RUN_FINISHED");
    expect(done.status).toBe("completed");
  });
});
