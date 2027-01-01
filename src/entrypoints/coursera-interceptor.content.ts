import {
  DEGREE_CALENDAR_API_PATH,
  WINDOW_MESSAGE_SOURCE,
} from "../lib/constants";
import type { DegreeRequestContext } from "../lib/types";

declare global {
  interface Window {
    __bitsAssignmentTrackerHooked?: boolean;
  }
}

function parseDegreeContextFromBody(rawBody: unknown): DegreeRequestContext | undefined {
  try {
    let text: string | null = null;
    if (typeof rawBody === "string") {
      text = rawBody;
    } else if (rawBody instanceof ArrayBuffer) {
      text = new TextDecoder().decode(rawBody);
    } else if (ArrayBuffer.isView(rawBody)) {
      text = new TextDecoder().decode(rawBody);
    }
    if (!text) return undefined;
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (
      typeof parsed.userId === "number" &&
      Number.isFinite(parsed.userId) &&
      typeof parsed.degreeId === "string" &&
      parsed.degreeId.length > 0
    ) {
      return {
        userId: parsed.userId,
        degreeId: parsed.degreeId,
      };
    }
  } catch {
    // Ignore unparseable request bodies
  }
  return undefined;
}

export default defineContentScript({
  matches: ["https://www.coursera.org/*"],
  runAt: "document_start",
  world: "MAIN",
  main() {
    if (window.__bitsAssignmentTrackerHooked) return;
    window.__bitsAssignmentTrackerHooked = true;

    const matchesTargetUrl = (url: string): boolean => {
      return url.includes(DEGREE_CALENDAR_API_PATH);
    };

    const postCapturedPayload = (
      payload: unknown,
      degreeContext?: DegreeRequestContext,
    ) => {
      try {
        window.postMessage(
          {
            source: WINDOW_MESSAGE_SOURCE,
            type: "DEGREE_CALENDAR_CAPTURED",
            payload,
            degreeContext,
            capturedAtMs: Date.now(),
            pageUrl: window.location.href,
          },
          window.location.origin,
        );
      } catch {
        // Never disrupt Coursera's page runtime
      }
    };

    const postAuthError = (status: number) => {
      try {
        window.postMessage(
          {
            source: WINDOW_MESSAGE_SOURCE,
            type: "COURSERA_AUTH_ERROR",
            status,
            capturedAtMs: Date.now(),
          },
          window.location.origin,
        );
      } catch {
        // Ignore
      }
    };

    // 1. Passive fetch() observer
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (...args: Parameters<typeof fetch>): Promise<Response> => {
      const input = args[0];
      const init = args[1];

      let requestUrl = "";
      let degreeContext: DegreeRequestContext | undefined;

      try {
        requestUrl =
          typeof input === "string"
            ? input
            : input instanceof Request
              ? input.url
              : input instanceof URL
                ? input.href
                : "";

        if (requestUrl && matchesTargetUrl(requestUrl)) {
          if (init?.body) {
            degreeContext = parseDegreeContextFromBody(init.body);
          } else if (input instanceof Request) {
            input
              .clone()
              .text()
              .then((txt) => {
                const ctx = parseDegreeContextFromBody(txt);
                if (ctx) degreeContext = ctx;
              })
              .catch(() => undefined);
          }
        }
      } catch {
        // Never interfere with request setup
      }

      const response = await originalFetch(...args);

      try {
        if (requestUrl && matchesTargetUrl(requestUrl)) {
          if (response.status === 401 || response.status === 403) {
            postAuthError(response.status);
          } else if (response.ok) {
            response
              .clone()
              .json()
              .then((json) => postCapturedPayload(json, degreeContext))
              .catch(() => undefined);
          }
        }
      } catch {
        // Never break Coursera's fetch call
      }

      return response;
    };

    // 2. Passive XMLHttpRequest observer
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (
      this: XMLHttpRequest & {
        __bitsTargetUrl?: string;
        __bitsDegreeContext?: DegreeRequestContext;
      },
      method: string,
      url: string | URL,
      async?: boolean,
      username?: string | null,
      password?: string | null,
    ) {
      try {
        const urlStr = typeof url === "string" ? url : url.href;
        if (matchesTargetUrl(urlStr)) {
          this.__bitsTargetUrl = urlStr;
        }
      } catch {
        // Ignore
      }
      return originalOpen.call(
        this,
        method,
        url,
        async ?? true,
        username ?? null,
        password ?? null,
      );
    };

    XMLHttpRequest.prototype.send = function (
      this: XMLHttpRequest & {
        __bitsTargetUrl?: string;
        __bitsDegreeContext?: DegreeRequestContext;
      },
      body?: Document | XMLHttpRequestBodyInit | null,
    ) {
      if (this.__bitsTargetUrl) {
        this.__bitsDegreeContext = parseDegreeContextFromBody(body);

        this.addEventListener("load", () => {
          try {
            if (this.status === 401 || this.status === 403) {
              postAuthError(this.status);
            } else if (this.status >= 200 && this.status < 300) {
              const raw =
                typeof this.response === "string"
                  ? JSON.parse(this.response)
                  : this.responseType === "json"
                    ? this.response
                    : this.responseText
                      ? JSON.parse(this.responseText)
                      : null;
              if (raw) {
                postCapturedPayload(raw, this.__bitsDegreeContext);
              }
            }
          } catch {
            // Ignore malformed JSON
          }
        });
      }
      return originalSend.call(this, body);
    };
  },
});
