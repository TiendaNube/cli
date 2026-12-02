import type { Command } from "commander";
import { PostCreateCommand } from "./commands/post-create";
import { PostDeleteCommand } from "./commands/post-delete";
import { PostGetCommand } from "./commands/post-get";
import { PostListCommand } from "./commands/post-list";
import { PostPublishCommand } from "./commands/post-publish";
import { PostUpdateCommand } from "./commands/post-update";

export class PostCommands {
	/** Registers the top-level `post` command group on the program. */
	Bind(program: Command): void {
		const post = program
			.command("post")
			.description("Manage blog posts (Public API)");
		new PostListCommand().Bind(post);
		new PostGetCommand().Bind(post);
		new PostCreateCommand().Bind(post);
		new PostUpdateCommand().Bind(post);
		new PostPublishCommand(true).Bind(post);
		new PostPublishCommand(false).Bind(post);
		new PostDeleteCommand().Bind(post);
	}
}
