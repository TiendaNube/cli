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
	addPostWriteOptions,
	readMetadataInput,
} from "../post-cli-options";

type CreateOptions = ContentCommonOptions & {
	blogId?: string;
	metadata: string;
	content?: string;
	published?: boolean;
	thumbnail?: string;
};

export class PostCreateCommand {
	private logger = new CliLogger();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(options: CreateOptions): Promise<void> {
		const metadata = await readMetadataInput(options.metadata);
		const content =
			options.content !== undefined
				? await readContentInput(options.content)
				: undefined;

		const client = new PostApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		const blogId = await resolveBlogId({ cliBlogId: options.blogId, client });
		const result = await client.createPost(blogId, {
			metadata,
			content,
			published: options.published,
			thumbnail: options.thumbnail,
		});

		if (options.json) {
			writeJson(result);
			return;
		}
		this.logger.Log("Post created successfully.");
	}

	Bind(command: Command): void {
		const createCmd = command
			.command("create")
			.description("Create a blog post");
		addBlogIdOption(createCmd);
		addPostWriteOptions(createCmd, "Publish the post immediately");
		addContentCommonOptions(createCmd).action(
			runAction((opts: CreateOptions) => this.Execute(opts)),
		);
	}
}
