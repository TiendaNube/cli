import type { Command } from "commander";
import { addRequiredOption } from "../../cli-required-option";
import type { PromptValidator } from "../../prompt-validation";

/** Page ids are numeric (used as-is in API URL paths). */
const validatePageId: PromptValidator = (value) =>
	/^\d+$/.test(value.trim())
		? undefined
		: "Page id must be numeric (digits only). Run 'page list' to find it.";

/** Registers the required `--page-id <page_id>`, prompted for when missing in a terminal. */
export function addPageIdOption(command: Command): Command {
	return addRequiredOption(command, "--page-id <page_id>", "Page ID", {
		validate: validatePageId,
		normalize: (value) => value.trim(),
		promptLabel: "Page id:",
	});
}

/** Registers the required `--data <data>` body: inline JSON, @file.json, or - for stdin. */
export function addPageDataOption(
	command: Command,
	description: string,
): Command {
	return addRequiredOption(command, "--data <data>", description, {
		promptLabel: "Page body (inline JSON or @file.json):",
	});
}
