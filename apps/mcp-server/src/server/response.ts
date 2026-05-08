export function jsonContent(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value, null, 2),
      },
    ],
  };
}

export function errorContent(prefix: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);

  return {
    content: [{ type: "text" as const, text: `${prefix}: ${message}` }],
  };
}

export function auditToolCall(input: {
  toolName: string;
  engine: string;
  durationMs: number;
  success: boolean;
  workspaceId: string;
}) {
  console.log(
    JSON.stringify({
      event: "mcp_tool_executed",
      workspaceId: input.workspaceId,
      toolName: input.toolName,
      engine: input.engine,
      durationMs: input.durationMs,
      success: input.success,
    }),
  );
}
