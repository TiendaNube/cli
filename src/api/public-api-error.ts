import { withNextSteps } from "../category/auth/cli/auth-messages";

/** Max length for error detail snippets shown in the CLI (avoids huge bodies in messages). */
export const API_ERROR_DETAIL_MAX_CHARS = 400;

function isApiResponseLikelyHtml(
	contentType: string | null,
	text: string,
): boolean {
	const ct = contentType?.toLowerCase() ?? "";
	if (ct.includes("text/html")) {
		return true;
	}
	const start = text.trimStart().slice(0, 32).toLowerCase();
	return (
		start.startsWith("<!doctype html") ||
		start.startsWith("<html") ||
		start.startsWith("<head") ||
		start.startsWith("<body")
	);
}

function sanitizeApiErrorPlainText(text: string): string {
	let noControls = "";
	for (let i = 0; i < text.length; i += 1) {
		const code = text.charCodeAt(i);
		const ch = text.charAt(i);
		noControls += code < 32 || code === 127 ? " " : ch;
	}
	return noControls.replace(/\s+/g, " ").trim();
}

function truncateApiErrorDetail(text: string): string {
	if (text.length <= API_ERROR_DETAIL_MAX_CHARS) {
		return text;
	}
	return `${text.slice(0, API_ERROR_DETAIL_MAX_CHARS)} … [truncated]`;
}

/**
 * Normalizes a Public API `description` (a string, a JSON-encoded array of
 * strings, or an array) into a single "; "-joined detail line.
 */
function extractDescriptionDetail(value: unknown): string {
	if (Array.isArray(value)) {
		return value.filter((v): v is string => typeof v === "string").join("; ");
	}
	if (typeof value === "string") {
		const trimmed = value.trim();
		if (trimmed.startsWith("[")) {
			try {
				const parsed = JSON.parse(trimmed) as unknown;
				if (Array.isArray(parsed)) {
					return parsed
						.filter((v): v is string => typeof v === "string")
						.join("; ");
				}
			} catch {
				// fall through to the raw string
			}
		}
		return trimmed;
	}
	return "";
}

/** Pulls the `code` and the human-readable `message` out of a failed response body. */
export function extractApiCodeAndMessage(
	body: unknown,
	text: string,
	contentType: string | null,
): { code: string | null; message: string } {
	if (isApiResponseLikelyHtml(contentType, text)) {
		return {
			code: null,
			message:
				"Response was HTML or non-API content (often a proxy or CDN error). Check API URL and network.",
		};
	}

	if (body !== null && typeof body === "object" && !Array.isArray(body)) {
		const record = body as Record<string, unknown>;
		const fromMessage =
			typeof record.message === "string" ? record.message : "";
		const fromError = typeof record.error === "string" ? record.error : "";
		const code = typeof record.code === "string" ? record.code : null;
		// The store resources (pages, blog) put the actionable validation detail in
		// `description` while `message` is just "Bad Request".
		const detail = extractDescriptionDetail(record.description);
		const apiLine = fromMessage || fromError;
		const combined = [apiLine, detail].filter((s) => s.length > 0).join(": ");
		if (combined.length > 0) {
			return {
				code,
				message: truncateApiErrorDetail(sanitizeApiErrorPlainText(combined)),
			};
		}
		if (code) {
			return { code, message: "(no message)" };
		}
	}

	const plain = sanitizeApiErrorPlainText(text);
	if (plain.length === 0) {
		return { code: null, message: "Empty response body." };
	}
	return { code: null, message: truncateApiErrorDetail(plain) };
}

export type PublicApiErrorInit = {
	operation: string;
	status: number;
	code: string | null;
	apiMessage: string;
	body: unknown;
	/** Appended as a `→` line, e.g. how to repair a refused credential. */
	nextStep?: string;
};

/**
 * Structured error thrown by `PublicApiClient` on HTTP failure. Preserves the
 * API's `code` (stable, branchable) and `apiMessage` (debug, unstable) alongside
 * the formatted `.message` used by command-level loggers.
 */
export class PublicApiError extends Error {
	readonly operation: string;
	readonly status: number;
	readonly code: string | null;
	readonly apiMessage: string;
	readonly body: unknown;

	/** @param detail What follows the status in `.message`; subclasses pass a friendlier line. */
	constructor(init: PublicApiErrorInit, detail = init.apiMessage) {
		const summary = `${init.operation} failed (HTTP ${init.status}): ${detail}`;
		super(
			init.nextStep === undefined
				? summary
				: withNextSteps(summary, init.nextStep),
		);
		this.name = "PublicApiError";
		this.operation = init.operation;
		this.status = init.status;
		this.code = init.code;
		this.apiMessage = init.apiMessage;
		this.body = init.body;
	}
}
