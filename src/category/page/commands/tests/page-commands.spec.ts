import "../../../../api/tests/content-command-test-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	contentCmdMocks,
	forceInteractiveTestEnv,
	resetContentCmdMocks,
	runContentCommand,
} from "../../../../api/tests/content-command-test-mocks";
import { PageCommands } from "../../page-commands";

function run(argv: string[]): Promise<void> {
	return runContentCommand(
		(p) => new PageCommands().Bind(p),
		["page", ...argv],
	);
}

const BODY = '{"page":{"publish":false,"i18n":{"pt_BR":{"title":"T"}}}}';

describe("page commands", () => {
	let stdout: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		resetContentCmdMocks();
		stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
	});

	afterEach(() => {
		stdout.mockRestore();
	});

	function printedJson(): unknown {
		return JSON.parse(String(stdout.mock.calls.at(-1)?.[0]));
	}

	it("resolves the credential with --token/--alias and hands it to the client", async () => {
		contentCmdMocks.listPages.mockResolvedValue({ pages: { results: [] } });

		await run(["list", "--alias", "shop"]);

		expect(contentCmdMocks.resolveApiCredentials).toHaveBeenCalledWith(
			expect.objectContaining({ alias: "shop", token: undefined }),
		);
		expect(contentCmdMocks.clientOptions[0]).toMatchObject({
			publicApiToken: "t",
			storeId: "1",
			credential: expect.objectContaining({ alias: "shop" }),
		});
		expect(contentCmdMocks.log).toHaveBeenCalledWith("No pages found.");
	});

	it("reports a credential that does not resolve, before any request", async () => {
		contentCmdMocks.resolveApiCredentials.mockReturnValue({
			success: false,
			error: "no credential",
		});

		await run(["list"]);

		expect(contentCmdMocks.error).toHaveBeenCalledWith("no credential");
		expect(contentCmdMocks.listPages).not.toHaveBeenCalled();
	});

	it("list prints the API total and the next page, not the row count", async () => {
		contentCmdMocks.listPages.mockResolvedValue({
			pages: {
				results: [{ id: 1, published: true, name: { pt: "Sobre" } }],
				total: 21,
				page: 1,
				perPage: 20,
				lastPage: 2,
			},
		});

		await run(["list"]);

		expect(contentCmdMocks.listPages).toHaveBeenCalledWith(undefined);
		expect(contentCmdMocks.log).toHaveBeenCalledWith("1\tpublished\tSobre");
		expect(contentCmdMocks.log).toHaveBeenCalledWith("\nTotal: 21");
		expect(contentCmdMocks.log).toHaveBeenCalledWith(
			"Page 1 of 2. Next: --page 2",
		);
	});

	it("list passes --page through and stays quiet on the last page", async () => {
		contentCmdMocks.listPages.mockResolvedValue({
			pages: {
				results: [{ id: 21, published: false, name: { pt: "Última" } }],
				total: 21,
				page: 2,
				perPage: 20,
				lastPage: 2,
			},
		});

		await run(["list", "--page", "2"]);

		expect(contentCmdMocks.listPages).toHaveBeenCalledWith(2);
		expect(contentCmdMocks.log).toHaveBeenCalledWith("\nTotal: 21");
		expect(contentCmdMocks.log).not.toHaveBeenCalledWith(
			expect.stringContaining("Next:"),
		);
	});

	it("list rejects a non-numeric --page before any request", async () => {
		await run(["list", "--page", "x"]);

		expect(contentCmdMocks.error).toHaveBeenCalledWith(
			"--page must be a positive integer.",
		);
		expect(contentCmdMocks.listPages).not.toHaveBeenCalled();
	});

	it("list --json prints only the API payload", async () => {
		const body = { pages: { results: [{ id: 1 }] } };
		contentCmdMocks.listPages.mockResolvedValue(body);

		await run(["list", "--json"]);

		expect(printedJson()).toEqual(body);
		expect(contentCmdMocks.log).not.toHaveBeenCalled();
	});

	it("get prints the edit-ready shape by default", async () => {
		contentCmdMocks.getPage.mockResolvedValue({
			id: 7,
			published: true,
			name: { pt: "Sobre" },
		});
		contentCmdMocks.getStoreCountry.mockResolvedValue("BR");

		await run(["get", "--page-id", "7"]);

		expect(contentCmdMocks.getPage).toHaveBeenCalledWith("7");
		expect(printedJson()).toEqual({
			page: { publish: true, i18n: { pt_BR: { title: "Sobre" } } },
		});
	});

	it("get refuses the edit-ready output for a page in more than one language", async () => {
		contentCmdMocks.getPage.mockResolvedValue({
			id: 7,
			published: true,
			name: { es: "Acerca", pt: "Sobre" },
		});
		contentCmdMocks.getStoreCountry.mockResolvedValue("AR");

		await run(["get", "--page-id", "7"]);

		expect(contentCmdMocks.error).toHaveBeenCalledWith(
			expect.stringMatching(
				/more than one language \(es, pt\).*page get --raw/,
			),
		);
		expect(stdout).not.toHaveBeenCalled();
	});

	it("get --raw prints the API response untouched", async () => {
		contentCmdMocks.getPage.mockResolvedValue({ id: 7 });

		await run(["get", "--page-id", "7", "--raw"]);

		expect(printedJson()).toEqual({ id: 7 });
		expect(contentCmdMocks.getStoreCountry).not.toHaveBeenCalled();
	});

	it("rejects a missing --page-id outside a terminal", async () => {
		await expect(run(["get"])).rejects.toThrow(
			"required option '--page-id <page_id>' not specified",
		);
		expect(contentCmdMocks.getPage).not.toHaveBeenCalled();
	});

	it("validates a --page-id given as a flag the same way as a prompted one", async () => {
		await expect(run(["get", "--page-id", "abc"])).rejects.toThrow(
			/Page id must be numeric/,
		);
	});

	it("prompts for a missing --page-id in a terminal", async () => {
		forceInteractiveTestEnv();
		contentCmdMocks.input.mockResolvedValue("9");
		contentCmdMocks.getPage.mockResolvedValue({ id: 9 });

		await run(["get", "--raw"]);

		expect(contentCmdMocks.getPage).toHaveBeenCalledWith("9");
	});

	it("create forwards the --data body verbatim", async () => {
		contentCmdMocks.createPage.mockResolvedValue({ id: 3 });

		await run(["create", "--data", BODY, "--json"]);

		expect(contentCmdMocks.createPage).toHaveBeenCalledWith(JSON.parse(BODY));
		expect(printedJson()).toEqual({ id: 3 });
	});

	it("create rejects invalid JSON before any request", async () => {
		await run(["create", "--data", "{nope"]);

		expect(contentCmdMocks.error).toHaveBeenCalledWith(
			expect.stringMatching(/^Invalid JSON in --data/),
		);
		expect(contentCmdMocks.createPage).not.toHaveBeenCalled();
	});

	it("update sends the body to the page", async () => {
		contentCmdMocks.updatePage.mockResolvedValue({});

		await run(["update", "--page-id", "7", "--data", BODY]);

		expect(contentCmdMocks.updatePage).toHaveBeenCalledWith(
			"7",
			JSON.parse(BODY),
		);
		expect(contentCmdMocks.log).toHaveBeenCalledWith(
			"Page 7 updated successfully.",
		);
	});

	it("delete without --yes outside a terminal is refused before any request", async () => {
		await run(["delete", "--page-id", "7"]);

		expect(contentCmdMocks.error).toHaveBeenCalled();
		expect(contentCmdMocks.deletePage).not.toHaveBeenCalled();
	});

	it("delete with --yes removes the page", async () => {
		contentCmdMocks.deletePage.mockResolvedValue("");

		await run(["delete", "--page-id", "7", "--json", "-y"]);

		expect(contentCmdMocks.deletePage).toHaveBeenCalledWith("7");
		expect(printedJson()).toEqual({ message: "Page 7 deleted successfully." });
	});

	it("delete stops when the user declines", async () => {
		forceInteractiveTestEnv();
		contentCmdMocks.confirm.mockResolvedValue(false);

		await run(["delete", "--page-id", "7"]);

		expect(contentCmdMocks.deletePage).not.toHaveBeenCalled();
	});
});
