import { COURSERA_ORIGIN, WINDOW_MESSAGE_SOURCE } from "../lib/constants";
import type { DegreeRequestContext, RuntimeMessage } from "../lib/types";

function isValidDegreeContext(value: unknown): value is DegreeRequestContext {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.userId === "number" &&
    Number.isFinite(candidate.userId) &&
    typeof candidate.degreeId === "string" &&
    candidate.degreeId.length > 0
  );
}

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_start",
  world: "ISOLATED",
  main() {
    window.addEventListener("message", (event: MessageEvent) => {
      if (event.source !== window) return;
      if (event.origin !== COURSERA_ORIGIN) return;

      const data = event.data as Record<string, unknown> | null;
      if (!data || data.source !== WINDOW_MESSAGE_SOURCE) return;

      if (data.type === "DEGREE_CALENDAR_CAPTURED") {
        const message: RuntimeMessage = {
          type: "DEGREE_CALENDAR_CAPTURED",
          payload: data.payload,
          degreeContext: isValidDegreeContext(data.degreeContext)
            ? data.degreeContext
            : undefined,
          capturedAtMs:
            typeof data.capturedAtMs === "number" ? data.capturedAtMs : Date.now(),
          pageUrl:
            typeof data.pageUrl === "string" ? data.pageUrl : window.location.href,
        };
        chrome.runtime.sendMessage(message).catch(() => undefined);
      } else if (data.type === "COURSERA_AUTH_ERROR") {
        const message: RuntimeMessage = {
          type: "COURSERA_AUTH_ERROR",
          status: typeof data.status === "number" ? data.status : 401,
          capturedAtMs:
            typeof data.capturedAtMs === "number" ? data.capturedAtMs : Date.now(),
        };
        chrome.runtime.sendMessage(message).catch(() => undefined);
      }
    });
  },
});
