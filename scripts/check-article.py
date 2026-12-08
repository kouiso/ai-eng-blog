#!/usr/bin/env python3
"""記事ごとの検査を1本にまとめたスクリプト（issue #42）。Python は標準ライブラリだけで動き、コードブロックの取り出しだけ
Node の scripts/code-blocks.mjs（`npm ci` で入れる mdast-util-from-markdown）を呼ぶ。

使い方（リポジトリのルートで）:
    python3 scripts/check-article.py <slug> [<slug> ...]
    python3 scripts/check-article.py --all
    python3 scripts/check-article.py --only prose|outputs <slug>
    python3 scripts/check-article.py --root DIR --exceptions FILE <slug>

終了コード: 0 = 記事ごとの「確定」の検査がすべて通った。1 = 確定の検査に1件以上落ちた。2 = 使い方の誤り、
または記事ファイルが無い。「候補」は一覧に出すだけで、終了コードには影響しない。

検査は2群。どの検査も docs/tech-writing-pack/checklist.md の1行に対応づけ、その行を表示に出す。
checklist とガイドに無い除外は入れない。数えないものは次のとおりで、どれも根拠を持ち、数を出力する。
  - フェンスで囲んだコードブロックの中身（全検査）。
  - C30 から C32 では、インラインコードの中の記号も数えない（guides/03-anti-ai.md 372行）。
  - C25 では、表のセルの中身、または frontmatter の値が、ちょうど URL 1つだけのものは数えない
    （文ではなく、URL は句読点で切れない。出典の表と sources の url に URL を置く規約がある）。
    `https?://` が2回以上ある値（空白なしのカンマつなぎの2URL など）は URL だけの値にしない。
    URL と語が混じるセル、地の文、箇条書き、見出し、表の中の文、インラインコード（1字ずつ）、
    frontmatter の文字列の値（tags などの一覧の要素、main_keyword、target_query、sources の title、
    `key: >` `key: |` のブロック形式の字下げ行を含む）は
    すべて数える。数えなかったものの件数と、60字を超えるものの行を [SKIP C25-URL] として出力する。
  - C17 の文の並びは、地の文と箇条書きの文。見出しと表のセルは並びに入れない。
実行はしない。LLM も呼ばない。

行ID は .claude/skills/write-article/SKILL.md 付録 B の C01 から C39 に合わせる。

  確定（落ちたら exit 1）
    C17  同じ語尾が3回以上連続していない        (guides/03-anti-ai.md「語尾の反復チェック」)
    C25  60字超の文がない                        (guides/05-technical-writing.md 1節: 60字超で分割)
    C30  `**` が残っていない（コードとインラインコードの外）  (guides/03-anti-ai.md 記号)
    C31  em-dash `—` と罫線 `─` を使っていない（`──` は `─` の連続） (同上。checklist C31 の記号に合わせ、`―` U+2015 は数えない)
    C32  `：`+半角スペース、`／` を使っていない    (同上)
    OUTPUT  記事の出力ブロック（情報文字列の最初の語が text のフェンス。~~~、字下げ、属性つきも）が、run ログの出力部分に1字も違わず載っている
    CODE    logs/<slug>/code の本文ファイルが、記事のコードブロックに1字も違わず載っている。
            README.md と lockfile、extra/、隠しファイルは証跡の補助なので対象外。package.json は、run ログに npm init があり、
            記事に name/version を持つ JSON として載せていない生成物なら対象外。
            記事に全文を載せない証跡ファイルは exceptions の __code_files__ に path と理由を書く。
    COMMAND 記事の bash/sh/shell ブロックのコマンドが、run ログの command にある。引用符の違い、改行、環境変数の前置き、
            bash -c / sh -c の実行器はそろえて比べる。パイプも後段まで照合する。mkdir/cd/echo $? は出力を残さない補助なので件数だけ出す。
  候補（一覧に出すだけ）
    C16  文長に緩急がある                        (guides/03-anti-ai.md 4節「リズムの不在」)
    C26  用語が統一されている                    (guides/05-technical-writing.md「用語の統一」「表記の統一」)
    C28  AND/OR が明確（「AやB」）               (guides/05-technical-writing.md「AやB」は曖昧)
"""
import argparse
import functools
import json
import os
import re
import shlex
import subprocess
import sys

ARTICLES = "content/articles"
LOGS = "logs"
DEFAULT_EXCEPTIONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "check-article-exceptions.json")

