import packageJson from "../../package.json" with { type: "json" };
import {
	type RunCredential,
	refusedCredentialStep,
} from "../category/auth/domain/auth-credential-source";
import { CliLogger } from "../cli-logger";
import {
	PUBLIC_API_HTTP_STATUS_SERVICE_UNAVAILABLE,
	PUBLIC_API_HTTP_STATUS_TOO_MANY_REQUESTS,
	PUBLIC_API_MAX_ATTEMPTS_FOR_REQUESTS,
	PUBLIC_API_REQUEST_TIMEOUT_MS,
} from "./public-api-constants";
import {
	PublicApiError,
	type PublicApiErrorInit,
	extractApiCodeAndMessage,
} from "./public-api-error";

export type PublicApiClientOptions = {
	apiBaseUrl: string;
	publicApiToken: string;
	storeId: string;
	verbose?: boolean;
	extraHeaders?: Record<string, string>;
	/** Lets a 401/403 name the credential that was refused and how to repair it. */
	credential?: RunCredential;
};

export type RequestOptions = {
	/**
	 * Whether the request may be re-sent on a timeout or a retryable status
	 * (429/503). Defaults to true, which is right for reads and for writes the API
	 * treats as idempotent (a PUT to a path, a DELETE of a path).
	 *
	 * Pass false when repeating the call could produce a SECOND side effect. The
	 * dangerous case is the timeout retry: a request that reached the API and was
	 * processed, whose response was lost on the way back, is indistinguishable
	 * here from one that never arrived — so retrying an endpoint that creates a
	 * resource can create two. There is no idempotency key on these endpoints to
	 * make the retry safe, so the retry is what has to go.
	 */
	retry?: boolean;
};

