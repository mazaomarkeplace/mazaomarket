import { randomUUID } from "node:crypto";
import type { NextResponse } from "next/server";

function getErrorDetails(error: unknown) {
  const record = typeof error === "object" && error !== null
    ? error as Record<string, unknown>
    : null;
  const message = error instanceof Error
    ? error.message
    : typeof record?.message === "string" ? record.message : "Unknown error";
  return {
    errorCode: typeof record?.code === "string" ? record.code : null,
    errorName: error instanceof Error ? error.name : null,
    errorMessage: message.slice(0, 300),
  };
}

export function createApiRequestDiagnostics(route: string) {
  const requestId = randomUUID();
  const startedAt = Date.now();
  let failed = false;

  return {
    attach<T extends NextResponse>(response: T) {
      const durationMs = Date.now() - startedAt;
      response.headers.set("X-Request-ID", requestId);
      if (!failed && durationMs >= 3_000) {
        console.warn("Slow API request.", { route, requestId, durationMs });
      }
      return response;
    },
    logFailure(stage: string, error: unknown) {
      failed = true;
      console.error("API request failed.", {
        route,
        requestId,
        durationMs: Date.now() - startedAt,
        stage,
        ...getErrorDetails(error),
      });
    },
  };
}
