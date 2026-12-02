import type { Command } from "commander";
import { authAliasOption } from "../category/auth/cli/auth-cli-options";
import {
	addHiddenThemeApiHeaderOption,
	addHiddenThemeApiUrlOption,
	addThemeApiTokenOption,
} from "../category/theme/api/theme-api-cli-options";
import { resolveThemeApiBaseUrl } from "../category/theme/api/theme-api-constants";
import { resolveApiCredentials } from "../category/theme/api/theme-api-credentials";
import { resolveExtraHeadersFromCli } from "../category/theme/api/theme-api-extra-headers";
import type { ThemeWorkspaceConfigManager } from "../category/theme/theme-workspace-config-manager";
import { CliError } from "../cli-action";
import type { CliLogger } from "../cli-logger";
import { writeJsonOutput } from "../json-output";
import type { PublicApiClientOptions } from "./public-api-client";

/** Parses a `--page` value; throws `CliError` unless it is a positive integer. */
export function parsePageNumber(value: string | undefined): number | undefined {
	if (value === undefined) {
		return undefined;
	}
	if (!/^[1-9]\d*$/.test(value.trim())) {
		throw new CliError("--page must be a positive integer.");
	}
	return Number.parseInt(value, 10);
}

/** Pretty-prints a value as the `--json` payload on stdout. */
export function writeJson(value: unknown): void {
	writeJsonOutput(`${JSON.stringify(value ?? {}, null, 2)}\n`);
}

/** The flags every content command shares for authenticating and configuring its client. */
export type ContentCommonOptions = {
	token?: string;
	alias?: string;
	apiUrl?: string;
	header?: string[];
	json: boolean;
	v: boolean;
};

/**
 * Registers the flags behind {@link ContentCommonOptions}: `--token`, `--alias`,
 * the hidden `--api-url`/`--header`, `--json` and `-v`.
 */
export function addContentCommonOptions(command: Command): Command {
	addThemeApiTokenOption(command);
	command.addOption(authAliasOption());
	addHiddenThemeApiUrlOption(command);
	addHiddenThemeApiHeaderOption(command);
	return command
		.option("--json", "Use machine-readable JSON output", false)
		.option("-v", "Enable verbose logging", false);
}

/**
 * Resolves the client options for a content command through the same
 * credential chain as the theme commands (`--token`, `--alias`, `.nuvem`, the
 * stored default), and hands the resolved credential to the client so a
 * 401/403 names it. Throws `CliError` when no credential resolves.
 */
export function resolveContentClientOptions(
	options: ContentCommonOptions,
	workspace: ThemeWorkspaceConfigManager,
	logger: CliLogger,
): PublicApiClientOptions {
	const loaded = resolveApiCredentials({
		token: options.token,
		alias: options.alias,
		workspace,
	});
	if (!loaded.success) {
		throw new CliError(loaded.error);
	}
	const { config } = loaded;
	return {
		apiBaseUrl: resolveThemeApiBaseUrl({
			configUrl: config.apiBaseUrl,
			cliUrl: options.apiUrl,
		}),
		publicApiToken: config.publicApiToken,
		storeId: config.storeId,
		credential: loaded,
		verbose: options.v,
		extraHeaders: resolveExtraHeadersFromCli(options.header, logger),
	};
}
