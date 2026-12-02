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
import { addPageDataOption } from "../page-cli-options";

type CreateOptions = ContentCommonOptions & { data: string };

const CREATE_BODY_HELP = `
The body is forwarded verbatim. Locale keys are <lang>_<REGION> (e.g. pt_BR), and
"publish" decides whether the page goes live:
{
  "page": {
    "publish": true,
    "i18n": {
      "pt_BR": { "title": "...", "content": "<p>...</p>", "seo_handle": "...", "seo_title": "...", "seo_description": "..." }
    }
  }
}`;

export class PageCreateCommand {
	private logger = new CliLogger();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(options: CreateOptions): Promise<void> {
		const body = await readJsonInput(options.data);
		const client = new PageApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		const result = await client.createPage(body);

		if (options.json) {
			writeJson(result);
			return;
		}
		this.logger.Log("Page created successfully.");
	}

	Bind(command: Command): void {
		const createCmd = command
			.command("create")
			.description("Create a page (body via --data)")
			.addHelpText("after", CREATE_BODY_HELP);
		addPageDataOption(
			createCmd,
			"Create body as inline JSON, @file.json, or - for stdin",
		);
		addContentCommonOptions(createCmd).action(
			runAction((opts: CreateOptions) => this.Execute(opts)),
		);
	}
}
