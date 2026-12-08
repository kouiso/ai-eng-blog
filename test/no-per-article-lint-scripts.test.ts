import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const logsRoot = resolve(__dirname, "../logs");
const duplicatedScripts = ["prose-check.py", "check-code-and-outputs.py"];

describe("記事ごとの検査スクリプトの除去", () => {
	it("logs/<slug>/lint に prose-check.py と check-code-and-outputs.py が残っていない", () => {
		const offenders: string[] = [];
		for (const entry of readdirSync(logsRoot, { withFileTypes: true })) {
			if (!entry.isDirectory()) continue;
			for (const name of duplicatedScripts) {
				const path = join(logsRoot, entry.name, "lint", name);
				if (existsSync(path)) offenders.push(path);
			}
		}
		expect(offenders).toEqual([]);
	});

	it("code README と run-all が削除済みスクリプトを現役の検査として説明していない", () => {
		const offenders: string[] = [];
		for (const entry of readdirSync(logsRoot, { withFileTypes: true })) {
			if (!entry.isDirectory()) continue;
			for (const rel of ["code/README.md", "code/extra/run-all.sh"]) {
				const path = join(logsRoot, entry.name, rel);
				if (!existsSync(path)) continue;
				const lines = readFileSync(path, "utf8").split("\n");
				lines.forEach((line, index) => {
					if (line.includes("check-code-and-outputs.py") && !line.includes("PR #128 で削除")) {
						offenders.push(`${path}:${index + 1}`);
					}
				});
			}
		}
		expect(offenders).toEqual([]);
	});
});
