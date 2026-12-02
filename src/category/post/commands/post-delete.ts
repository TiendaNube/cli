import type { Command } from "commander";
import {
	type ContentCommonOptions,
	addContentCommonOptions,
	resolveContentClientOptions,
	writeJson,
} from "../../../api/content-command-support";
import { runAction } from "../../../cli-action";
import { CliInteraction } from "../../../cli-interaction";
import { CliLogger } from "../../../cli-logger";
import { assertConfirmable, confirmOrAbort } from "../../../interactivity";
import { ThemeWorkspaceConfigManager } from "../../theme/theme-workspace-config-manager";
import { resolveBlogId } from "../blog-resolver";
import { PostApiClient } from "../post-api-client";
import { addBlogIdOption, addPostIdOption } from "../post-cli-options";

type DeleteOptions = ContentCommonOptions & { postId: string; blogId?: string };

export class PostDeleteCommand {
	private logger = new CliLogger();
	private interaction = new CliInteraction();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(
		options: DeleteOptions,
		command: Command,
	): Promise<void> {
		const client = new PostApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		// Before the blog lookup: an unconfirmable run must not reach the API at all.
		assertConfirmable(command);
		const blogId = await resolveBlogId({ cliBlogId: options.blogId, client });

		const { postId } = options;
		const confirmed = await confirmOrAbort(
			command,
			this.interaction,
			`This will permanently delete post ${postId} from the store. This cannot be undone. Do you want to continue?`,
		);
		if (!confirmed) {
			return;
		}

		const result = await client.deletePost(blogId, postId);
		if (options.json) {
			writeJson(
				result !== null && result !== undefined && result !== ""
					? result
					: { message: `Post ${postId} deleted successfully.` },
			);
			return;
		}
		this.logger.Log(`Post ${postId} deleted successfully.`);
	}

	Bind(command: Command): void {
		const deleteCmd = command
			.command("delete")
			.description("Delete a blog post (permanent)");
		addPostIdOption(deleteCmd);
		addBlogIdOption(deleteCmd);
		addContentCommonOptions(deleteCmd).action(
			runAction((opts: DeleteOptions, command: Command) =>
				this.Execute(opts, command),
			),
		);
	}
}
