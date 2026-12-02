import fs from "node:fs";
import { CliError } from "../cli-action";

function readStdin(): Promise<string> {
	return new Promise((resolve, reject) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (chunk) => {
			data += chunk;
		});
		process.stdin.on("end", () => resolve(data));
		process.stdin.on("error", reject);
	});
}

/**
 * Resolves a CLI-provided value that may be one of:
 * - `-`          → read the whole of stdin
 * - `@path`      → read the file at `path`
 * - anything else → the literal inline value
 *
 * Designed so both humans and LLM agents can pass small payloads inline or pipe
 * larger ones from a file / stdin.
 */
export async function readContentInput(value: string): Promise<string> {
	if (value === "-") {
		return readStdin();
	}
	if (value.startsWith("@")) {
		const path = value.slice(1);
		try {
			return fs.readFileSync(path, "utf8");
		} catch (cause) {
			const detail = cause instanceof Error ? cause.message : String(cause);
			throw new CliError(`Could not read file "${path}": ${detail}`);
		}
	}
	return value;
}

/** Reads a value via `readContentInput` and parses it as JSON, throwing `CliError` on invalid JSON. */
export async function readJsonInput(
	value: string,
	label = "--data",
): Promise<unknown> {
	const raw = await readContentInput(value);
	if (raw.trim() === "") {
		throw new CliError(`${label} is empty (expected a JSON object).`);
	}
	try {
		return JSON.parse(raw) as unknown;
	} catch (cause) {
		const detail = cause instanceof Error ? cause.message : String(cause);
		throw new CliError(`Invalid JSON in ${label}: ${detail}`);
	}
}
