import { Command } from "commander";
import { vi } from "vitest";
import { contentCmdMocks } from "./content-cmd-mock-impl";

export { contentCmdMocks } from "./content-cmd-mock-impl";

vi.mock("../../category/theme/api/theme-api-credentials", () => ({
	resolveApiCredentials: contentCmdMocks.resolveApiCredentials,
}));

vi.mock("../../category/page/page-api-client", () => ({
	// biome-ignore lint/complexity/useArrowFunction: vitest 4 constructs mocks called with `new`, and an arrow implementation throws "is not a constructor"
	PageApiClient: vi.fn().mockImplementation(function (options: unknown) {
		contentCmdMocks.clientOptions.push(options);
		return {
			listPages: contentCmdMocks.listPages,
			getPage: contentCmdMocks.getPage,
			getStoreCountry: contentCmdMocks.getStoreCountry,
			createPage: contentCmdMocks.createPage,
			updatePage: contentCmdMocks.updatePage,
			deletePage: contentCmdMocks.deletePage,
		};
	}),
}));

vi.mock("../../category/post/post-api-client", () => ({
	// biome-ignore lint/complexity/useArrowFunction: vitest 4 constructs mocks called with `new`, and an arrow implementation throws "is not a constructor"
	PostApiClient: vi.fn().mockImplementation(function (options: unknown) {
		contentCmdMocks.clientOptions.push(options);
		return {
			getBlogId: contentCmdMocks.getBlogId,
			listPosts: contentCmdMocks.listPosts,
			getPost: contentCmdMocks.getPost,
			createPost: contentCmdMocks.createPost,
			updatePost: contentCmdMocks.updatePost,
			publishPost: contentCmdMocks.publishPost,
			unpublishPost: contentCmdMocks.unpublishPost,
			deletePost: contentCmdMocks.deletePost,
		};
	}),
}));

vi.mock("../../cli-logger", () => ({
	// biome-ignore lint/complexity/useArrowFunction: vitest 4 constructs mocks called with `new`, and an arrow implementation throws "is not a constructor"
	CliLogger: vi.fn().mockImplementation(function () {
		return {
			Log: contentCmdMocks.log,
			Error: contentCmdMocks.error,
			Warn: vi.fn(),
		};
	}),
}));

vi.mock("../../cli-interaction", () => ({
	// biome-ignore lint/complexity/useArrowFunction: vitest 4 constructs mocks called with `new`, and an arrow implementation throws "is not a constructor"
	CliInteraction: vi.fn().mockImplementation(function () {
		return {
			Confirm: contentCmdMocks.confirm,
			Input: contentCmdMocks.input,
		};
	}),
}));

function setTty(value: boolean): void {
	Object.defineProperty(process.stdin, "isTTY", { value, configurable: true });
	Object.defineProperty(process.stdout, "isTTY", { value, configurable: true });
}

/** Opt-in interactive context (TTY, not CI) for tests exercising prompts. */
export function forceInteractiveTestEnv(): void {
	setTty(true);
	process.env.CI = "";
}

export const RESOLVED_CREDENTIAL = {
	success: true,
	config: { publicApiToken: "t", storeId: "1" },
	ephemeral: false,
	source: "workspace-alias",
	alias: "shop",
} as const;

/** Resets every spy to a resolvable credential in a non-interactive (CI-like) context. */
export function resetContentCmdMocks(): void {
	setTty(false);
	process.env.CI = "";
	for (const value of Object.values(contentCmdMocks)) {
		if (typeof value === "function" && "mockReset" in value) {
			value.mockReset();
		}
	}
	contentCmdMocks.clientOptions.length = 0;
	contentCmdMocks.resolveApiCredentials.mockReturnValue(RESOLVED_CREDENTIAL);
	contentCmdMocks.confirm.mockResolvedValue(true);
}

/** Program with the root `-y/--yes`, and a group bound on it, parsed from user argv. */
export async function runContentCommand(
	bind: (program: Command) => void,
	argv: string[],
): Promise<void> {
	const program = new Command();
	program.option("-y, --yes", "Non-interactive: never prompt", false);
	bind(program);
	await program.parseAsync(argv, { from: "user" });
}
