import { describe, expect, it } from "vitest";
import { pageResponseToEditableBody } from "./page-editable";

const GET_RESPONSE = {
	id: 123,
	store_id: 7494913,
	published: true,
	name: { pt: "Sobre nós" },
	handle: { pt: "sobre-nos" },
	content: { pt: "<p>...</p>" },
	seo_title: { pt: "Sobre" },
	seo_description: { pt: "Descrição" },
};

describe("pageResponseToEditableBody", () => {
	it("wraps in page, renames fields, and builds <lang>_<REGION> locale from country", () => {
		const body = pageResponseToEditableBody(GET_RESPONSE, "BR");
		expect(body).toEqual({
			page: {
				publish: true,
				i18n: {
					pt_BR: {
						title: "Sobre nós",
						seo_handle: "sobre-nos",
						content: "<p>...</p>",
						seo_title: "Sobre",
						seo_description: "Descrição",
					},
				},
			},
		});
	});

	it("round-trips: name→title, handle→seo_handle, content/seo_* unchanged", () => {
		const { page } = pageResponseToEditableBody(GET_RESPONSE, "BR");
		const entry = page.i18n.pt_BR;
		expect(entry.title).toBe("Sobre nós");
		expect(entry.seo_handle).toBe("sobre-nos");
		expect(entry).not.toHaveProperty("name");
		expect(entry).not.toHaveProperty("handle");
	});

	it("maps published=false to publish=false", () => {
		const body = pageResponseToEditableBody(
			{ ...GET_RESPONSE, published: false },
			"BR",
		);
		expect(body.page.publish).toBe(false);
	});

	it("uppercases the country", () => {
		const body = pageResponseToEditableBody(GET_RESPONSE, "br");
		expect(Object.keys(body.page.i18n)).toEqual(["pt_BR"]);
	});

	it("refuses a page with more than one language, pointing at --raw", () => {
		expect(() =>
			pageResponseToEditableBody(
				{
					published: true,
					name: { pt: "Sobre", es: "Acerca" },
					content: { pt: "<p>pt</p>", es: "<p>es</p>" },
				},
				"AR",
			),
		).toThrow(/more than one language \(es, pt\).*page get --raw/);
	});

	it("tolerates a missing/blank country by falling back to the bare language key", () => {
		const body = pageResponseToEditableBody(GET_RESPONSE, "");
		expect(Object.keys(body.page.i18n)).toEqual(["pt"]);
	});

	it("returns an empty i18n for a non-object input", () => {
		expect(pageResponseToEditableBody(null, "BR")).toEqual({
			page: { publish: false, i18n: {} },
		});
	});
});
