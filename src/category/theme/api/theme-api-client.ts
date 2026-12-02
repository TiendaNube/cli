import {
	PublicApiClient,
	type PublicApiClientOptions,
	mapPool,
} from "../../../api/public-api-client";
import type { PublicApiErrorInit } from "../../../api/public-api-error";
import {
	THEME_API_BATCH_MAX_BODY_BYTES,
	THEME_API_MAX_PARALLEL,
} from "./theme-api-constants";
import { ThemeApiError } from "./theme-api-error";

export type ThemeApiClientOptions = PublicApiClientOptions;

export type ThemeFileUpsert = {
	path: string;
	content: unknown;
	format: string;
};

/** One file the API refused; `message` already names the line for Twig errors. */
export type ThemeFileValidationError = {
	path: string;
	code: string;
	message: string;
};

/** Size-based chunks that keep each request under proxy body-size limits. */
function chunkUpsertBySize(upsert: ThemeFileUpsert[]): ThemeFileUpsert[][] {
	const chunks: ThemeFileUpsert[][] = [];
	let current: ThemeFileUpsert[] = [];
	let currentBytes = 0;
	for (const item of upsert) {
		const itemBytes = Buffer.byteLength(JSON.stringify(item), "utf8");
		if (
			current.length > 0 &&
			currentBytes + itemBytes > THEME_API_BATCH_MAX_BODY_BYTES
		) {
			chunks.push(current);
			current = [];
			currentBytes = 0;
		}
		current.push(item);
		currentBytes += itemBytes;
	}
	chunks.push(current);
	return chunks;
}

function parseValidationErrors(body: unknown): ThemeFileValidationError[] {
	const errors =
		body !== null && typeof body === "object"
			? (body as { errors?: unknown }).errors
			: undefined;
	if (!Array.isArray(errors)) {
		return [];
	}
	return errors.map((e) => {
		const record = (e ?? {}) as Record<string, unknown>;
		return {
			path: typeof record.path === "string" ? record.path : "",
			code: typeof record.code === "string" ? record.code : "",
			message: typeof record.message === "string" ? record.message : "",
		};
	});
}

function encodeFilePathForUrl(filePath: string): string {
	const posix = filePath.replace(/\\/g, "/").replace(/^\/+/, "");
	return posix
		.split("/")
		.filter((s) => s.length > 0)
		.map((s) => encodeURIComponent(s))
		.join("/");
}

export class ThemeApiClient extends PublicApiClient {
	private installationsBase(): string {
		return `${this.apiBaseUrl}/v1/${this.storeId}/theme-installations`;
	}

	private installationUrl(installationId: string): string {
		return `${this.installationsBase()}/${installationId}`;
	}

	protected override buildError(init: PublicApiErrorInit): ThemeApiError {
		return new ThemeApiError(init);
	}

	async listInstallations(): Promise<unknown> {
		const url = this.installationsBase();
		this.log(`GET ${url}`);
		return this.requestJson("List installations", url, { method: "GET" });
	}

