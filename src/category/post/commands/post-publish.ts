import type { Command } from "commander";
import {
	type ContentCommonOptions,
	addContentCommonOptions,
	resolveContentClientOptions,
	writeJson,
} from "../../../api/content-command-support";
import { runAction } from "../../../cli-action";
import { CliLogger } from "../../../cli-logger";
import { ThemeWorkspaceConfigManager } from "../../theme/theme-workspace-config-manager";
import { resolveBlogId } from "../blog-resolver";
import { PostApiClient } from "../post-api-client";
import { addBlogIdOption, addPostIdOption } from "../post-cli-options";

type PublishOptions = ContentCommonOptions & {
	postId: string;
	blogId?: string;
};

/** Publish and unpublish share this class; each hits its own PATCH endpoint (204 No Content). */
export class PostPublishCommand {
	private logger = new CliLogger();
	private workspace = new ThemeWorkspaceConfigManager();

	constructor(private readonly published: boolean) {}

	private async Execute(options: PublishOptions): Promise<void> {
		const client = new PostApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		const blogId = await resolveBlogId({ cliBlogId: options.blogId, client });
		const { postId } = options;
		const result = this.published
			? await client.publishPost(blogId, postId)
			: await client.unpublishPost(blogId, postId);

		const verb = this.published ? "published" : "unpublished";
		if (options.json) {
			writeJson(
				result !== null && result !== undefined && result !== ""
					? result
					: { message: `Post ${postId} ${verb} successfully.` },
			);
			return;
		}
		this.logger.Log(`Post ${postId} ${verb} successfully.`);
	}

	Bind(command: Command): void {
		const cmd = command
			.command(this.published ? "publish" : "unpublish")
			.description(`${this.published ? "Publish" : "Unpublish"} a blog post`);
		addPostIdOption(cmd);
		addBlogIdOption(cmd);
		addContentCommonOptions(cmd).action(
			runAction((opts: PublishOptions) => this.Execute(opts)),
		);
	}
}
