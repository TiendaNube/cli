import { describe, expect, it, vi } from "vitest";
import { PublicApiError } from "../../api/public-api-error";
import { resolveBlogId } from "./blog-resolver";

describe("resolveBlogId", () => {
	it("returns the CLI-provided blog id without calling the API", async () => {
		const getBlogId = vi.fn();
		const id = await resolveBlogId({
			cliBlogId: "explicit-uuid",
			client: { getBlogId },
		});
		expect(id).toBe("explicit-uuid");
		expect(getBlogId).not.toHaveBeenCalled();
	});

	it("auto-detects the store's single blog when --blog-id is omitted", async () => {
		const getBlogId = vi.fn().mockResolvedValue("detected-uuid");
		const id = await resolveBlogId({
			cliBlogId: undefined,
			client: { getBlogId },
		});
		expect(id).toBe("detected-uuid");
		expect(getBlogId).toHaveBeenCalledOnce();
	});

	it("throws CliError when no blog can be resolved", async () => {
		const getBlogId = vi.fn().mockResolvedValue(null);
		await expect(
			resolveBlogId({ cliBlogId: "   ", client: { getBlogId } }),
		).rejects.toThrow(/Could not resolve the store's blog/);
	});

	it("reports a store without a blog on a 404", async () => {
		const getBlogId = vi.fn().mockRejectedValue(
			new PublicApiError({
				operation: "Get blog",
				status: 404,
				code: null,
				apiMessage: "Not Found",
				body: null,
			}),
		);
		await expect(
			resolveBlogId({ cliBlogId: undefined, client: { getBlogId } }),
		).rejects.toThrow("This store has no blog, so it has no posts to manage.");
	});

	it("rethrows any other failure unchanged, so its own hint comes last", async () => {
		const refused = new PublicApiError({
			operation: "Get blog",
			status: 401,
			code: null,
			apiMessage: "Unauthorized",
			body: null,
		});
		const getBlogId = vi.fn().mockRejectedValue(refused);
		await expect(
			resolveBlogId({ cliBlogId: undefined, client: { getBlogId } }),
		).rejects.toBe(refused);
	});

	it("does not call the API (nor fail) when --blog-id is provided even if listing would error", async () => {
		const getBlogId = vi.fn().mockRejectedValue(new Error("boom"));
		await expect(
			resolveBlogId({ cliBlogId: "explicit", client: { getBlogId } }),
		).resolves.toBe("explicit");
		expect(getBlogId).not.toHaveBeenCalled();
	});
});