# frontmatter の値。文字列の値はすべて数える（キーで選ばない）。数えないのは、引用符のない数値、日付、真偽、null だけ。
FM_KEY_VALUE = re.compile(r"^\s*(?:- )?[A-Za-z_][\w-]*:(?:\s+(.*))?$")
FM_LIST_ITEM = re.compile(r"^\s*- (.*)$")
FM_BARE_SCALAR = re.compile(r"(?:-?\d+(?:\.\d+)?|\d{4}-\d{2}-\d{2}|true|false|null|~)")

C25_LIMIT = 60          # checklist C25「60字超」
C17_RUN = 3             # checklist C17「3回以上連続」
C16_RUN = 5             # guides/03 4節「30〜50字の文がずっと続く」。5文以上を候補にする
C16_RANGE = (30, 50)

# C17 の語尾は2通りで見て、どちらかに当たれば数える。
#  (1) 末尾3字の一致
#  (2) 文末の形の一致。形ごとに別の語尾で、「です」「ます」「ました」が混ざる並びは同じ語尾とは数えない。
#      形はデータ。guides/03-anti-ai.md 409行（〜ましょう、〜でしょう、〜です、〜ません）と、
#      193行（〜です。〜です。〜です。の3連続）に加え、丁寧体の基本形のます、ました、でした。長い形を先に書く。
ENDING_FORMS = ("でしょう", "ましょう", "ません", "ました", "でした", "です", "ます")
ENDING_CLASS = re.compile("(" + "|".join(ENDING_FORMS) + ")$")

# C26 の表記ゆれ候補（guides/05「一概念一用語」「技術用語の表記」）。データ。
C26_PAIRS = [
    (r"サーバー", r"サーバ(?!ー)"),
    (r"ユーザー", r"ユーザ(?!ー)"),
    (r"パラメーター", r"パラメータ(?!ー)"),
    (r"ブラウザー", r"ブラウザ(?!ー)"),
    (r"ライブラリー", r"ライブラリ(?!ー)"),
    (r"コンピューター", r"コンピュータ(?!ー)"),
    (r"フォルダ", r"ディレクトリ"),
    (r"関数", r"ファンクション"),
]

C28_PATTERN = re.compile(r"[^\s、。]{1,12}や[^\s、。]{1,12}")
INLINE_CODE = re.compile(r"(`+)(?!`).+?(?<!`)\1(?!`)")
C31_CHARS = "—─"   # U+2014 U+2500（── は ─ の連続）。checklist C31 の記号に合わせる
# URL だけのセル、値: URL に使える文字（RFC 3986 の ASCII の範囲）だけの URL 1つで、全体に一致するもの。
# 全角の文字、読点、空白が混じるものは URL だけとは見ない。
URL_ONLY = re.compile(r"https?://[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+")
# ブロック形式の目印（`>` `|` `>-` `|+` `>2` など）。値ではなく、字下げした行が値の中身
FM_BLOCK_INDICATOR = re.compile(r"[>|][+-]?\d?")
OUTPUT_HEADER = re.compile(r"^-{3,5} [^\n]*(?:stdout|stderr|output)[^\n]* -{3,5}$")
END_MARKER = re.compile(r"^-{3,5} (?:exit\b|command\b)")
# コードブロックは scripts/code-blocks.mjs（CommonMark のパーサー）で取り出す。行頭の ``` を手で読むと、
# 字下げ、箇条書きと引用の中、~~~、属性つきなどのブロックを取りこぼし、照合から漏れたため
CODE_BLOCKS_JS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "code-blocks.mjs")
# 実行結果を載せるときに使われがちな、text 以外の情報文字列。照合されないまま通るので、text で載せ直させる
OUTPUT_LIKE_INFO = {"console", "output", "shell-session", "sh-session", "terminal", "stdout", "stderr", "log"}


class Result:
    def __init__(self, slug):
        self.slug = slug
        self.hard = []        # (check, where, message)
        self.cands = []
        self.info = []

    def fail(self, check, where, msg):
        self.hard.append((check, where, msg))

    def cand(self, check, where, msg):
        self.cands.append((check, where, msg))


def split_sentences(text):
    return [p.strip() for p in re.findall(r"[^。]+。?", text) if p.strip()]


