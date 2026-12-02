import { describe, expect, it } from "vitest";
import { PublicApiError } from "../../../api/public-api-error";
import { ThemeApiError } from "./theme-api-error";

describe("ThemeApiError", () => {
	it("formats .message as '{operation} failed (HTTP {status}): {detail}'", () => {
		const err = new ThemeApiError({
			operation: "Create installation",
			status: 400,
			code: "BAD_REQUEST",
			apiMessage: "Missing theme_code.",
			body: { message: "Missing theme_code.", code: "BAD_REQUEST" },
		});
		expect(err.message).toBe(
			"Create installation failed (HTTP 400): Missing theme_code.",
		);
	});

	it("uses the CLI hint when the code is in the hints map", () => {
		const err = new ThemeApiError({
			operation: "Fork installation",
			status: 409,
			code: "INSTALLATION_ALREADY_FORKED",
			apiMessage: "The installation is already in a forked state.",
			body: null,
		});
		expect(err.message).toMatch(/already forked/i);
		expect(err.message).toMatch(/This installation is already forked./i);
	});

	it("uses the API message when the code is unknown", () => {
		const err = new ThemeApiError({
			operation: "Get installation",
			status: 500,
			code: "SOME_UNKNOWN_CODE",
			apiMessage: "Backend exploded.",
			body: null,
		});
		expect(err.message).toBe(
			"Get installation failed (HTTP 500): Backend exploded.",
		);
	});

	it("uses the API message when code is null", () => {
		const err = new ThemeApiError({
			operation: "List installations",
			status: 502,
			code: null,
			apiMessage: "Upstream gateway down.",
			body: null,
		});
		expect(err.message).toBe(
			"List installations failed (HTTP 502): Upstream gateway down.",
		);
	});

	it("preserves all structured fields for downstream branching", () => {
		const body = { message: "x", code: "REVISION_TOKEN_MISMATCH" };
		const err = new ThemeApiError({
			operation: "PUT theme file foo.tpl",
			status: 409,
			code: "REVISION_TOKEN_MISMATCH",
			apiMessage: "x",
			body,
		});
		expect(err.operation).toBe("PUT theme file foo.tpl");
		expect(err.status).toBe(409);
		expect(err.code).toBe("REVISION_TOKEN_MISMATCH");
		expect(err.apiMessage).toBe("x");
		expect(err.body).toBe(body);
		expect(err.name).toBe("ThemeApiError");
		expect(err).toBeInstanceOf(PublicApiError);
	});

	it("renders the hint for THEME_NOT_SECTIONABLE regardless of HTTP verb", () => {
		const err = new ThemeApiError({
			operation: "GET theme files",
			status: 422,
			code: "THEME_NOT_SECTIONABLE",
			apiMessage: "Only sectionable themes can be forked.",
			body: null,
		});
		expect(err.message).toMatch(/sectionable/i);
	});

	it("renders the hint for FILE_PATH_NOT_ALLOWED_WITHOUT_FORK", () => {
		const err = new ThemeApiError({
			operation: "PUT theme file layout/theme.tpl",
			status: 409,
			code: "FILE_PATH_NOT_ALLOWED_WITHOUT_FORK",
			apiMessage: "Writing requires forking first.",
			body: null,
		});
		expect(err.message).toMatch(/fork/i);
		expect(err.message).toMatch(/theme fork/i);
	});
});

describe("ThemeApiError file path", () => {
	it("names the rejected file of a batch from details.path", () => {
		const err = new ThemeApiError({
			operation: "Batch update files",
			status: 400,
			code: "TWIG_SYNTAX_ERROR",
			apiMessage: "Twig syntax error: Unexpected end of template. (line 3).",
			body: { details: { path: "static/checkout.scss.tpl", line: 3 } },
		});
		expect(err.message).toBe(
			"Batch update files failed (HTTP 400): Twig syntax error: Unexpected end of template. (line 3). (static/checkout.scss.tpl)",
		);
	});

	it("does not repeat a path the operation already names", () => {
		const err = new ThemeApiError({
			operation: "PUT theme file snippets/a.tpl",
			status: 400,
			code: "TWIG_SYNTAX_ERROR",
			apiMessage: "Twig syntax error: x (line 1).",
			body: { details: { path: "snippets/a.tpl", line: 1 } },
		});
		expect(err.message).toBe(
			"PUT theme file snippets/a.tpl failed (HTTP 400): Twig syntax error: x (line 1).",
		);
	});
});

describe("ThemeApiError next step", () => {
	it("appends the repair line after the hint", () => {
		const err = new ThemeApiError({
			operation: "List installations",
			status: 401,
			code: null,
			apiMessage: "Unauthorized",
			body: null,
			nextStep: "Run 'nuvemshop auth login'.",
		});
		expect(err.message).toBe(
			"List installations failed (HTTP 401): Unauthorized\n  → Run 'nuvemshop auth login'.",
		);
	});
});
