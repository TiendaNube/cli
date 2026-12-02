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

type GetOptions = ContentCommonOptions & { postId: string; blogId?: string };

export class PostGetCommand {
	private logger = new CliLogger();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(options: GetOptions): Promise<void> {
		const client = new PostApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		const blogId = await resolveBlogId({ cliBlogId: options.blogId, client });
		writeJson(await client.getPost(blogId, options.postId));
	}

	Bind(command: Command): void {
		const getCmd = command
			.command("get")
			.description("Get a single blog post as JSON");
		addPostIdOption(getCmd);
		addBlogIdOption(getCmd);
		addContentCommonOptions(getCmd).action(
			runAction((opts: GetOptions) => this.Execute(opts)),
		);
	}
}