def url_only(s):
    """値全体が URL ちょうど1つなら真。`https?://` が2回以上ある値（空白なしのカンマつなぎの2URL など）は、
    URL だけの値とは見ない（文として数える側に回す）。"""
    return bool(URL_ONLY.fullmatch(s)) and len(re.findall(r"https?://", s)) == 1


def fm_values(raw):
    """frontmatter の1行から、文字列の値を取り出す。`[a, "b"]` の一覧は要素ごとに、`- 値` と `キー: 値` は値を返す。
    引用符のない数値、日付、真偽、null は文字列ではないので返さない。
    値の後ろの ` # コメント` は値に含めない（引用符の中の `#` は値の一部）。"""
    m = FM_KEY_VALUE.match(raw)
    if m:
        val = (m.group(1) or "").strip()
    else:
        m = FM_LIST_ITEM.match(raw)
        val = m.group(1).strip() if m else ""
    if val.startswith(('"', "'")):
        # 引用符で始まる値は、閉じ引用符までが値。後ろにコメントがあっても値に入れない
        q = re.match(r"(['\"]).*?\1", val)
        if q:
            val = q.group(0)
    else:
        # 引用符なしの値は、空白 + `#` から行末までがコメント（URL の `#fragment` のように空白の無い `#` は値の一部）
        val = re.sub(r"\s+#.*$|^#.*$", "", val).rstrip()
    if val.startswith("[") and val.endswith("]"):
        items = [x.strip() for x in re.findall(r'"[^"]*"|\'[^\']*\'|[^,\s][^,]*', val[1:-1])]
    else:
        items = [val]
    out = []
    for it in items:
        quoted = len(it) >= 2 and it[0] == it[-1] and it[0] in "\"'"
        it = it[1:-1] if quoted else it
        if it and (quoted or not FM_BARE_SCALAR.fullmatch(it)):
            out.append(it)
    return out


