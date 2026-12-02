import { CliError } from "../../cli-action";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Localized fields as they appear in a `page get` response (read shape). */
const READ_LOCALIZED_FIELDS = [
	"name",
	"handle",
	"content",
	"seo_title",
	"seo_description",
] as const;

/**
 * Read-field → write-field renames. `page get` returns `name`/`handle`; the
 * `page update`/`create` body wants `title`/`seo_handle`. The rest keep their
 * names.
 */
const READ_TO_WRITE_FIELD: Record<string, string> = {
	name: "title",
	handle: "seo_handle",
	content: "content",
	seo_title: "seo_title",
	seo_description: "seo_description",
};

export type EditablePageBody = {
	page: {
		publish: boolean;
		i18n: Record<string, Record<string, string>>;
	};
};

/**
 * Converts a `page get` response (read shape) into the body that `page update`
 * / `page create` expect (write shape), so a page can round-trip
 * get → edit → update.
 *
 * The Public API is asymmetric on three axes, all handled here:
 * - wrapper: the response is flat; the write body wraps everything in `page`;
 * - field names: `name`→`title`, `handle`→`seo_handle`, `published`→`page.publish`;
 * - locale keys: the response is keyed by language (`pt`) but the write body
 *   wants `<lang>_<REGION>` (`pt_BR`). The region is the store `country`
 *   (fetched from GET /store) uppercased, so `pt` + `BR` → `pt_BR`.
 *
 * Only a single-language page is converted. `region = country` holds for the
 * store's main language but not for the others (an AR store's Portuguese is
 * `pt_BR`, not `pt_AR`), and the API accepts an unknown locale key without an
 * error and fills that language with a copy of the main one. A page with more
 * than one language is refused instead, pointing at `--raw`.
 */
export function pageResponseToEditableBody(
	page: unknown,
	country: string,
): EditablePageBody {
	const record = isRecord(page) ? page : {};
	const region = country.trim().toUpperCase();

	const languages = new Set<string>();
	for (const field of READ_LOCALIZED_FIELDS) {
		const localized = record[field];
		if (isRecord(localized)) {
			for (const lang of Object.keys(localized)) {
				languages.add(lang);
			}
		}
	}

	if (languages.size > 1) {
		throw new CliError(
			`This page has more than one language (${[...languages].sort().join(", ")}), and the edit-ready output can only name the locale of a single-language page. Run 'page get --raw' and write each locale key yourself (for example pt_BR, es_AR) in the 'page update --data' body.`,
		);
	}

	const i18n: Record<string, Record<string, string>> = {};
	for (const lang of languages) {
		const locale = region ? `${lang}_${region}` : lang;
		const entry: Record<string, string> = {};
		for (const readField of READ_LOCALIZED_FIELDS) {
			const localized = record[readField];
			if (isRecord(localized)) {
				const value = localized[lang];
				if (typeof value === "string") {
					entry[READ_TO_WRITE_FIELD[readField] ?? readField] = value;
				}
			}
		}
		i18n[locale] = entry;
	}

	return { page: { publish: record.published === true, i18n } };
}
