import type { Command } from "commander";
import {
	type ContentCommonOptions,
	addContentCommonOptions,
	parsePageNumber,
	resolveContentClientOptions,
	writeJson,
} from "../../../api/content-command-support";
import { runAction } from "../../../cli-action";
import { CliLogger } from "../../../cli-logger";
import { ThemeWorkspaceConfigManager } from "../../theme/theme-workspace-config-manager";
import { resolveBlogId } from "../blog-resolver";
import { PostApiClient } from "../post-api-client";
import { addBlogIdOption } from "../post-cli-options";

type ListOptions = ContentCommonOptions & { blogId?: string; page?: string };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractPosts(body: unknown): Record<string, unknown>[] {
	if (
		isRecord(body) &&
		isRecord(body.posts) &&
		Array.isArray(body.posts.data)
	) {
		return body.posts.data.filter(isRecord);
	}
	return [];
}

function firstTitle(post: Record<string, unknown>): string {
	if (Array.isArray(post.data)) {
		const first = post.data.find(isRecord);
		if (first && typeof first.title === "string") return first.title;
	}
	return "";
}

export class PostListCommand {
	private logger = new CliLogger();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(options: ListOptions): Promise<void> {
		const page = parsePageNumber(options.page);
		const client = new PostApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		const blogId = await resolveBlogId({ cliBlogId: options.blogId, client });
		const body = await client.listPosts(blogId, page);

		if (options.json) {
			writeJson(body);
			return;
		}

		const posts = extractPosts(body);
		if (posts.length === 0) {
			this.logger.Log("No posts found.");
			return;
		}
		for (const post of posts) {
			const id = post.post_id !== undefined ? String(post.post_id) : "?";
			const state = post.published_at ? "published" : "draft";
			this.logger.Log(`${id}\t${state}\t${firstTitle(post)}`);
		}
		this.logger.Log(`\nTotal: ${posts.length}`);
	}

	Bind(command: Command): void {
		const listCmd = command.command("list").description("List blog posts");
		addBlogIdOption(listCmd);
		listCmd.option("--page <n>", "Page number for pagination");
		addContentCommonOptions(listCmd).action(
			runAction((opts: ListOptions) => this.Execute(opts)),
		);
	}
}
