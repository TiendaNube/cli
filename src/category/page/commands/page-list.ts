import type { Command } from "commander";
import {
	type ContentCommonOptions,
	addContentCommonOptions,
	parsePageNumber,
	resolveContentClientOptions,
	writeJson,
} from "../../../api/content-command-support";
import { runAction } from "../../../cli-action";
import { CliLogger } from "../../../cli-logger";
import { ThemeWorkspaceConfigManager } from "../../theme/theme-workspace-config-manager";
import { PageApiClient } from "../page-api-client";

type ListOptions = ContentCommonOptions & { page?: string };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

type PageListing = {
	pages: Record<string, unknown>[];
	total: number | null;
	currentPage: number | null;
	lastPage: number | null;
};

function numberOrNull(value: unknown): number | null {
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Reads `{ pages: { results, total, page, lastPage } }`, one API page of up to 20 rows. */
function extractListing(body: unknown): PageListing {
	const listing = isRecord(body) && isRecord(body.pages) ? body.pages : {};
	return {
		pages: Array.isArray(listing.results)
			? listing.results.filter(isRecord)
			: [],
		total: numberOrNull(listing.total),
		currentPage: numberOrNull(listing.page),
		lastPage: numberOrNull(listing.lastPage),
	};
}

/** First non-empty value of a localized `{ locale: value }` object, for compact display. */
function firstLocalized(value: unknown): string {
	if (typeof value === "string") return value;
	if (isRecord(value)) {
		for (const v of Object.values(value)) {
			if (typeof v === "string" && v.trim() !== "") return v;
		}
	}
	return "";
}

export class PageListCommand {
	private logger = new CliLogger();
	private workspace = new ThemeWorkspaceConfigManager();

	private async Execute(options: ListOptions): Promise<void> {
		const requestedPage = parsePageNumber(options.page);
		const client = new PageApiClient(
			resolveContentClientOptions(options, this.workspace, this.logger),
		);
		const body = await client.listPages(requestedPage);

		if (options.json) {
			writeJson(body);
			return;
		}

		const { pages, total, currentPage, lastPage } = extractListing(body);
		if (pages.length === 0) {
			this.logger.Log("No pages found.");
			return;
		}
		for (const page of pages) {
			const id = page.id !== undefined ? String(page.id) : "?";
			const name = firstLocalized(page.name);
			const published = page.published === true ? "published" : "draft";
			this.logger.Log(`${id}\t${published}\t${name}`);
		}
		this.logger.Log(`\nTotal: ${total ?? pages.length}`);
		if (currentPage !== null && lastPage !== null && currentPage < lastPage) {
			this.logger.Log(
				`Page ${currentPage} of ${lastPage}. Next: --page ${currentPage + 1}`,
			);
		}
	}

	Bind(command: Command): void {
		const listCmd = command
			.command("list")
			.description("List the store's pages, 20 per page");
		listCmd.option("--page <n>", "Page number for pagination");
		addContentCommonOptions(listCmd).action(
			runAction((opts: ListOptions) => this.Execute(opts)),
		);
	}
}
