import { PublicApiClient } from "../../api/public-api-client";
import { PUBLIC_API_VERSION } from "../../api/public-api-constants";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Public API client for store Pages (`/{version}/{storeId}/pages`).
 *
 * Both create and update expect the full `{ page: { publish, i18n: { <locale>:
 * {...} } } }` shape (locale keys are `pt_BR`-style), and publication is the
 * `publish` field inside that body — there is no partial publish toggle. The
 * client forwards create/update payloads verbatim (the caller supplies the exact
 * shape via `--data`).
 */
export class PageApiClient extends PublicApiClient {
	private pagesBase(): string {
		return `${this.apiBaseUrl}/${PUBLIC_API_VERSION}/${this.storeId}/pages`;
	}

	private pageUrl(pageId: string): string {
		return `${this.pagesBase()}/${encodeURIComponent(pageId)}`;
	}

	/** One page of up to 20 results; the API refuses a larger `per_page`. */
	async listPages(page?: number): Promise<unknown> {
		const qs =
			page !== undefined ? `?page=${encodeURIComponent(String(page))}` : "";
		const url = `${this.pagesBase()}${qs}`;
		this.log(`GET ${url}`);
		return this.requestJson("List pages", url, { method: "GET" });
	}

	async getPage(pageId: string): Promise<unknown> {
		const url = this.pageUrl(pageId);
		this.log(`GET ${url}`);
		return this.requestJson("Get page", url, { method: "GET" });
	}

	/**
	 * GET /store → the store's ISO country code (e.g. "BR"), used to build the
	 * `<lang>_<REGION>` locale keys the write body needs. Returns null if absent.
	 */
	async getStoreCountry(): Promise<string | null> {
		const url = `${this.apiBaseUrl}/${PUBLIC_API_VERSION}/${this.storeId}/store`;
		this.log(`GET ${url}`);
		const body = await this.requestJson<unknown>("Get store", url, {
			method: "GET",
		});
		if (isRecord(body) && typeof body.country === "string") {
			const country = body.country.trim();
			return country === "" ? null : country;
		}
		return null;
	}

	/** Never retried: a retry after a lost response would create a second page. */
	async createPage(body: unknown): Promise<unknown> {
		const url = this.pagesBase();
		this.log(`POST ${url}`);
		return this.requestJson(
			"Create page",
			url,
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body),
			},
			{ retry: false },
		);
	}

	async updatePage(pageId: string, body: unknown): Promise<unknown> {
		const url = this.pageUrl(pageId);
		this.log(`PUT ${url}`);
		return this.requestJson("Update page", url, {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
	}

	async deletePage(pageId: string): Promise<unknown> {
		const url = this.pageUrl(pageId);
		this.log(`DELETE ${url}`);
		return this.requestJson("Delete page", url, { method: "DELETE" });
	}
}
