import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PostApiClient } from "./post-api-client";

type FetchInit = RequestInit & { headers?: HeadersInit };

function jsonResponse(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});
}

function buildClient(): PostApiClient {
	return new PostApiClient({
		apiBaseUrl: "https://api.example.com",
		publicApiToken: "tok",
		storeId: "42",
	});
}

const BLOGS = "https://api.example.com/2025-03/42/blogs";

describe("PostApiClient", () => {
	let fetchMock: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { ok: true }));
		vi.stubGlobal("fetch", fetchMock);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("reads the store's blog id from GET /blogs", async () => {
		fetchMock.mockResolvedValueOnce(
			jsonResponse(200, { blog_id: "blog-uuid", owner: { id: "x" } }),
		);
		await expect(buildClient().getBlogId()).resolves.toBe("blog-uuid");
		const [url] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(BLOGS);
	});

	it("returns null when GET /blogs has no blog_id", async () => {
		fetchMock.mockResolvedValueOnce(jsonResponse(200, { owner: {} }));
		await expect(buildClient().getBlogId()).resolves.toBeNull();
	});

	it("lists posts with pagination", async () => {
		await buildClient().listPosts("b1", 2);
		const [url, init] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(`${BLOGS}/b1/posts?page=2`);
		expect(init.method).toBe("GET");
	});

	it("creates a post as multipart/form-data with metadata/content/published", async () => {
		await buildClient().createPost("b1", {
			metadata: '{"language":"pt-BR","title":"Hi"}',
			content: "<p>Body</p>",
			published: true,
		});
		const [url, init] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(`${BLOGS}/b1/posts`);
		expect(init.method).toBe("POST");
		expect(init.body).toBeInstanceOf(FormData);
		const form = init.body as FormData;
		expect(form.get("metadata")).toBe('{"language":"pt-BR","title":"Hi"}');
		expect(form.get("content")).toBe("<p>Body</p>");
		expect(form.get("published")).toBe("true");
		// fetch sets the multipart Content-Type boundary itself — we must not force it.
		const headers = new Headers(init.headers);
		expect(headers.get("Content-Type")).toBeNull();
	});

	it("publishes a post via PATCH …/publish", async () => {
		await buildClient().publishPost("b1", "p1");
		const [url, init] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(`${BLOGS}/b1/posts/p1/publish`);
		expect(init.method).toBe("PATCH");
	});

	it("deletes a post", async () => {
		await buildClient().deletePost("b1", "p1");
		const [url, init] = fetchMock.mock.calls[0] as [string, FetchInit];
		expect(url).toBe(`${BLOGS}/b1/posts/p1`);
		expect(init.method).toBe("DELETE");
	});
});
