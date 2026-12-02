import type { Command } from "commander";
import {
	type ContentCommonOptions,
	addContentCommonOptions,
	resolveContentClientOptions,
	writeJson,
} from "../../../api/content-command-support";
import { CliError, runAction } from "../../../cli-action";
import { CliLogger } from "../../../cli-logger";
import { ThemeWorkspaceConfigManager } from "../../theme/theme-workspace-config-manager";
import { PageApiClient } from "../page-api-client";
import { addPageIdOption } from "../page-cli-options";
import { pageResponseToEditableBody } from "../page-editable";

type GetOptions = ContentCommonOptions & { pageId: string; raw: boolean };

export class PageGetCommand {
	private logger = new CliLogger();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(options: GetOptions): Promise<void> {
		const client = new PageApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		const page = await client.getPage(options.pageId);

		if (options.raw) {
			writeJson(page);
			return;
		}

		// Default: emit the edit-ready shape that `page update --data` accepts, so
		// get → edit → update round-trips. The API's read shape can't be reused as
		// a write body; converting it needs the store country for the locale keys.
		const country = await client.getStoreCountry();
		if (!country) {
			throw new CliError(
				"Could not determine the store country, needed to build the edit-ready output. Run 'page get --raw' for the raw API response.",
			);
		}
		writeJson(pageResponseToEditableBody(page, country));
	}

	Bind(command: Command): void {
		const getCmd = command
			.command("get")
			.description(
				"Get a page as JSON in the edit-ready shape (round-trips into 'page update --data'); use --raw for the raw API response",
			);
		addPageIdOption(getCmd);
		getCmd.option(
			"--raw",
			"Return the raw API response instead of the edit-ready shape (not directly reusable as a 'page update' body)",
			false,
		);
		addContentCommonOptions(getCmd).action(
			runAction((opts: GetOptions) => this.Execute(opts)),
		);
	}
}