export function normalizeApiBaseUrl(url: string): string {
	return url.trim().replace(/\/+$/, "");
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function isFetchAbortError(err: unknown): boolean {
	if (err instanceof DOMException && err.name === "AbortError") {
		return true;
	}
	return (
		typeof err === "object" &&
		err !== null &&
		"name" in err &&
		(err as { name: unknown }).name === "AbortError"
	);
}

function isRetryableHttpStatus(status: number): boolean {
	return (
		status === PUBLIC_API_HTTP_STATUS_TOO_MANY_REQUESTS ||
		status === PUBLIC_API_HTTP_STATUS_SERVICE_UNAVAILABLE
	);
}

function parseNonNegativeIntHeader(
	headers: Headers,
	name: string,
): number | null {
	const value = Number.parseInt(headers.get(name)?.trim() ?? "", 10);
	return Number.isFinite(value) && value >= 0 ? value : null;
}

function requestRetryDelayMs(
	status: number,
	attempt: number,
	headers: Headers,
): number {
	if (status === PUBLIC_API_HTTP_STATUS_TOO_MANY_REQUESTS) {
		// The reset is ms until the full bucket drains, so reset / limit is the wait for one free slot.
		// Back off from one slot up to the full drain, so parallel workers stop colliding on the same slot.
		const bucketDrainMs = parseNonNegativeIntHeader(
			headers,
			"x-rate-limit-reset",
		);
		if (bucketDrainMs !== null) {
			const bucketLimit = parseNonNegativeIntHeader(
				headers,
				"x-rate-limit-limit",
			);
			const oneSlotMs = bucketLimit
				? bucketDrainMs / bucketLimit
				: bucketDrainMs;
			const delayMs = Math.min(oneSlotMs * 2 ** attempt, bucketDrainMs);
			return Math.round(Math.min(Math.max(delayMs, 200), 30_000));
		}
	}
	return Math.min(1000 * 2 ** attempt, 30_000);
}

function retryLogReason(status: number): string {
	if (status === PUBLIC_API_HTTP_STATUS_TOO_MANY_REQUESTS) {
		return "Rate limited";
	}
	if (status === PUBLIC_API_HTTP_STATUS_SERVICE_UNAVAILABLE) {
		return "Service unavailable";
	}
	return `HTTP ${status}`;
}

/** Runs `fn` over `items` with a bounded worker pool, preserving input order in the result. */
export async function mapPool<T, R>(
	items: T[],
	concurrency: number,
	fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
	if (items.length === 0) {
		return [];
	}
	const results = new Array<R>(items.length);
	let nextIndex = 0;
	const workerCount = Math.min(concurrency, items.length);

	async function worker(): Promise<void> {
		for (;;) {
			const i = nextIndex;
			nextIndex += 1;
			if (i >= items.length) {
				break;
			}
			const item = items[i];
			if (!item) {
				continue;
			}
			results[i] = await fn(item, i);
		}
	}

	await Promise.all(Array.from({ length: workerCount }, () => worker()));
	return results;
}

/**
 * Resource-agnostic Public API HTTP client: builds the `Authentication: bearer`
 * header, retries 429/503 and timeouts with backoff (honoring the rate-limit
 * headers), applies a per-request timeout, and merges `--header` extras.
 * Concrete clients extend it with their resource URLs and methods; they may
 * override `buildError` to throw a domain-specific `PublicApiError`.
 */
export abstract class PublicApiClient {
	private readonly logger = new CliLogger();
	protected readonly apiBaseUrl: string;
	protected readonly storeId: string;
	private readonly publicApiToken: string;
	private readonly verbose: boolean;
	private readonly userAgent: string;
	private readonly extraHeaders: Record<string, string>;
	private readonly credential: RunCredential | undefined;

	public constructor(options: PublicApiClientOptions) {
		this.apiBaseUrl = normalizeApiBaseUrl(options.apiBaseUrl);
		this.publicApiToken = options.publicApiToken;
		this.storeId = options.storeId;
		this.verbose = options.verbose ?? false;
		this.extraHeaders = options.extraHeaders ?? {};
		this.credential = options.credential;
		const name = packageJson.name.replace(/^@[^/]+\//, "");
		this.userAgent = `${name}/${packageJson.version} (https://github.com/TiendaNube/cli)`;
	}

	private baseHeaders(): Record<string, string> {
		return {
			Authentication: `bearer ${this.publicApiToken}`,
			"User-Agent": this.userAgent,
		};
	}

	/** Order: base → extra (--header) → per-call init.headers; later .set() wins case-insensitively. */
	private buildRequestHeaders(initHeaders: HeadersInit | undefined): Headers {
		const merged = new Headers();
		for (const [k, v] of Object.entries(this.baseHeaders())) {
			merged.set(k, v);
		}
		for (const [k, v] of Object.entries(this.extraHeaders)) {
			merged.set(k, v);
		}
		if (initHeaders) {
			const callHeaders = new Headers(initHeaders);
			callHeaders.forEach((v, k) => {
				merged.set(k, v);
			});
		}
		return merged;
	}

	protected log(msg: string): void {
		if (this.verbose) {
			this.logger.Log(msg);
		}
	}

	/**
	 * @param retry Whether a lost or retryable response may be re-sent. Pass false
	 * for a request that is not safe to repeat — see {@link RequestOptions.retry}.
	 */
	protected async request(
		url: string,
		init: RequestInit,
		{ retry = true }: RequestOptions = {},
	): Promise<{
		ok: boolean;
		status: number;
		body: unknown;
		text: string;
		contentType: string | null;
	}> {
		let attempt = 0;
		let lastText = "";
		const maxAttempts = retry ? PUBLIC_API_MAX_ATTEMPTS_FOR_REQUESTS : 1;

		for (;;) {
			const { signal: userSignal, ...initWithoutSignal } = init;
			const controller = new AbortController();

			if (userSignal?.aborted) {
				throw new DOMException("The operation was aborted.", "AbortError");
			}

			const onUserAbort = (): void => {
				controller.abort(userSignal?.reason);
			};
			if (userSignal) {
				userSignal.addEventListener("abort", onUserAbort, { once: true });
			}

			const timeoutMs = PUBLIC_API_REQUEST_TIMEOUT_MS;
			const timeoutId = setTimeout(() => {
				controller.abort();
			}, timeoutMs);

			let res: Response;
			try {
				res = await fetch(url, {
					...initWithoutSignal,
					signal: controller.signal,
					headers: this.buildRequestHeaders(initWithoutSignal.headers),
				});
			} catch (err) {
				const userAborted = Boolean(userSignal?.aborted);
				const hasAttemptsLeft = attempt < maxAttempts - 1;
				if (!userAborted && hasAttemptsLeft && isFetchAbortError(err)) {
					const waitMs = requestRetryDelayMs(
						PUBLIC_API_HTTP_STATUS_SERVICE_UNAVAILABLE,
						attempt,
						new Headers(),
					);
					this.log(
						`Request aborted after ${timeoutMs}ms (fetch timeout), waiting ${waitMs}ms before retry`,
					);
					await sleep(waitMs);
					attempt += 1;
					continue;
				}
				throw err;
			} finally {
				clearTimeout(timeoutId);
				if (userSignal) {
					userSignal.removeEventListener("abort", onUserAbort);
				}
			}

			lastText = await res.text();
			let body: unknown = lastText;
			if (lastText.length > 0) {
				try {
					body = JSON.parse(lastText) as unknown;
				} catch {
					// keep as string
				}
			}

			const hasAttemptsLeft = attempt < maxAttempts - 1;
			if (hasAttemptsLeft && isRetryableHttpStatus(res.status)) {
				const waitMs = requestRetryDelayMs(res.status, attempt, res.headers);
				this.log(
					`${retryLogReason(res.status)} (${res.status}), waiting ${waitMs}ms before retry`,
				);
				await sleep(waitMs);
				attempt += 1;
				continue;
			}

			return {
				ok: res.ok,
				status: res.status,
				body,
				text: lastText,
				contentType: res.headers.get("content-type"),
			};
		}
	}

	/** Wraps `request()`: returns parsed body on success, throws (via `buildError`) on failure. */
	protected async requestJson<T>(
		operation: string,
		url: string,
		init: RequestInit,
		options: RequestOptions = {},
	): Promise<T> {
		const { ok, status, body, text, contentType } = await this.request(
			url,
			init,
			options,
		);
		if (!ok) {
			const { code, message } = extractApiCodeAndMessage(
				body,
				text,
				contentType,
			);
			throw this.buildError({
				operation,
				status,
				code,
				apiMessage: message,
				body,
				...((status === 401 || status === 403) && this.credential
					? { nextStep: refusedCredentialStep("api", this.credential) }
					: {}),
			});
		}
		return body as T;
	}

	/** Maps a failed response to the error the caller sees. Override to throw a domain subclass. */
	protected buildError(init: PublicApiErrorInit): PublicApiError {
		return new PublicApiError(init);
	}
}
