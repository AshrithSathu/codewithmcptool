import { captureMcpToolExecuted } from "./analytics.js";
import { getMcpRequestContext } from "./request-context.js";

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
  const requestContext = getMcpRequestContext();
  const workspaceId = requestContext?.tenantConfig.workspaceId ?? input.workspaceId;

  console.log(
    JSON.stringify({
      event: "mcp_tool_executed",
      workspaceId,
      toolName: input.toolName,
      engine: input.engine,
      durationMs: input.durationMs,
      success: input.success,
    }),
  );

  if (requestContext) {
    captureMcpToolExecuted({
      tenantConfig: requestContext.tenantConfig,
      toolName: input.toolName,
      integration: input.engine,
      durationMs: input.durationMs,
      success: input.success,
    });
  }
}
