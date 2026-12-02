import type { Command } from "commander";
import {
	type ContentCommonOptions,
	addContentCommonOptions,
	resolveContentClientOptions,
	writeJson,
} from "../../../api/content-command-support";
import { readJsonInput } from "../../../api/content-input";
import { runAction } from "../../../cli-action";
import { CliLogger } from "../../../cli-logger";
import { ThemeWorkspaceConfigManager } from "../../theme/theme-workspace-config-manager";
import { PageApiClient } from "../page-api-client";
import { addPageDataOption, addPageIdOption } from "../page-cli-options";

type UpdateOptions = ContentCommonOptions & { pageId: string; data: string };

const UPDATE_BODY_HELP = `
WARNING: this is a full replace, not a partial patch. The page is overwritten, so any
localized field you omit is dropped. Send the complete body, in the same shape as
'page create' (which is what 'page get' prints by default):
{ "page": { "publish": true, "i18n": { "pt_BR": { "title": "...", "content": "...", "seo_handle": "...",
"seo_title": "...", "seo_description": "..." } } } }  (locale keys are <lang>_<REGION>, e.g. pt_BR).`;

export class PageUpdateCommand {
	private logger = new CliLogger();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(options: UpdateOptions): Promise<void> {
		const body = await readJsonInput(options.data);
		const client = new PageApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		const result = await client.updatePage(options.pageId, body);

		if (options.json) {
			writeJson(result);
			return;
		}
		this.logger.Log(`Page ${options.pageId} updated successfully.`);
	}

	Bind(command: Command): void {
		const updateCmd = command
			.command("update")
			.description(
				"Update a page — full replace (send the complete body; omitted fields are dropped)",
			)
			.addHelpText("after", UPDATE_BODY_HELP);
		addPageIdOption(updateCmd);
		addPageDataOption(
			updateCmd,
			"Full page body as inline JSON, @file.json, or - for stdin (replaces the page)",
		);
		addContentCommonOptions(updateCmd).action(
			runAction((opts: UpdateOptions) => this.Execute(opts)),
		);
	}
}
