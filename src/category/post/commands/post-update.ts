import type { Command } from "commander";
import {
	type ContentCommonOptions,
	addContentCommonOptions,
	resolveContentClientOptions,
	writeJson,
} from "../../../api/content-command-support";
import { readContentInput } from "../../../api/content-input";
import { runAction } from "../../../cli-action";
import { CliLogger } from "../../../cli-logger";
import { ThemeWorkspaceConfigManager } from "../../theme/theme-workspace-config-manager";
import { resolveBlogId } from "../blog-resolver";
import { PostApiClient } from "../post-api-client";
import {
	addBlogIdOption,
	addPostIdOption,
	addPostWriteOptions,
	readMetadataInput,
} from "../post-cli-options";

type UpdateOptions = ContentCommonOptions & {
	postId: string;
	blogId?: string;
	metadata: string;
	content?: string;
	published?: boolean;
	thumbnail?: string;
};

export class PostUpdateCommand {
	private logger = new CliLogger();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(options: UpdateOptions): Promise<void> {
		const metadata = await readMetadataInput(options.metadata);
		const content =
			options.content !== undefined
				? await readContentInput(options.content)
				: undefined;

		const client = new PostApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		const blogId = await resolveBlogId({ cliBlogId: options.blogId, client });
		const result = await client.updatePost(blogId, options.postId, {
			metadata,
			content,
			published: options.published,
			thumbnail: options.thumbnail,
		});

		if (options.json) {
			writeJson(result);
			return;
		}
		this.logger.Log(`Post ${options.postId} updated successfully.`);
	}

	Bind(command: Command): void {
		const updateCmd = command
			.command("update")
			.description("Update a blog post");
		addPostIdOption(updateCmd);
		addBlogIdOption(updateCmd);
		addPostWriteOptions(updateCmd, "Set the post as published");
		addContentCommonOptions(updateCmd).action(
			runAction((opts: UpdateOptions) => this.Execute(opts)),
		);
	}
}
