import { PublicApiError } from "../../api/public-api-error";
import { CliError } from "../../cli-action";

export type BlogIdSource = {
	/** Reads the store's single blog id (GET /blogs). */
	getBlogId: () => Promise<string | null>;
};

/**
 * Resolves the blog id for post operations. The store has a single blog, so the
 * `--blog-id` flag is optional: when omitted, the id is read from `GET /blogs`.
 * `--blog-id` remains available as an explicit override — and, importantly, as the
 * escape hatch when auto-detection fails.
 *
 * A 404 from `GET /blogs` means the store has no blog, so there is no id to
 * pass. Any other failure (a refused credential, a timeout) is rethrown as is,
 * so its own hint is the last thing the user reads.
 */
export async function resolveBlogId(params: {
	cliBlogId: string | undefined;
	client: BlogIdSource;
}): Promise<string> {
	const fromCli = params.cliBlogId?.trim();
	if (fromCli) {
		return fromCli;
	}

	let blogId: string | null;
	try {
		blogId = await params.client.getBlogId();
	} catch (err) {
		if (err instanceof PublicApiError && err.status === 404) {
			throw new CliError(
				"This store has no blog, so it has no posts to manage.",
			);
		}
		throw err;
	}

	if (!blogId) {
		throw new CliError(
			"Could not resolve the store's blog. Pass --blog-id explicitly.",
		);
	}
	return blogId;
}
