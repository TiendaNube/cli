import { describe, expect, it } from "vitest";
import {
	API_ERROR_DETAIL_MAX_CHARS,
	PublicApiError,
	extractApiCodeAndMessage,
} from "./public-api-error";

describe("extractApiCodeAndMessage", () => {
	it("extracts both code and message from the new API shape", () => {
		const result = extractApiCodeAndMessage(
			{ message: "No file at path.", code: "NOT_FOUND", status: 404 },
			'{"message":"No file at path.","code":"NOT_FOUND","status":404}',
			"application/json",
		);
		expect(result).toEqual({
			code: "NOT_FOUND",
			message: "No file at path.",
		});
	});

	it("returns code without message when only code is present", () => {
		const result = extractApiCodeAndMessage(
			{ code: "INTERNAL_ERROR" },
			'{"code":"INTERNAL_ERROR"}',
			"application/json",
		);
		expect(result.code).toBe("INTERNAL_ERROR");
		expect(result.message).toBe("(no message)");
	});

	it("falls back to `error` field when `message` is missing", () => {
		const result = extractApiCodeAndMessage(
			{ error: "Legacy error text" },
			'{"error":"Legacy error text"}',
			"application/json",
		);
		expect(result).toEqual({ code: null, message: "Legacy error text" });
	});

	it("prefers `message` over `error` when both are present", () => {
		const result = extractApiCodeAndMessage(
			{ message: "primary", error: "secondary" },
			"",
			"application/json",
		);
		expect(result.message).toBe("primary");
	});

	it("returns null code when the body has no `code` field", () => {
		const result = extractApiCodeAndMessage(
			{ message: "Plain failure" },
			"",
			"application/json",
		);
		expect(result.code).toBeNull();
	});

	it("flags HTML responses as proxy/CDN errors", () => {
		const html = "<!doctype html><html><body>502 Bad Gateway</body></html>";
		const result = extractApiCodeAndMessage(html, html, "text/html");
		expect(result.code).toBeNull();
		expect(result.message).toMatch(/HTML or non-API content/);
	});

	it("detects HTML by leading tag even without text/html content type", () => {
		const html = "<html><body>oops</body></html>";
		const result = extractApiCodeAndMessage(html, html, null);
		expect(result.message).toMatch(/HTML or non-API content/);
	});

	it("returns 'Empty response body.' for an empty payload", () => {
		const result = extractApiCodeAndMessage(null, "", null);
		expect(result).toEqual({ code: null, message: "Empty response body." });
	});

	it("falls back to sanitized plain text when body is not a JSON object", () => {
		const text = "raw\u0007error\u0000body";
		const result = extractApiCodeAndMessage(text, text, "text/plain");
		expect(result.code).toBeNull();
		expect(result.message).toBe("raw error body");
	});

	it("collapses whitespace and strips control characters from messages", () => {
		const dirty = "line1\nline2\tline3\u0001end";
		const result = extractApiCodeAndMessage(
			{ message: dirty },
			"",
			"application/json",
		);
		expect(result.message).toBe("line1 line2 line3 end");
	});

	it("truncates messages longer than the max length", () => {
		const big = "x".repeat(API_ERROR_DETAIL_MAX_CHARS + 50);
		const result = extractApiCodeAndMessage(
			{ message: big },
			"",
			"application/json",
		);
		expect(result.message.endsWith("… [truncated]")).toBe(true);
		expect(result.message.length).toBeLessThanOrEqual(
			API_ERROR_DETAIL_MAX_CHARS + " … [truncated]".length,
		);
	});

	it("ignores arrays at the top level (treats them as opaque bodies)", () => {
		const result = extractApiCodeAndMessage(
			[{ message: "ignored" }],
			'[{"message":"ignored"}]',
			"application/json",
		);
		expect(result.code).toBeNull();
		expect(result.message).toContain("ignored");
	});

	it("appends the `description` detail, read from a JSON-array string", () => {
		const result = extractApiCodeAndMessage(
			{
				code: 400,
				message: "Bad Request",
				description: '["Title is empty","The content field is required."]',
			},
			"",
			"application/json",
		);
		expect(result.message).toBe(
			"Bad Request: Title is empty; The content field is required.",
		);
	});

	it("appends a plain-string `description`", () => {
		const result = extractApiCodeAndMessage(
			{ message: "Bad Request", description: "Invalid language." },
			"",
			"application/json",
		);
		expect(result.message).toBe("Bad Request: Invalid language.");
	});

	it("uses `description` alone when there is no message", () => {
		const result = extractApiCodeAndMessage(
			{ description: ["a", "b"] },
			"",
			"application/json",
		);
		expect(result.message).toBe("a; b");
	});
});

describe("PublicApiError", () => {
	it("formats .message as '{operation} failed (HTTP {status}): {apiMessage}'", () => {
		const err = new PublicApiError({
			operation: "Get page",
			status: 404,
			code: null,
			apiMessage: "Not Found",
			body: null,
		});
		expect(err.message).toBe("Get page failed (HTTP 404): Not Found");
		expect(err.name).toBe("PublicApiError");
		expect(err.status).toBe(404);
	});
});
