import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageApiClient } from "./page-api-client";

type FetchInit = RequestInit & { headers?: HeadersInit };

function jsonResponse(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});
}

function buildClient(): PageApiClient {
	return new PageApiClient({
		apiBaseUrl: "https://api.example.com",
		publicApiToken: "tok",
		storeId: "42",
	});
}

const BASE = "https://api.example.com/2025-03/42/pages";

describe("PageApiClient", () => {
	let fetchMock: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { ok: true }));
		vi.stubGlobal("fetch", fetchMock);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("lists pages at /{version}/{storeId}/pages", async () => {
		await buildClient().listPages();
		const [url, init] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(BASE);
		expect(init.method).toBe("GET");
	});

	it("asks for one page of the listing with ?page=", async () => {
		await buildClient().listPages(2);
		const [url] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(`${BASE}?page=2`);
	});

	it("gets a page by id", async () => {
		await buildClient().getPage("105");
		const [url] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(`${BASE}/105`);
	});

	it("creates a page with the body forwarded verbatim", async () => {
		const body = { page: { publish: true, i18n: { "pt-BR": { title: "x" } } } };
		await buildClient().createPage(body);
		const [url, init] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(BASE);
		expect(init.method).toBe("POST");
		expect(init.body).toBe(JSON.stringify(body));
	});

	it("deletes a page", async () => {
		await buildClient().deletePage("105");
		const [url, init] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(`${BASE}/105`);
		expect(init.method).toBe("DELETE");
	});
});