@functools.lru_cache(maxsize=None)
def code_blocks(path):
    """記事のコードブロックを [{start, end, lang, value}] で返す（行番号は frontmatter を含めたファイルの行）。
    Node と npm ci で入れた mdast-util-from-markdown を使う。動かせなければ止める（読まずに通さない）。"""
    r = subprocess.run(["node", CODE_BLOCKS_JS, path], capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise SystemExit(f"code-blocks.mjs が失敗した（npm ci を流したか確かめる）: {r.stderr.strip()}")
    return json.loads(r.stdout)


def parse_article(text, blocks):
    """本文を (行番号, 種類, 文字列) に分ける。種類は fm / heading / cell / prose。
    コードブロック（blocks。code_blocks の戻り値）の行は数えず、中身の行数だけ返す。非コード行は plain_lines に残す。"""
    segs, plain_lines = [], []
    in_fm = False
    code_line_nos = {n for b in blocks for n in range(b["start"], b["end"] + 1)}
    code_lines = sum(len(b["value"].split("\n")) if b["value"] else 0 for b in blocks)
    fm_block = None  # ブロック形式（key: > や key: |）の中身を読んでいるとき、目印の行の字下げの深さ
    for i, raw in enumerate(text.split("\n"), 1):
        if i == 1 and raw == "---":
            in_fm = True
            plain_lines.append((i, raw))
            continue
        if in_fm:
            plain_lines.append((i, raw))
            if raw == "---":
                in_fm = False
                continue
            indent = len(raw) - len(raw.lstrip(" "))
            if fm_block is not None:
                if not raw.strip():
                    continue  # 空行はブロックの区切りにしない
                if indent > fm_block:
                    segs.append((i, "fm", raw.strip()))  # ブロックの中身の行は文字列の値として数える
                    continue
                fm_block = None  # 字下げが目印の行以下に戻ったのでブロック終わり
            for v in fm_values(raw):
                if FM_BLOCK_INDICATOR.fullmatch(v):
                    fm_block = indent  # この行より深い字下げが続く間、ブロックの中身
                    continue
                segs.append((i, "url-cell" if url_only(v) else "fm", v))
            continue
        if i in code_line_nos:
            continue
        plain_lines.append((i, raw))
        s = raw.strip()
        if not s:
            continue
        if s.startswith("|"):
            if re.fullmatch(r"\|[-| :]+\|", s):
                continue
            for cell in [c.strip() for c in s.strip("|").split("|")]:
                if cell:
                    segs.append((i, "url-cell" if url_only(cell) else "cell", cell))
            continue
        if s.startswith("#"):
            segs.append((i, "heading", s.lstrip("#").strip()))
            continue
        segs.append((i, "prose", s))
    sents = [(i, k, p) for i, k, t in segs for p in split_sentences(t)]
    return sents, plain_lines, code_lines


def ending3(s):
    s = s.rstrip("。")
    s = re.sub(r"（[^（）]*）$", "", s)
    return s


def check_prose(res, path):
    text = open(path, encoding="utf-8").read()
    sents, plain_lines, code_lines = parse_article(text, code_blocks(path))
    name = os.path.basename(path)
    res.info.append(f"prose: 文 {len(sents)}、数えなかったコードブロックの行 {code_lines}")

    # C25 60字超（フェンス外の文。地の文、箇条書き、見出し、表の中の文、frontmatter の文字列の値を数え、種類を付けて出す。
    # 数えない URL だけのものは、下の説明のとおり。）
    # セルや値の中身がちょうど URL 1つだけのとき（URL と語が混じるものは数える）は、文ではない（URL は句読点で切れない）
    # ので数えず、件数を出す。60字を超えるものは行番号を [SKIP C25-URL] の名前で並べる。
    url_cells = [x for x in sents if x[1] == "url-cell"]
    res.info.append(f"C25 で数えなかった URL だけの値（表のセル、frontmatter の値。全体が URL 1つ）: {len(url_cells)}件")
    for i, _k, u in url_cells:
        if len(u) > C25_LIMIT:
            res.info.append(f"  [SKIP C25-URL] {name}:{i} {len(u)}字 {u}")
    for i, kind, s in sents:
        if kind != "url-cell" and len(s) > C25_LIMIT:
            res.fail("C25", f"{name}:{i}", f"{len(s)}字 [{kind}] {s}")

    # C17 同じ語尾が3回以上連続（語尾3字の一致、または丁寧語尾の種類の一致）。
    # 文の取り方は pack の writing-lint.py（sentences_with_lines）に合わせる。
    body = [x for x in sents if x[1] == "prose"]   # 地の文と箇条書き。見出しと表のセルは並びに入れない
    flagged = []
    for k in range(len(body) - C17_RUN + 1):
        win = body[k:k + C17_RUN]
        ends = [ending3(x[2]) for x in win]
        tails = [e[-3:] for e in ends]
        classes = [ENDING_CLASS.search(e) for e in ends]
        same_tail = len(set(tails)) == 1
        same_class = all(classes) and len({c.group(1) for c in classes}) == 1
        if same_tail or same_class:
            flagged.append((k, f"語尾「{tails[0]}」" if same_tail else f"語尾「{classes[0].group(1)}」"))
    # 重なる窓は1つの連続区間にまとめて1件と数える（窓の数も出す）
    j = 0
    while j < len(flagged):
        e = j
        while e + 1 < len(flagged) and flagged[e + 1][0] == flagged[e][0] + 1:
            e += 1
        first, last = body[flagged[j][0]], body[flagged[e][0] + C17_RUN - 1]
        n = flagged[e][0] + C17_RUN - flagged[j][0]
        res.fail("C17", f"{name}:{first[0]}-{last[0]}", f"{flagged[j][1]}が{n}文連続（{n - C17_RUN + 1}窓）")
        j = e + 1

    # C16 文長の緩急（候補）: 30〜50字の文が5文以上続く区間
    lo, hi = C16_RANGE
    run = []
    for x in body + [None]:
        if x is not None and lo <= len(x[2]) <= hi:
            run.append(x)
            continue
        if len(run) >= C16_RUN:
            res.cand("C16", f"{name}:{run[0][0]}-{run[-1][0]}", f"{lo}〜{hi}字の文が{len(run)}文続く")
        run = []

    # C26 用語の統一（候補）
    alltext = [(i, s) for i, k, s in sents if k != "url-cell"]
    for a, b in C26_PAIRS:
        la = [i for i, s in alltext if re.search(a, s)]
        lb = [i for i, s in alltext if re.search(b, s)]
        if la and lb:
            res.cand("C26", name, f"表記が混在: /{a}/ {len(la)}件（行 {la[:5]}）と /{b}/ {len(lb)}件（行 {lb[:5]}）")

    # C28 AND/OR（候補）
    for i, k, s in sents:
        if k == "url-cell":
            continue
        for m in C28_PATTERN.finditer(s):
            res.cand("C28", f"{name}:{i}", f"「{m.group(0)}」")

    # C30 / C31 / C32: コードブロックとインラインコードの中の記号は対象外
    # （docs/tech-writing-pack/guides/03-anti-ai.md 372行「コードは原文のままが正しい」）。frontmatter は数える。
    for i, raw0 in plain_lines:
        raw = INLINE_CODE.sub("", raw0)
        if "**" in raw:
            res.fail("C30", f"{name}:{i}", f"`**` が残っている: {raw.strip()[:70]}")
        for ch in C31_CHARS:
            if ch in raw:
                res.fail("C31", f"{name}:{i}", f"U+{ord(ch):04X} {ch}: {raw.strip()[:70]}")
        if "： " in raw:
            res.fail("C32", f"{name}:{i}", f"「： 」: {raw.strip()[:70]}")
        if "／" in raw:
            res.fail("C32", f"{name}:{i}", f"「／」: {raw.strip()[:70]}")


# --- 出力ブロックの照合 -------------------------------------------------------

def fences_of(path):
    """(開始行, 情報文字列の最初の語, 中身の行リスト) をコードブロックごとに返す。中身は字下げや引用の目印を外したもの"""
    return [(b["start"], b["lang"], b["value"].split("\n") if b["value"] else []) for b in code_blocks(path)]


def log_regions(text):
    """run ログの出力部分を行リストの列で返す。出力の見出しが1つも無ければ None。
    出力部分は、出力の見出し（`--- stdout+stderr ---` `--- output ---` など）の次の行から、
    終了コードの行（`--- exit=N`）か `--- command ---` の行の手前まで。途中の `--- server stderr ---` のような
    見出しは出力の一部として残す（記事の出力ブロックがそれを含むことがある）。"""
    regions, cur = [], None
    found = False
    for raw in text.split("\n"):
        line = raw.rstrip("\r")
        if cur is None:
            if OUTPUT_HEADER.match(line):
                found = True
                cur = []
        elif END_MARKER.match(line):
            regions.append(cur)
            cur = None
        else:
            cur.append(line)
    if cur is not None:
        regions.append(cur)
    if not found:
        return legacy_regions(text)
    return [r[:-1] if r and r[-1] == "" else r for r in regions]


def legacy_regions(text):
    """古い書式のログ（promptfoo の記事のログ）: `$ コマンド` の行のあと、`----` だけの行が2本あり、
    その間が出力、2本目のあとが `exit=N`。`----` がちょうど2本のログだけを読み、それ以外は書式違反のままにする。"""
    lines = [x.rstrip("\r") for x in text.split("\n")]
    seps = [k for k, x in enumerate(lines) if x == "----"]
    if len(seps) != 2 or not any(x.startswith("$ ") for x in lines[:seps[0]]):
        return None
    region = lines[seps[0] + 1:seps[1]]
    return [region[:-1] if region and region[-1] == "" else region]


def contains_block(region, block):
    n = len(block)
    return n > 0 and any(region[k:k + n] == block for k in range(len(region) - n + 1))


def load_exceptions(path, slug, res):
    if not os.path.exists(path):
        return []
    data = json.load(open(path, encoding="utf-8"))
    items = data.get(slug, [])
    for e in items:
        if not str(e.get("reason", "")).strip() or not e.get("first_line"):
            res.fail("OUTPUT", "exceptions", f"例外には first_line と reason が要る: {e}")
    return items


# --- 掲載コードとコマンドの照合 ---------------------------------------------

COMMAND_INFO = {"bash", "sh", "shell"}
JSON_INFO = {"json", "jsonc", "json5"}
GENERATED_CODE_FILES = {"README.md", "package-lock.json"}
ENV_ASSIGNMENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*=\S+")


def load_code_exceptions(path, slug, res):
    if not os.path.exists(path):
        return []
    data = json.load(open(path, encoding="utf-8"))
    items = data.get("__code_files__", {}).get(slug, [])
    for e in items:
        if not str(e.get("reason", "")).strip() or not e.get("path"):
            res.fail("CODE", "exceptions", f"コードファイルの例外には path と reason が要る: {e}")
    return items


def code_files(code_dir):
    for dirpath, dirnames, filenames in os.walk(code_dir):
        dirnames[:] = [d for d in dirnames if d != "node_modules" and not d.startswith(".")]
        for filename in sorted(filenames):
            path = os.path.join(dirpath, filename)
            rel = os.path.relpath(path, code_dir).replace(os.sep, "/")
            if filename in GENERATED_CODE_FILES or filename.startswith("."):
                continue
            if rel.startswith("extra/") or "/extra/" in rel:
                continue
            yield rel, path


def package_json_displayed(art):
    for _start, info, body_lines in fences_of(art):
        if info.split(" ", 1)[0] not in JSON_INFO:
            continue
        body = "\n".join(body_lines).strip()
        if body.startswith("{") and '"name"' in body and '"version"' in body:
            return True
    return False


def logs_use_npm_init(log_texts):
    for text in log_texts.values():
        for command in commands_from_log(text):
            for piece in evidence_shell_pieces(command):
                tokens = shell_tokens(piece)
                if len(tokens) >= 2 and tokens[:2] == ("npm", "init"):
                    return True
    return False


def check_code_files(res, root, slug, art, exceptions_path, log_texts):
    code_dir = os.path.join(root, LOGS, slug, "code")
    blocks = [b["value"].rstrip("\n") for b in code_blocks(art)]
    if not os.path.isdir(code_dir):
        source_blocks = [b for b in code_blocks(art) if b["lang"] and b["lang"].split(" ", 1)[0] not in COMMAND_INFO | {"text"}]
        if source_blocks:
            res.fail("CODE", code_dir, "code ディレクトリが無い")
        return
    exceptions = load_code_exceptions(exceptions_path, slug, res)
    exception_paths = {e.get("path"): e for e in exceptions}
    matched = 0
    used = set()
    seen = set()
    skip_generated_package = logs_use_npm_init(log_texts) and not package_json_displayed(art)
    for rel, path in code_files(code_dir):
        if skip_generated_package and os.path.basename(rel) == "package.json":
            continue
        seen.add(rel)
        try:
            body = open(path, encoding="utf-8").read().rstrip("\n")
        except UnicodeDecodeError:
            res.fail("CODE", f"code/{rel}", "UTF-8 のテキストとして読めない")
            continue
        if body in blocks:
            matched += 1
            continue
        if rel in exception_paths:
            used.add(rel)
            continue
        res.fail("CODE", f"code/{rel}", "ファイル全文が記事のどのコードブロックにも無い")
    for rel, e in exception_paths.items():
        if rel not in seen:
            res.fail("CODE", "exceptions", f"例外のファイルが無い（古い）: {rel}")
        elif rel not in used:
            res.fail("CODE", "exceptions", f"例外のファイルは記事と一致している（古い）: {rel}")
    res.info.append(f"code files: 照合 {matched}件、例外 {len(used)}件")
    for rel in sorted(used):
        res.info.append(f"  コード例外: {rel} 理由: {exception_paths[rel]['reason']}")


def output_marker(line):
    return bool(OUTPUT_HEADER.match(line) or END_MARKER.match(line) or re.match(r"^exit:\s*\d+", line))


def commands_from_log(text):
    """run ログから実行したコマンドをすべて返す。新しい `command:`、字下げした command、
    `--- command ---`、古い `$ コマンド` の4書式を読む。出力部分に紛れ込んだ同じ形の行は読まない。"""
    lines = [x.rstrip("\r") for x in text.split("\n")]
    commands = []
    in_output = False
    legacy_separators = 0
    i = 0
    while i < len(lines):
        line = lines[i]
        if in_output:
            if END_MARKER.match(line):
                in_output = False
                continue
            i += 1
            continue
        if line.strip() == "----":
            legacy_separators += 1
            i += 1
            continue
        if OUTPUT_HEADER.match(line):
            in_output = True
            i += 1
            continue
        if line == "--- command ---":
            parts = []
            j = i + 1
            while j < len(lines) and not output_marker(lines[j]):
                parts.append(lines[j])
                j += 1
            commands.append("\n".join(parts).strip("\n"))
            i = j
            continue
        if line.startswith("command:"):
            first = line[len("command:"):].strip()
            parts = [first] if first else []
            j = i + 1
            while j < len(lines) and not output_marker(lines[j]):
                parts.append(lines[j].strip())
                j += 1
            commands.append("\n".join(parts).strip("\n"))
            i = j
            continue
        if line.startswith("$ ") and legacy_separators == 0:
            parts = [line[2:]]
            j = i + 1
            while j < len(lines) and lines[j].strip() != "----":
                parts.append(lines[j].strip())
                j += 1
            commands.append("\n".join(parts).strip("\n"))
            i = j
            continue
        i += 1
    return [c for c in commands if c]


def shell_logical_lines(text):
    lines = []
    cur = ""
    for raw in text.split("\n"):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        cur = f"{cur} {line}".strip() if cur else line
        if cur.endswith("\\") and not cur.endswith("\\\\"):
            cur = cur[:-1].rstrip()
            continue
        lines.append(cur)
        cur = ""
    if cur:
        lines.append(cur)
    return lines


def split_unquoted_operators(line):
    parts = []
    buf = []
    quote = None
    escaped = False
    i = 0
    while i < len(line):
        ch = line[i]
        if escaped:
            buf.append(ch)
            escaped = False
        elif ch == "\\":
            buf.append(ch)
            escaped = True
        elif quote:
            buf.append(ch)
            if ch == quote:
                quote = None
        elif ch in "\"'":
            buf.append(ch)
            quote = ch
        elif ch == ";" or (ch == "&" and i + 1 < len(line) and line[i + 1] == "&"):
            part = "".join(buf).strip()
            if part:
                parts.append(part)
            buf = []
            i += 1 if ch == "&" else 0
        else:
            buf.append(ch)
        i += 1
    part = "".join(buf).strip()
    if part:
        parts.append(part)
    return parts


def shell_pieces(text):
    for line in shell_logical_lines(text):
        yield from split_unquoted_operators(line)


def space_unquoted_pipes(command):
    out = []
    quote = None
    escaped = False
    i = 0
    while i < len(command):
        ch = command[i]
        if escaped:
            out.append(ch)
            escaped = False
        elif ch == "\\":
            out.append(ch)
            escaped = True
        elif quote:
            out.append(ch)
            if ch == quote:
                quote = None
        elif ch in "\"'":
            out.append(ch)
            quote = ch
        elif ch == "|" and (i == 0 or command[i - 1] != "|") and (i + 1 == len(command) or command[i + 1] != "|"):
            out.append(f" {ch} ")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def strip_env_tokens(tokens):
    tokens = list(tokens)
    while len(tokens) > 1 and ENV_ASSIGNMENT.fullmatch(tokens[0]):
        tokens = tokens[1:]
    return tokens


def shell_tokens(command):
    spaced = space_unquoted_pipes(command)
    try:
        tokens = shlex.split(spaced, posix=True)
    except ValueError:
        tokens = spaced.split()
    return tuple(strip_env_tokens(tokens))


def shell_wrapper_inner(command):
    try:
        words = shlex.split(command, posix=True)
    except ValueError:
        words = command.split()
    words = strip_env_tokens(words)
    if len(words) <= 2 or words[0] not in {"bash", "sh"} or words[1] != "-c":
        return None
    rest = words[2:]
    if len(rest) == 1:
        return rest[0]
    return shlex.join(rest)


def evidence_shell_pieces(text, depth=0):
    for piece in shell_pieces(text):
        inner = shell_wrapper_inner(piece) if depth < 4 else None
        if inner and inner.strip() and inner.strip() != piece:
            yield from evidence_shell_pieces(inner, depth + 1)
        else:
            yield piece



def check_commands(res, art, name, log_texts):
    log_commands = set()
    for text in log_texts.values():
        for command in commands_from_log(text):
            for piece in evidence_shell_pieces(command):
                tokens = shell_tokens(piece)
                if tokens:
                    log_commands.add(tokens)
    checked = 0
    skipped = 0
    for start, info, body_lines in fences_of(art):
        if info.split(" ", 1)[0] not in COMMAND_INFO:
            continue
        for piece in evidence_shell_pieces("\n".join(body_lines)):
            tokens = shell_tokens(piece)
            if not tokens:
                continue
            if tokens[0] in {"mkdir", "cd"} or tokens == ("echo", "$?"):
                skipped += 1
                continue
            checked += 1
            if tokens in log_commands:
                continue
            res.fail("COMMAND", f"{name}:{start}", f"コマンド「{piece[:90]}」が run ログの command に無い")
    res.info.append(f"commands: 照合 {checked}件、補助コマンド {skipped}件")


def check_outputs(res, root, slug, exceptions_path):
    art = os.path.join(root, ARTICLES, slug + ".md")
    run_dir = os.path.join(root, LOGS, slug, "run")
    name = slug + ".md"
    fences = fences_of(art)
    blocks = [f for f in fences if f[1] == "text"]
    for i, info, _body in fences:
        if info.lower() in OUTPUT_LIKE_INFO:
            res.fail("OUTPUT", f"{name}:{i}", f"実行結果は ```text で載せる（```{info} は照合しない）")
    exceptions = load_exceptions(exceptions_path, slug, res)
    if not os.path.isdir(run_dir):
        res.fail("OUTPUT", run_dir, "run ディレクトリが無い")
        return
    logs = sorted(f for f in os.listdir(run_dir) if f.endswith(".log"))
    if not logs:
        res.fail("OUTPUT", run_dir, "*.log が1つも無い")
        return
    log_texts = {f: open(os.path.join(run_dir, f), encoding="utf-8").read() for f in logs}
    check_code_files(res, root, slug, art, exceptions_path, log_texts)
    check_commands(res, art, name, log_texts)
    regions = []
    for f, text in log_texts.items():
        r = log_regions(text)
        if r is None:
            res.fail("OUTPUT", f"run/{f}", "出力部分の見出し（`--- stdout+stderr ---` など）が無く、書式に沿っていない")
        else:
            regions.extend(r)
    used = set()
    matched = 0
    for i, _info, body in blocks:
        block = body[:-1] if body and body[-1] == "" else body
        if any(contains_block(r, block) for r in regions):
            matched += 1
            continue
        first = body[0] if body else ""
        hit = [e for e in exceptions if e.get("first_line") == first]
        if hit:
            used.add(first)
            continue
        res.fail("OUTPUT", f"{name}:{i}", f"出力ブロック（{len(block)}行、先頭「{first[:50]}」）がどの run ログにも無い")
    for e in exceptions:
        if e.get("first_line") not in used:
            res.fail("OUTPUT", "exceptions", f"例外が記事のどのブロックにも当たらない（古い）: {e.get('first_line')}")
    res.info.append(
        f"outputs: ```text {len(blocks)}件、ログに一致 {matched}件、例外 {len(used)}件、"
        f"ログ {len(logs)}本（出力部分 {len(regions)}か所）"
    )
    for e in exceptions:
        if e.get("first_line") in used:
            res.info.append(f"  例外: 「{e['first_line'][:40]}」 理由: {e['reason']}")


def main(argv=None):
    ap = argparse.ArgumentParser(description="記事の検査（C16/C17/C25/C26/C28/C30-C32 と出力ブロックの照合）")
    ap.add_argument("slugs", nargs="*")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--only", choices=["prose", "outputs"])
    ap.add_argument("--root", default=".")
    ap.add_argument("--exceptions", default=DEFAULT_EXCEPTIONS)
    a = ap.parse_args(argv)
    slugs = list(a.slugs)
    if a.all:
        d = os.path.join(a.root, ARTICLES)
        slugs += sorted(f[:-3] for f in os.listdir(d) if f.endswith(".md"))
    if not slugs:
        ap.error("slug か --all を指定してください")
    code = 0
    for slug in slugs:
        art = os.path.join(a.root, ARTICLES, slug + ".md")
        if not os.path.isfile(art):
            print(f"== {slug}\n[ERROR] 記事が無い: {art}")
            code = max(code, 2)
            continue
        res = Result(slug)
        if a.only != "outputs":
            check_prose(res, art)
        if a.only != "prose":
            check_outputs(res, a.root, slug, a.exceptions)
        print(f"== {slug}")
        for line in res.info:
            print(f"  {line}")
        for c, w, m in res.hard:
            print(f"[FAIL {c}] {w} {m}")
        for c, w, m in res.cands:
            print(f"[候補 {c}] {w} {m}")
        counts = {}
        for c, _w, _m in res.hard:
            counts[c] = counts.get(c, 0) + 1
        ccounts = {}
        for c, _w, _m in res.cands:
            ccounts[c] = ccounts.get(c, 0) + 1
        print(f"SUMMARY {slug}: 確定 {len(res.hard)} {json.dumps(counts, ensure_ascii=False)} / 候補 {len(res.cands)} {json.dumps(ccounts, ensure_ascii=False)}")
        if res.hard:
            code = max(code, 1)
    return code


if __name__ == "__main__":
    sys.exit(main())
