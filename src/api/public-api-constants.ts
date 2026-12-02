/** Dated Public API resource version used by store-level resources (store, pages, blog). */
export const PUBLIC_API_VERSION = "2025-03";

export const PUBLIC_API_MAX_ATTEMPTS_FOR_REQUESTS = 6;

/** Per-request `fetch` timeout (ms). The client aborts the request so a call cannot hang indefinitely. */
export const PUBLIC_API_REQUEST_TIMEOUT_MS = 120_000;

/** HTTP 429 — rate limit; the client reads `x-rate-limit-reset` as ms until the bucket drains when present. */
export const PUBLIC_API_HTTP_STATUS_TOO_MANY_REQUESTS = 429;

/** HTTP 503 — transient unavailability; the client retries with exponential backoff. */
export const PUBLIC_API_HTTP_STATUS_SERVICE_UNAVAILABLE = 503;
