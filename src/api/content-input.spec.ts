import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readContentInput, readJsonInput } from "./content-input";

const tmpFiles: string[] = [];

function writeTemp(content: string): string {
	const file = path.join(
		fs.mkdtempSync(path.join(os.tmpdir(), "content-input-")),
		"payload.json",
	);
	fs.writeFileSync(file, content, "utf8");
	tmpFiles.push(file);
	return file;
}

afterEach(() => {
	for (const f of tmpFiles.splice(0)) {
		try {
			fs.rmSync(f, { force: true });
		} catch {
			// ignore cleanup errors
		}
	}
});

describe("readContentInput", () => {
	it("returns an inline value verbatim", async () => {
		await expect(readContentInput('{"a":1}')).resolves.toBe('{"a":1}');
	});

	it("reads from a file when prefixed with @", async () => {
		const file = writeTemp('{"from":"file"}');
		await expect(readContentInput(`@${file}`)).resolves.toBe('{"from":"file"}');
	});

	it("throws CliError when the @file does not exist", async () => {
		await expect(readContentInput("@/no/such/file-xyz.json")).rejects.toThrow(
			/Could not read file/,
		);
	});
});

describe("readJsonInput", () => {
	it("parses valid inline JSON", async () => {
		await expect(readJsonInput('{"a":1}')).resolves.toEqual({ a: 1 });
	});

	it("throws CliError on invalid JSON", async () => {
		await expect(readJsonInput("{not json}")).rejects.toThrow(
			/Invalid JSON in --data/,
		);
	});

	it("throws CliError on empty input", async () => {
		await expect(readJsonInput("   ")).rejects.toThrow(/is empty/);
	});
});
