import {
	PublicApiError,
	type PublicApiErrorInit,
} from "../../../api/public-api-error";

/** Stable error codes returned by the Theme Installations API. */
export type ThemeApiErrorCode =
	| "NOT_FOUND"
	| "BAD_REQUEST"
	| "UPSTREAM_ERROR"
	| "INTERNAL_ERROR"
	| "INSTALLATION_LIMIT_EXCEEDED"
	| "REVISION_TOKEN_MISMATCH"
	| "THEME_NOT_SECTIONABLE"
	| "FILE_PATH_NOT_ALLOWED_WITHOUT_FORK"
	| "FILE_LIMIT_EXCEEDED"
	| "INSTALLATION_ALREADY_FORKED"
	| "INSTALLATION_NOT_FORKED"
	| "CANNOT_DELETE_PRODUCTIVE_INSTALLATION"
	| "NO_PRODUCTIVE_INSTALLATION"
	| "PRODUCTIVE_INSTALLATION_EXISTS"
	| "INVALID_THEME_CODE"
	| "TWIG_SYNTAX_ERROR"
	| "INVALID_SCHEMA";

/** Code-driven hints rendered in place of the API `message`. Add one line here per friendly override. */
const THEME_API_CODE_HINTS: Partial<Record<ThemeApiErrorCode, string>> = {
	THEME_NOT_SECTIONABLE:
		"Only sectionable themes support this operation. Check theme_type in theme list.",
	INSTALLATION_ALREADY_FORKED: "This installation is already forked.",
	INSTALLATION_NOT_FORKED:
		"This installation is not forked, so there is nothing to unfork.",
	FILE_PATH_NOT_ALLOWED_WITHOUT_FORK:
		"This file can only be modified in forked installations. Run 'theme fork' to perform this action.",
};

function detailsPath(body: unknown): string | null {
	if (body === null || typeof body !== "object") {
		return null;
	}
	const details = (body as { details?: unknown }).details;
	if (details === null || typeof details !== "object") {
		return null;
	}
	const p = (details as { path?: unknown }).path;
	return typeof p === "string" && p.length > 0 ? p : null;
}

export type ThemeApiErrorInit = PublicApiErrorInit;

/**
 * Error thrown by ThemeApiClient on HTTP failure: a `PublicApiError` whose
 * message prefers a CLI hint for known codes and names the file a batch
 * rejection points at.
 */
export class ThemeApiError extends PublicApiError {
	constructor(init: ThemeApiErrorInit) {
		const hint = init.code
			? THEME_API_CODE_HINTS[init.code as ThemeApiErrorCode]
			: undefined;
		// A batch rejection names the offending file only in `details.path`.
		const filePath = detailsPath(init.body);
		const fileSuffix =
			filePath !== null && !init.operation.includes(filePath)
				? ` (${filePath})`
				: "";
		super(init, `${hint ?? init.apiMessage}${fileSuffix}`);
		this.name = "ThemeApiError";
	}
}
