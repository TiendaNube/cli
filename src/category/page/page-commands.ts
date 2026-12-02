import type { Command } from "commander";
import { PageCreateCommand } from "./commands/page-create";
import { PageDeleteCommand } from "./commands/page-delete";
import { PageGetCommand } from "./commands/page-get";
import { PageListCommand } from "./commands/page-list";
import { PageUpdateCommand } from "./commands/page-update";

export class PageCommands {
	/** Registers the top-level `page` command group on the program. */
	Bind(program: Command): void {
		const page = program
			.command("page")
			.description("Manage store pages (Public API)");
		new PageListCommand().Bind(page);
		new PageGetCommand().Bind(page);
		new PageCreateCommand().Bind(page);
		new PageUpdateCommand().Bind(page);
		new PageDeleteCommand().Bind(page);
	}
}
