import { PublicApiClient } from "../../api/public-api-client";
import { PUBLIC_API_VERSION } from "../../api/public-api-constants";

/** Fields of a blog post create/update multipart request. */
export type PostWritePayload = {
	/** JSON string with a non-empty `language` plus title/summary/seo_title/seo_description/handle. */
	metadata: string;
	/** Rich HTML content (optional). */
	content?: string;
	/** Publication state (optional). */
	published?: boolean;
	/** Cover image URL (optional). */
	thumbnail?: string;
};

/**
 * Public API client for the store's Blog and its Posts
 * (`/{version}/{storeId}/blogs...`).
 *
 * The store has a single blog; `getBlogId` reads it. Post create/update use
 * `multipart/form-data` (a `metadata` JSON string plus optional `content`,
 * `published`, `thumbnail`), so those methods build a `FormData` body and let
 * `fetch` set the multipart `Content-Type` boundary.
 */
export class PostApiClient extends PublicApiClient {
	private blogsBase(): string {
		return `${this.apiBaseUrl}/${PUBLIC_API_VERSION}/${this.storeId}/blogs`;
	}

	private postsBase(blogId: string): string {
		return `${this.blogsBase()}/${encodeURIComponent(blogId)}/posts`;
	}

	private postUrl(blogId: string, postId: string): string {
		return `${this.postsBase(blogId)}/${encodeURIComponent(postId)}`;
	}

	/** GET /blogs → the store's single blog; returns its `blog_id`, or null if absent. */
	async getBlogId(): Promise<string | null> {
		const url = this.blogsBase();
		this.log(`GET ${url}`);
		const body = await this.requestJson<unknown>("Get blog", url, {
			method: "GET",
		});
		if (body !== null && typeof body === "object" && !Array.isArray(body)) {
			const raw = (body as Record<string, unknown>).blog_id;
			if (typeof raw === "string" && raw.trim() !== "") {
				return raw.trim();
			}
		}
		return null;
	}

	async listPosts(blogId: string, page?: number): Promise<unknown> {
		const qs =
			page !== undefined ? `?page=${encodeURIComponent(String(page))}` : "";
		const url = `${this.postsBase(blogId)}${qs}`;
		this.log(`GET ${url}`);
		return this.requestJson("List posts", url, { method: "GET" });
	}

	async getPost(blogId: string, postId: string): Promise<unknown> {
		const url = this.postUrl(blogId, postId);
		this.log(`GET ${url}`);
		return this.requestJson("Get post", url, { method: "GET" });
	}

	private buildPostForm(payload: PostWritePayload): FormData {
		const form = new FormData();
		form.append("metadata", payload.metadata);
		if (payload.content !== undefined) {
			form.append("content", payload.content);
		}
		if (payload.published !== undefined) {
			form.append("published", String(payload.published));
		}
		if (payload.thumbnail !== undefined) {
			form.append("thumbnail", payload.thumbnail);
		}
		return form;
	}

	/** Never retried: a retry after a lost response would create a second post. */
	async createPost(
		blogId: string,
		payload: PostWritePayload,
	): Promise<unknown> {
		const url = this.postsBase(blogId);
		this.log(`POST ${url} (multipart)`);
		// No Content-Type header: fetch sets the multipart boundary from FormData.
		return this.requestJson(
			"Create post",
			url,
			{ method: "POST", body: this.buildPostForm(payload) },
			{ retry: false },
		);
	}

	async updatePost(
		blogId: string,
		postId: string,
		payload: PostWritePayload,
	): Promise<unknown> {
		const url = this.postUrl(blogId, postId);
		this.log(`PUT ${url} (multipart)`);
		return this.requestJson("Update post", url, {
			method: "PUT",
			body: this.buildPostForm(payload),
		});
	}

	/** PATCH …/publish — 204 No Content on success. Requires a Content-Type even with no body. */
	async publishPost(blogId: string, postId: string): Promise<unknown> {
		const url = `${this.postUrl(blogId, postId)}/publish`;
		this.log(`PATCH ${url}`);
		return this.requestJson("Publish post", url, {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: "{}",
		});
	}

	/** PATCH …/unpublish — 204 No Content on success. Requires a Content-Type even with no body. */
	async unpublishPost(blogId: string, postId: string): Promise<unknown> {
		const url = `${this.postUrl(blogId, postId)}/unpublish`;
		this.log(`PATCH ${url}`);
		return this.requestJson("Unpublish post", url, {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: "{}",
		});
	}

	async deletePost(blogId: string, postId: string): Promise<unknown> {
		const url = this.postUrl(blogId, postId);
		this.log(`DELETE ${url}`);
		return this.requestJson("Delete post", url, { method: "DELETE" });
	}
}