	async createInstallation(payload: {
		theme_code: string;
		title: string;
		theme_variant?: string;
	}): Promise<unknown> {
		const url = this.installationsBase();
		this.log(`POST ${url}`);
		return this.requestJson("Create installation", url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(payload),
		});
	}

	async getInstallation(installationId: string): Promise<unknown> {
		const url = this.installationUrl(installationId);
		this.log(`GET ${url}`);
		return this.requestJson("Get installation", url, { method: "GET" });
	}

	/** DELETE …/theme-installations/{id} — removes the installation (irreversible). */
	async deleteInstallation(installationId: string): Promise<unknown> {
		const url = this.installationUrl(installationId);
		this.log(`DELETE ${url}`);
		return this.requestJson("Delete installation", url, { method: "DELETE" });
	}

	/** POST …/publish — marks the installation as productive (live for the storefront). */
	async publishInstallation(installationId: string): Promise<unknown> {
		const url = `${this.installationUrl(installationId)}/publish`;
		this.log(`POST ${url}`);
		return this.requestJson("Publish installation", url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "{}",
		});
	}

	/** POST …/fork — sets the installation as forked (full theme paths allowed on push). */
	async forkInstallation(installationId: string): Promise<unknown> {
		const url = `${this.installationUrl(installationId)}/fork`;
		this.log(`POST ${url}`);
		return this.requestJson("Fork installation", url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "{}",
		});
	}

	/** POST …/clone — creates a new installation identical to the source (typically HTTP 201). */
	async cloneInstallation(
		installationId: string,
		title: string,
	): Promise<unknown> {
		const url = `${this.installationUrl(installationId)}/clone`;
		this.log(`POST ${url}`);
		return this.requestJson("Clone installation", url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ title }),
		});
	}

	/** POST …/unfork — reverse of fork: creates a new unforked draft keeping user files, source untouched (typically HTTP 201). */
	async unforkInstallation(
		installationId: string,
		title: string,
	): Promise<unknown> {
		const url = `${this.installationUrl(installationId)}/unfork`;
		this.log(`POST ${url}`);
		return this.requestJson("Unfork installation", url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ title }),
		});
	}

	/**
	 * POST …/update — brings the theme forward to `themeVersion` (a major pin like
	 * "2" or an exact "2.3.1") as a NEW draft; the source is left untouched
	 * (typically HTTP 201). For a forked theme the platform overwrites exactly the
	 * files its authors changed between the theme's current version and the target,
	 * so an edit to one of those files is replaced — `testUpdateInstallation` counts
	 * them first.
	 *
	 * Never retried. Every call creates a new theme, so a retry after a lost
	 * response can leave the store with two of them — and the second one costs the
	 * merchant an installation slot against their plan cap. A failure here is
	 * reported instead: re-running the command is the user's call, and they can see
	 * whether the first attempt landed. `theme list` says which.
	 */
	async updateInstallation(
		installationId: string,
		themeVersion: string,
		title?: string,
	): Promise<unknown> {
		const url = `${this.installationUrl(installationId)}/update`;
		this.log(`POST ${url}`);
		return this.requestJson(
			"Update installation",
			url,
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					theme_version: themeVersion,
					...(title !== undefined ? { title } : {}),
				}),
			},
			{ retry: false },
		);
	}

	/**
	 * GET …/update/targets — the versions this theme can be updated to, newest
	 * first. The shape depends on the theme: a forked theme gets exact versions
	 * ("2.1.1"), a non-forked one gets bare majors ("2"), each already in the form
	 * `updateInstallation` accepts for it. An empty list means it is already on the
	 * newest release. Writes nothing.
	 */
	async getUpdateTargets(installationId: string): Promise<unknown> {
		const url = `${this.installationUrl(installationId)}/update/targets`;
		this.log(`GET ${url}`);
		return this.requestJson("Get update targets", url, { method: "GET" });
	}

	/**
	 * POST …/update/test — read-only dry run of `updateInstallation`: reports how
	 * many files would lose local edits. Writes nothing.
	 */
	async testUpdateInstallation(
		installationId: string,
		themeVersion: string,
	): Promise<unknown> {
		const url = `${this.installationUrl(installationId)}/update/test`;
		this.log(`POST ${url}`);
		return this.requestJson("Test update installation", url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ theme_version: themeVersion }),
		});
	}

	async getFileHashes(installationId: string): Promise<unknown> {
		const url = `${this.installationUrl(installationId)}/file-hashes`;
		this.log(`GET ${url}`);
		return this.requestJson("GET file hashes", url, { method: "GET" });
	}

	async getFiles(
		installationId: string,
		options?: {
			fileTypes?: string[];
			offset?: number;
			limit?: number;
			parseJson?: boolean;
		},
	): Promise<unknown> {
		const parts: string[] = [];
		for (const t of options?.fileTypes ?? []) {
			parts.push(`file-type[]=${encodeURIComponent(t)}`);
		}
		if (options?.offset !== undefined) {
			parts.push(`offset=${options.offset}`);
		}
		if (options?.limit !== undefined) {
			parts.push(`limit=${options.limit}`);
		}
		// parse-json=false asks the API for raw file text (.json returned as text
		// with format="text") instead of parsed JSON. Default (omitted) is true.
		if (options?.parseJson === false) {
			parts.push("parse-json=false");
		}
		const qs = parts.join("&");
		const url = `${this.installationUrl(installationId)}/files${qs ? `?${qs}` : ""}`;
		this.log(`GET ${url}`);
		return this.requestJson("GET theme files", url, { method: "GET" });
	}

	/**
	 * Single-file read. Not every API version exposes it — callers should be
	 * ready to fall back to the paginated `getFiles`.
	 */
	async getFile(
		installationId: string,
		filePath: string,
		options?: { parseJson?: boolean },
	): Promise<unknown> {
		const encoded = encodeFilePathForUrl(filePath);
		// parse-json=false asks for the raw file text (see getFiles). Default is true.
		const qs = options?.parseJson === false ? "?parse-json=false" : "";
		const url = `${this.installationUrl(installationId)}/files/${encoded}${qs}`;
		this.log(`GET ${url}`);
		return this.requestJson(`GET theme file ${filePath}`, url, {
			method: "GET",
		});
	}

	async upsertFile(
		installationId: string,
		filePath: string,
		content: unknown,
		format: string,
		revisionToken?: string,
	): Promise<unknown> {
		const encoded = encodeFilePathForUrl(filePath);
		const url = `${this.installationUrl(installationId)}/files/${encoded}`;
		const bodyPayload: Record<string, unknown> = { content, format };
		if (revisionToken) {
			bodyPayload.revision_token = revisionToken;
		}
		this.log(`PUT ${url}`);
		return this.requestJson(`PUT theme file ${filePath}`, url, {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(bodyPayload),
		});
	}

	async deleteFile(installationId: string, filePath: string): Promise<unknown> {
		const encoded = encodeFilePathForUrl(filePath);
		const url = `${this.installationUrl(installationId)}/files/${encoded}`;
		this.log(`DELETE ${url}`);
		return this.requestJson(`DELETE theme file ${filePath}`, url, {
			method: "DELETE",
		});
	}

	async batchUpdateFiles(
		installationId: string,
		upsert: ThemeFileUpsert[],
		toDelete: string[],
	): Promise<void> {
		const url = `${this.installationUrl(installationId)}/files`;
		const chunks = chunkUpsertBySize(upsert);

		for (let i = 0; i < chunks.length; i++) {
			// Deletions are sent only in the first chunk (path strings add negligible size).
			const chunkDelete = i === 0 ? toDelete : [];
			const chunkLabel =
				chunks.length > 1 ? ` (chunk ${i + 1}/${chunks.length})` : "";
			this.log(`PATCH ${url}${chunkLabel}`);
			await this.requestJson(`Batch update files${chunkLabel}`, url, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ upsert: chunks[i], delete: chunkDelete }),
			});
		}
	}

	/**
	 * Runs the server's save-time content checks (Twig syntax, section schemas,
	 * size limits) without writing anything, and returns every failing file.
	 * Chunked like `batchUpdateFiles`; each chunk is independent, so the lists
	 * are simply concatenated.
	 *
	 * Returns `null` when the API does not expose the endpoint (HTTP 404) — the
	 * server still checks on save, so callers can go ahead without it.
	 */
	async validateFiles(
		installationId: string,
		upsert: ThemeFileUpsert[],
	): Promise<ThemeFileValidationError[] | null> {
		const url = `${this.installationUrl(installationId)}/files/validate`;
		const chunks = chunkUpsertBySize(upsert);

		const errors: ThemeFileValidationError[] = [];
		for (let i = 0; i < chunks.length; i++) {
			const chunkLabel =
				chunks.length > 1 ? ` (chunk ${i + 1}/${chunks.length})` : "";
			this.log(`POST ${url}${chunkLabel}`);
			let body: unknown;
			try {
				body = await this.requestJson(`Validate files${chunkLabel}`, url, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ upsert: chunks[i] }),
				});
			} catch (err) {
				if (err instanceof ThemeApiError && err.status === 404) {
					return null;
				}
				throw err;
			}
			errors.push(...parseValidationErrors(body));
		}
		return errors;
	}

	getMaxParallel(): number {
		return THEME_API_MAX_PARALLEL;
	}

	async runWithConcurrency<T, R>(
		items: T[],
		fn: (item: T, index: number) => Promise<R>,
	): Promise<R[]> {
		return mapPool(items, THEME_API_MAX_PARALLEL, fn);
	}
}
