import "../../../../api/tests/content-command-test-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	contentCmdMocks,
	resetContentCmdMocks,
	runContentCommand,
} from "../../../../api/tests/content-command-test-mocks";
import { PostCommands } from "../../post-commands";

function run(argv: string[]): Promise<void> {
	return runContentCommand(
		(p) => new PostCommands().Bind(p),
		["post", ...argv],
	);
}

const METADATA = '{"language":"pt-BR","title":"Hello"}';

describe("post commands", () => {
	let stdout: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		resetContentCmdMocks();
		contentCmdMocks.getBlogId.mockResolvedValue("blog-1");
		stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
	});

	afterEach(() => {
		stdout.mockRestore();
	});

	function printedJson(): unknown {
		return JSON.parse(String(stdout.mock.calls.at(-1)?.[0]));
	}

	it("list detects the blog and passes --page through", async () => {
		contentCmdMocks.listPosts.mockResolvedValue({ posts: { data: [] } });

		await run(["list", "--page", "2", "--alias", "shop"]);

		expect(contentCmdMocks.resolveApiCredentials).toHaveBeenCalledWith(
			expect.objectContaining({ alias: "shop" }),
		);
		expect(contentCmdMocks.listPosts).toHaveBeenCalledWith("blog-1", 2);
		expect(contentCmdMocks.log).toHaveBeenCalledWith("No posts found.");
	});

	it("list rejects a non-numeric --page before any request", async () => {
		await run(["list", "--page", "x"]);

		expect(contentCmdMocks.error).toHaveBeenCalledWith(
			"--page must be a positive integer.",
		);
		expect(contentCmdMocks.getBlogId).not.toHaveBeenCalled();
	});

	it("--blog-id skips blog detection", async () => {
		contentCmdMocks.getPost.mockResolvedValue({ post_id: "p1" });

		await run(["get", "--post-id", "p1", "--blog-id", "blog-9"]);

		expect(contentCmdMocks.getBlogId).not.toHaveBeenCalled();
		expect(contentCmdMocks.getPost).toHaveBeenCalledWith("blog-9", "p1");
		expect(printedJson()).toEqual({ post_id: "p1" });
	});

	it("create sends metadata, content and the published flag", async () => {
		contentCmdMocks.createPost.mockResolvedValue({ post_id: "p2" });

		await run([
			"create",
			"--metadata",
			METADATA,
			"--content",
			"<p>Hi</p>",
			"--published",
			"--json",
		]);

		expect(contentCmdMocks.createPost).toHaveBeenCalledWith("blog-1", {
			metadata: METADATA,
			content: "<p>Hi</p>",
			published: true,
			thumbnail: undefined,
		});
		expect(printedJson()).toEqual({ post_id: "p2" });
	});

	it("create requires --metadata outside a terminal", async () => {
		await expect(run(["create"])).rejects.toThrow(
			"required option '--metadata <data>' not specified",
		);
		expect(contentCmdMocks.createPost).not.toHaveBeenCalled();
	});

	it("create rejects metadata that is not JSON before any request", async () => {
		await run(["create", "--metadata", "{bad"]);

		expect(contentCmdMocks.error).toHaveBeenCalledWith(
			expect.stringMatching(/^--metadata must be valid JSON/),
		);
		expect(contentCmdMocks.getBlogId).not.toHaveBeenCalled();
	});

	it("update targets the post", async () => {
		contentCmdMocks.updatePost.mockResolvedValue({});

		await run(["update", "--post-id", "p1", "--metadata", METADATA]);

		expect(contentCmdMocks.updatePost).toHaveBeenCalledWith(
			"blog-1",
			"p1",
			expect.objectContaining({ metadata: METADATA }),
		);
	});

	it.each([
		["publish", "publishPost", "published"],
		["unpublish", "unpublishPost", "unpublished"],
	] as const)("%s hits its endpoint", async (verb, method, word) => {
		contentCmdMocks[method].mockResolvedValue("");

		await run([verb, "--post-id", "p1"]);

		expect(contentCmdMocks[method]).toHaveBeenCalledWith("blog-1", "p1");
		expect(contentCmdMocks.log).toHaveBeenCalledWith(
			`Post p1 ${word} successfully.`,
		);
	});

	it("delete without --yes outside a terminal is refused before the blog lookup", async () => {
		await run(["delete", "--post-id", "p1"]);

		expect(contentCmdMocks.error).toHaveBeenCalled();
		expect(contentCmdMocks.getBlogId).not.toHaveBeenCalled();
		expect(contentCmdMocks.deletePost).not.toHaveBeenCalled();
	});

	it("delete with --yes removes the post", async () => {
		contentCmdMocks.deletePost.mockResolvedValue("");

		await run(["delete", "--post-id", "p1", "-y"]);

		expect(contentCmdMocks.deletePost).toHaveBeenCalledWith("blog-1", "p1");
		expect(contentCmdMocks.log).toHaveBeenCalledWith(
			"Post p1 deleted successfully.",
		);
	});
});
