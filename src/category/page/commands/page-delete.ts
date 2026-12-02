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
import { PageApiClient } from "../page-api-client";
import { addPageIdOption } from "../page-cli-options";

type DeleteOptions = ContentCommonOptions & { pageId: string };

export class PageDeleteCommand {
	private logger = new CliLogger();
	private interaction = new CliInteraction();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(
		options: DeleteOptions,
		command: Command,
	): Promise<void> {
		const client = new PageApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		assertConfirmable(command);

		const { pageId } = options;
		const confirmed = await confirmOrAbort(
			command,
			this.interaction,
			`This will permanently delete page ${pageId} from the store. This cannot be undone. Do you want to continue?`,
		);
		if (!confirmed) {
			return;
		}

		const result = await client.deletePage(pageId);
		if (options.json) {
			writeJson(
				result !== null && result !== undefined && result !== ""
					? result
					: { message: `Page ${pageId} deleted successfully.` },
			);
			return;
		}
		this.logger.Log(`Page ${pageId} deleted successfully.`);
	}

	Bind(command: Command): void {
		const deleteCmd = command
			.command("delete")
			.description("Delete a page (permanent)");
		addPageIdOption(deleteCmd);
		addContentCommonOptions(deleteCmd).action(
			runAction((opts: DeleteOptions, command: Command) =>
				this.Execute(opts, command),
			),
		);
	}
}
