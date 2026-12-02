import type { Command } from "commander";
import { readContentInput } from "../../api/content-input";
import { CliError } from "../../cli-action";
import { addRequiredOption } from "../../cli-required-option";

/** Registers the required `--post-id <post_id>`, prompted for when missing in a terminal. */
export function addPostIdOption(command: Command): Command {
	return addRequiredOption(command, "--post-id <post_id>", "Post ID (UUID)", {
		normalize: (value) => value.trim(),
		promptLabel: "Post id:",
	});
}

/** Registers the optional `--blog-id`; the store's single blog is detected when it is absent. */
export function addBlogIdOption(command: Command): Command {
	return command.option(
		"--blog-id <blog_id>",
		"Blog ID — optional; the store's single blog is detected. Pass it to override, or when detection fails",
	);
}

export const METADATA_HELP = `
--metadata is a JSON object with a non-empty "language" plus optional title, summary,
seo_title, seo_description and handle:
{ "language": "pt-BR", "title": "...", "summary": "...", "seo_title": "...", "seo_description": "...", "handle": "..." }`;

/** Registers the required `--metadata`, plus the optional `--content`, `--published` and `--thumbnail`. */
export function addPostWriteOptions(
	command: Command,
	publishedDescription: string,
): Command {
	addRequiredOption(
		command,
		"--metadata <data>",
		"Post metadata JSON (inline, @file.json, or - for stdin); requires a non-empty language",
		{ promptLabel: "Post metadata (inline JSON or @file.json):" },
	);
	return command
		.option(
			"--content <html>",
			"Post HTML content (inline, @file.html, or - for stdin)",
		)
		.option("--published", publishedDescription)
		.option("--thumbnail <url>", "Cover image URL")
		.addHelpText("after", METADATA_HELP);
}

/** Reads `--metadata` and checks it is JSON, returning the raw string sent as the multipart field. */
export async function readMetadataInput(value: string): Promise<string> {
	const raw = await readContentInput(value);
	try {
		JSON.parse(raw);
	} catch (cause) {
		const detail = cause instanceof Error ? cause.message : String(cause);
		throw new CliError(`--metadata must be valid JSON: ${detail}`);
	}
	return raw;
}
