import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// scripts/check-article.py（記事ごとの検査。issue #42）の試験。
// python3 と、コードブロックを取り出す scripts/code-blocks.mjs（npm ci で入る依存）が要る。無ければ試験は落ちる（飛ばさない）。
const script = resolve(__dirname, "../scripts/check-article.py");
const root = resolve(__dirname, "fixtures/check-article");
const exceptions = resolve(root, "exceptions.json");

function check(only: "prose" | "outputs", slug: string) {
	const r = spawnSync("python3", [script, "--root", root, "--exceptions", exceptions, "--only", only, slug], { encoding: "utf8" });
	if (r.error) throw r.error;
	return { code: r.status, out: r.stdout };
}

describe("python3", () => {
	it("使える（無ければこの試験が落ちる）", () => {
		const r = spawnSync("python3", ["--version"], { encoding: "utf8" });
		expect(r.error).toBeUndefined();
		expect(r.status).toBe(0);
	});
});

describe("確定の検査は、通る記事と落ちる記事で試す", () => {
	it("通る記事は prose も outputs も exit 0", () => {
		for (const only of ["prose", "outputs"] as const) {
			const r = check(only, "ok");
			expect(r.code, r.out).toBe(0);
			expect(r.out).toContain("確定 0");
		}
	});

	it.each([
		["C17", "c17", "同じ語尾が3回以上連続（checklist C17）"],
		["C25", "c25", "60字超（checklist C25）"],
		["C30", "c30", "`**` が残っている（checklist C30）"],
		["C31", "c31", "em-dash（checklist C31）"],
		["C32", "c32", "`：`+半角スペースと `／`（checklist C32）"],
	])("%s: %s で exit 1", (id, slug) => {
		const r = check("prose", slug);
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain(`[FAIL ${id}]`);
	});

	it("C17 は語尾3字が違っても、名指しの4語尾（です）の一致で落ちる", () => {
		const r = check("prose", "c17-four");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("語尾「です」");
	});

	it("C25 は60字までは通り、61字から落ちる", () => {
		expect(check("prose", "c25-60").code).toBe(0);
		expect(check("prose", "c25-61").code).toBe(1);
	});

	it.each([
		["frontmatter", "c25-fm"],
		["表の中の文", "c25-cell"],
		["見出し", "c25-heading"],
	])("C25 は %s も数える", (_label, slug) => {
		const r = check("prose", slug);
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL C25]");
	});

	it("C17 は見出しと表のセルを並びに入れない", () => {
		const r = check("prose", "c17-nonprose");
		expect(r.code, r.out).toBe(0);
		expect(r.out).not.toContain("[FAIL C17]");
	});

	it("C17 は箇条書きの文を並びに入れる", () => {
		const r = check("prose", "c17-list");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL C17]");
	});

	it("C17 は「ます」の3連続も数え、です、ます、でした が混ざる並びは数えない", () => {
		expect(check("prose", "c17-masu").out).toContain("語尾「ます」");
		const r = check("prose", "c17-mixed");
		expect(r.code, r.out).toBe(0);
		expect(r.out).not.toContain("[FAIL C17]");
	});

	it("C30 から C32 は、コードブロックとインラインコードの中の記号を数えない", () => {
		const r = check("prose", "c30-32-code");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("確定 0");
	});

	it("C25 は、セル全体が URL 1つだけのセルを数えず、60字超のものを行つきで一覧に出す", () => {
		const r = check("prose", "c25-url-cell");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("全体が URL 1つ）: 1件");
		expect(r.out).toMatch(/\[SKIP C25-URL\] c25-url-cell\.md:10 /);
	});

	it("C25 は、URL と語が混じるセルを全体で数える", () => {
		const r = check("prose", "c25-url-words");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL C25]");
	});

	it.each([
		["URL の後ろに全角の語が空白なしで続くセル", "c25-url-ja"],
		["URL が2つ、読点でつながるセル", "c25-url-two"],
		["URL が2つ、空白なしのカンマでつながるセル", "c25-url-comma"],
	])("C25 は、%s を URL だけのセルとは見ず、全体を数える", (_label, slug) => {
		const r = check("prose", slug);
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL C25]");
		expect(r.out).toContain("全体が URL 1つ）: 0件");
		expect(r.out).not.toContain("[SKIP C25-URL]");
	});

	it("C25 は、ブロック形式（key: >）の字下げ行を文として数え、`>` 自体は値に数えない", () => {
		const r = check("prose", "c25-fm-block");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL C25] c25-fm-block.md:4");
		// 文の総数は title・字下げ2行・見出し・地の文で5。`>` を値に数える旧い読み方では4
		expect(r.out).toContain("prose: 文 5");
	});

	it("~~~ のフェンスと字下げした ``` のフェンスの中身は、C25 で数えない", () => {
		const r = check("prose", "c25-tilde");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("数えなかったコードブロックの行 2");
	});

	it("frontmatter の値の後ろの ` # コメント` は値に数えない", () => {
		const r = check("prose", "c25-fm-comment");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("確定 0");
		expect(r.out).toContain("prose: 文 4");
	});

	it("シングルクォートで囲んだ一覧の項目は、中のカンマで分かれない", () => {
		const r = check("prose", "c28-fm-squote");
		expect(r.code, r.out).toBe(0);
		// `aや,b` が1つの項目なら C28 の候補に上がる。カンマで分かれる旧い読み方では `'aや` で終わり、上がらない
		expect(r.out).toContain("[候補 C28]");
		expect(r.out).toContain("aや");
	});

	it.each([
		["tags（インラインの一覧）の要素", "c25-fm-tags"],
		["tags（行ごとの一覧）の要素", "c25-fm-tags-block"],
		["target_query", "c25-fm-target"],
	])("C25 は frontmatter の %s も数える", (_label, slug) => {
		const r = check("prose", slug);
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL C25]");
		expect(r.out).toContain("70字 [fm]");
	});

	it("C25 は、値全体が URL 1つの frontmatter の値（sources の url）を数えず、[SKIP C25-URL] に出す", () => {
		const r = check("prose", "c25-fm-url");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("全体が URL 1つ）: 1件");
		expect(r.out).toMatch(/\[SKIP C25-URL\] c25-fm-url\.md:\d+ /);
	});

	it("C17 は「ました」の3連続で落ちる", () => {
		const r = check("prose", "c17-mashita");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("語尾「ました」");
	});

	it("C32 は `： ` と `／` を別々に数える", () => {
		expect(check("prose", "c32").out.match(/\[FAIL C32\]/g)).toHaveLength(2);
	});
});

