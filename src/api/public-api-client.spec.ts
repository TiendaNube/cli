import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicApiClient, type RequestOptions } from "./public-api-client";
import { PublicApiError, type PublicApiErrorInit } from "./public-api-error";

type FetchInit = RequestInit & { headers?: HeadersInit };

function jsonResponse(
	status: number,
	body: unknown,
	headers: Record<string, string> = {},
): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json", ...headers },
	});
}

class TestClient extends PublicApiClient {
	getResource(path: string, options?: RequestOptions): Promise<unknown> {
		return this.requestJson(
			"Get resource",
			`${this.apiBaseUrl}${path}`,
			{ method: "GET" },
			options,
		);
	}
}

class DomainError extends PublicApiError {
	constructor(init: PublicApiErrorInit) {
		super(init, `domain:${init.apiMessage}`);
		this.name = "DomainError";
	}
}

class CustomErrorClient extends TestClient {
	protected override buildError(init: PublicApiErrorInit): PublicApiError {
		return new DomainError(init);
	}
}

const OPTIONS = {
	apiBaseUrl: "https://api.example.com/",
	publicApiToken: "token-xyz",
	storeId: "42",
};

describe("PublicApiClient", () => {
	let fetchMock: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		fetchMock = vi.fn();
		vi.stubGlobal("fetch", fetchMock);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it("returns the parsed body and sends the Authentication, User-Agent and --header extras", async () => {
		fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true }));
		const client = new TestClient({
			...OPTIONS,
			extraHeaders: { "X-Debug": "1" },
		});

		const body = await client.getResource("/pages");

		expect(body).toEqual({ ok: true });
		const [url, init] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe("https://api.example.com/pages");
		const headers = new Headers(init.headers);
		expect(headers.get("Authentication")).toBe("bearer token-xyz");
		expect(headers.get("User-Agent")).toMatch(
			/^cli\/\S+ \(https:\/\/github\.com\/TiendaNube\/cli\)$/,
		);
		expect(headers.get("X-Debug")).toBe("1");
	});

	it("throws a PublicApiError carrying the API code, message and the description detail", async () => {
		fetchMock.mockResolvedValueOnce(
			jsonResponse(400, {
				message: "Bad Request",
				code: "BAD_REQUEST",
				description: '["Title is empty"]',
			}),
		);
		const client = new TestClient(OPTIONS);

		await expect(client.getResource("/pages")).rejects.toMatchObject({
			name: "PublicApiError",
			status: 400,
			code: "BAD_REQUEST",
			operation: "Get resource",
			message: "Get resource failed (HTTP 400): Bad Request: Title is empty",
		});
	});

	it("names the refused credential on a 401", async () => {
		fetchMock.mockResolvedValueOnce(
			jsonResponse(401, { message: "Unauthorized" }),
		);
		const client = new TestClient({
			...OPTIONS,
			credential: { source: "alias-flag", alias: "shop" },
		});

		const err = await client.getResource("/pages").catch((e: unknown) => e);

		expect(err).toBeInstanceOf(PublicApiError);
		expect((err as Error).message).toMatch(/\n {2}→ .*shop/);
	});

	it("lets a subclass map failures to its own PublicApiError", async () => {
		fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: "nope" }));
		const client = new CustomErrorClient(OPTIONS);

		await expect(client.getResource("/x")).rejects.toMatchObject({
			name: "DomainError",
			message: "Get resource failed (HTTP 404): domain:nope",
		});
	});

	it("retries a 503 and returns the later success", async () => {
		vi.useFakeTimers();
		fetchMock
			.mockResolvedValueOnce(jsonResponse(503, { message: "busy" }))
			.mockResolvedValueOnce(jsonResponse(200, { ok: 1 }));
		const client = new TestClient(OPTIONS);

		const pending = client.getResource("/pages");
		await vi.runAllTimersAsync();

		await expect(pending).resolves.toEqual({ ok: 1 });
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("sends a non-retryable request once, even on a 503", async () => {
		fetchMock.mockResolvedValueOnce(jsonResponse(503, { message: "busy" }));
		const client = new TestClient(OPTIONS);

		await expect(
			client.getResource("/posts", { retry: false }),
		).rejects.toMatchObject({ status: 503 });
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
