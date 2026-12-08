export type AgUiEventType = "RUN_STARTED" | "TOOL_CALL_START" | "STATE_DELTA" | "RUN_FINISHED";

export interface AgUiEvent {
  type: AgUiEventType;
  runId: string;
  timestamp: string;
  intent?: string;
  toolName?: string;
  status?: string;
  channel?: string;
  delta?: Record<string, unknown>;
}

/**
 * Builds a typed AG-UI lifecycle event frame for AnnieUserHub WebSocket streaming.
 */
export function buildAgUiEvent(
  type: AgUiEventType,
  runId: string,
  extra: Omit<AgUiEvent, "type" | "runId" | "timestamp"> = {}
): AgUiEvent {
  return {
    type,
    runId,
    timestamp: new Date().toISOString(),
    ...extra,
  };
}