describe("候補の検査は一覧に出すだけで exit 0", () => {
	it.each([
		["C16", "c16"],
		["C26", "c26"],
		["C28", "c28"],
	])("%s", (id, slug) => {
		const r = check("prose", slug);
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain(`[候補 ${id}]`);
		expect(r.out).not.toContain("[FAIL");
	});
});

describe("出力ブロックと run ログの照合", () => {
	it("一致しないブロックは落ちる", () => {
		const r = check("outputs", "out-unmatched");
		expect(r.code).toBe(1);
		expect(r.out).toContain("[FAIL OUTPUT]");
	});

	it("出力の見出しが無いログ（書式に沿わないログ）は落ちる", () => {
		const r = check("outputs", "out-nonconform");
		expect(r.code).toBe(1);
		expect(r.out).toContain("書式に沿っていない");
	});

	it("リストの中で字下げした ```text、属性つきの ```text、~~~text、````text も出力ブロックとして照合する", () => {
		const r = check("outputs", "out-fence-forms");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("```text 4件、ログに一致 0件");
		for (const first of ["FAKE IN LIST", "FAKE WITH ATTR", "FAKE TILDE", "FAKE FOUR"]) {
			expect(r.out).toContain(`先頭「${first}」`);
		}
	});

	it("字下げしたフェンスの中身は字下げを外して照合し、4本のフェンスの中の ``` はブロックの一部として読む", () => {
		const r = check("outputs", "out-fence-forms-ok");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("```text 3件、ログに一致 2件");
		expect(r.out).toContain("先頭「```」");
	});

	it("項目の記号の直後のフェンスと、閉じないままファイルが終わるフェンスも照合する", () => {
		const r = check("outputs", "out-fence-list-eof");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("```text 2件、ログに一致 0件");
		expect(r.out).toContain("先頭「FAKE AFTER MARKER」");
		expect(r.out).toContain("先頭「FAKE AT EOF」");
	});

	it("項目の中で開いたフェンスは、項目の中身より浅い行で項目ごと終わり、その後のブロックも照合する", () => {
		const r = check("outputs", "out-fence-list-exit");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("```text 1件、ログに一致 0件");
		expect(r.out).toContain("先頭「FAKE AFTER LIST」");
	});

	it("引用（> ）の中のフェンスも照合し、引用の目印が無くなった行でブロックを閉じる", () => {
		const r = check("outputs", "out-fence-quote");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("```text 4件、ログに一致 1件");
		for (const first of ["FAKE QUOTE", "FAKE OPEN QUOTE", "FAKE AFTER QUOTE"]) {
			expect(r.out).toContain(`先頭「${first}」`);
		}
	});

	it("ブロックの中の `>` で始まる行（npm の出力）は、引用の目印ではなく中身の文字として照合する", () => {
		const r = check("outputs", "out-fence-npm");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("```text 1件、ログに一致 1件");
	});

	it("段落の次の行の「2.」は箇条書きを始めず、その後ろの ``` もフェンスとして開かない（CommonMark）", () => {
		const r = check("outputs", "out-fence-para2");
		// 「2. ```text」と FAKE は段落の文字。次の行の ``` で情報文字列の無いフェンスが開き、最後まで続く（text のブロックは無い）
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("```text 0件");
		expect(r.out).not.toContain("FAKE");
	});

	it("frontmatter の中の ``` は本文のコードブロックとして読まない", () => {
		const r = check("outputs", "out-fence-fm");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("```text 1件、ログに一致 1件");
	});

	it("地の文で4つ以上字下げした ``` はフェンスとして開きも閉じもしない", () => {
		const r = check("outputs", "out-fence-indented4");
		// 字下げした ```text は字下げしたコードなので数えない。2つ目のブロックの中の字下げした ``` は中身の文字
		expect(r.out).toContain("```text 1件、ログに一致 0件");
		expect(r.out).toContain("出力ブロック（3行、先頭「real output」）");
	});

	it("実行結果に使われがちな ```console などのフェンスは、text で載せ直すよう落とす", () => {
		const r = check("outputs", "out-fence-console");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL OUTPUT] out-fence-console.md:7 実行結果は ```text で載せる（```console は照合しない）");
	});

	it("run ディレクトリが無い記事は落ちる（飛ばさない）", () => {
		const r = check("outputs", "out-norun");
		expect(r.code).toBe(1);
		expect(r.out).toContain("run ディレクトリが無い");
	});

	it("連続した抜き出しは通り、離れた行を拾った抜き出しは落ちる", () => {
		expect(check("outputs", "out-excerpt").code).toBe(0);
		expect(check("outputs", "out-noncontiguous").code).toBe(1);
	});

	it("古い書式（`$ コマンド` と `----` で囲んだ出力）のログも読む", () => {
		const r = check("outputs", "out-legacy");
		expect(r.code, r.out).toBe(0);
	});

	it("古い書式でも `----` が2本でないログは書式違反のまま", () => {
		const r = check("outputs", "out-legacy-bad");
		expect(r.code).toBe(1);
		expect(r.out).toContain("書式に沿っていない");
	});

	it("出力の途中の `--- server stderr ---` を含むブロックも通る", () => {
		const r = check("outputs", "out-inner-header");
		expect(r.code, r.out).toBe(0);
	});

	it("例外は理由つきで数えて表示し、通る", () => {
		const r = check("outputs", "out-exc-ok");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("例外 1件");
		expect(r.out).toContain("ファイル構成の図");
	});

	it("理由の無い例外は落ちる", () => {
		const r = check("outputs", "out-exc-noreason");
		expect(r.code).toBe(1);
		expect(r.out).toContain("reason");
	});

	it("どのブロックにも当たらない古い例外は落ちる", () => {
		const r = check("outputs", "out-exc-stale");
		expect(r.code).toBe(1);
		expect(r.out).toContain("古い");
	});
});

