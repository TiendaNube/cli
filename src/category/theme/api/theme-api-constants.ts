import { normalizeApiBaseUrl } from "../../../api/public-api-client";

/** Default Public API host (BR); override with hidden `--api-url` or the credential's `apiBaseUrl` (a legacy `.nuvem` host applies only to its own inline token). */
export const DEFAULT_PUBLIC_API_BASE_URL = "https://api.nuvemshop.com.br";

/** Default URL opened by `auth login` (CLI auth in browser). Override with hidden `--authorize-url` for internal tests. */
export const DEFAULT_THEME_AUTHORIZE_URL =
	"https://brand-editor.tiendanube.com/api/auth/cli/start";

/** Parallel theme file operations (aligned with ~2 req/s API guidance). */
export const THEME_API_MAX_PARALLEL = 2;

/** Quiet period before `theme watch` sends its pending changes as one batch. */
export const THEME_API_WATCH_DEBOUNCE_MS = 300;

/** Max body size per batch PATCH request (bytes). Keeps requests under typical nginx/proxy limits. */
export const THEME_API_BATCH_MAX_BODY_BYTES = 900 * 1024;

/** Page size for the offset/limit loop in `theme pull` (API mode). */
export const THEME_API_PULL_PAGE_SIZE = 50;

/** Path prefixes (folders or exact files) included in pull/push sync. */
export const SYNC_PREFIXES = [
	"blocks",
	"config",
	"custom",
	"layouts",
	"sections",
	"snippets",
	"static",
	"templates",
	"translations",
	"manifest.json",
];

export const PUSH_UNSUPPORTED_PREFIXES = ["custom"];

export function resolveThemeApiBaseUrl(options: {
	configUrl?: string;
	cliUrl?: string;
}): string {
	const fromCli = options.cliUrl?.trim();
	const fromConfig = options.configUrl?.trim();
	const raw =
		(fromCli && fromCli.length > 0 ? fromCli : null) ??
		(fromConfig && fromConfig.length > 0 ? fromConfig : null) ??
		DEFAULT_PUBLIC_API_BASE_URL;
	return normalizeApiBaseUrl(raw);
}