describe("掲載コードとコマンドの照合", () => {
	it("コード本文とコマンドが run ログと code/ にあれば通り、件数を出す", () => {
		const r = check("outputs", "evidence-ok");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("code files: 照合 1件");
		expect(r.out).toContain("commands: 照合 6件");
	});

	it("code/ の本文が記事のどのコードブロックとも違えば落ちる", () => {
		const r = check("outputs", "evidence-code-mismatch");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL CODE] code/src/main.ts");
	});

	it("記事のコマンドが run ログの command と違えば落ちる", () => {
		const r = check("outputs", "evidence-command-mismatch");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL COMMAND]");
		expect(r.out).toContain("別の質問");
	});

	it("表示用でないパイプの後段を変えたコマンドは落ちる", () => {
		const r = check("outputs", "evidence-pipe-mismatch");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL COMMAND]");
		expect(r.out).toContain("grep 返金");
	});

	it("head のパイプも実行ログに無ければ落ちる", () => {
		const r = check("outputs", "evidence-pipe-head-mismatch");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL COMMAND]");
		expect(r.out).toContain("head -n 1");
	});

	it("コードファイルの例外は path と reason つきで通る", () => {
		const r = check("outputs", "evidence-code-exception");
		expect(r.code, r.out).toBe(0);
		expect(r.out).toContain("code files: 照合 1件、例外 1件");
	});

	it("npm init という本文だけでは package.json の照合を免除しない", () => {
		const r = check("outputs", "evidence-package-mismatch");
		expect(r.code, r.out).toBe(1);
		expect(r.out).toContain("[FAIL CODE] code/package.json");
	});

	it("npm init で生成し本文に載せない package.json は対象外", () => {
		const r = check("outputs", "evidence-package-generated");
		expect(r.code, r.out).toBe(0);
	});
});

describe("使い方", () => {
	it("記事が無ければ exit 2", () => {
		const r = check("prose", "no-such-article");
		expect(r.code).toBe(2);
	});
});

describe("シンボリックリンクを通したパスで起動しても動く", () => {
	it("check-article.py と code-blocks.mjs を、リンクを通したフォルダから起動する（macOS の /tmp と同じ形）", () => {
		const dir = mkdtempSync(join(tmpdir(), "check-article-link-"));
		try {
			const link = join(dir, "scripts");
			symlinkSync(resolve(__dirname, "../scripts"), link);
			const blocks = spawnSync("node", [join(link, "code-blocks.mjs"), resolve(root, "content/articles/out-fence-fm.md")], { encoding: "utf8" });
			expect(blocks.status, blocks.stderr).toBe(0);
			expect(JSON.parse(blocks.stdout)).toEqual([{ start: 11, end: 13, lang: "text", value: "real output" }]);
			const r = spawnSync("python3", [join(link, "check-article.py"), "--root", root, "--exceptions", exceptions, "--only", "outputs", "ok"], { encoding: "utf8" });
			expect(r.status, r.stdout + r.stderr).toBe(0);
			expect(r.stdout).toContain("確定 0");
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
