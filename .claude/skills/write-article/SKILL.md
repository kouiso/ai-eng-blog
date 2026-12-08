---
name: write-article
description: ブログ記事を1本、キーワード選びから EmDash への予約公開まで通して書くときに使う。keywords/*.csv から1語を選び、docs/tech-writing-pack の guides と checklist.md に従って content/articles/<slug>.md と logs/<slug>/ を作り、公開前ゲートをすべて通ったものだけを MCP で予約公開する。公開済み記事を直すとき、取り下げるとき、まとめて動かし直すときもこのスキルを使う。
---

# write-article（記事を1本書いて公開する）

1回の実行で書く記事は1本だけです。途中のどこかで公開前ゲートに落ちたら、その記事は下書きのまま止めて、落ちた項目と理由を報告します。ゲートを緩めて先に進めることはしません。

書き方のルールの正本は `docs/tech-writing-pack/`（CC BY 4.0、出典は `NOTICE.md`）です。このスキルは pack の手順をこのリポジトリでどう回すかだけを決めていて、pack の内容を言い換えたり緩めたりはしません。迷ったら pack の原文を読みます。

## 役割分担

| 担当 | やること | やらないこと |
|---|---|---|
| 執筆するエージェント（サブエージェントでもよい） | 手順1〜9。`content/articles/<slug>.md` と `logs/<slug>/` を書くところまで | EmDash への投稿、git のコミット |
| 点検するエージェント（書いたエージェントとは別） | 手順9のあと、原稿とログを読んで `logs/<slug>/review.md` を書く（「書く AI と点検する AI」） | 原稿を自分で直すこと、自分が書いた記事の点検 |
| メインエージェント | 手順10〜11。ゲート結果と点検の結果を読み直してから MCP で予約公開し、記録を残す。コミットもここでまとめて行う。点検する AI が認めた出力の照合の例外を、記事の PR とは別の PR で `scripts/check-article-exceptions.json` に足し、入ったら記事の作業ブランチに develop を取り込み、執筆するエージェントに手順7と8のやり直しを、点検する AI に点検のし直しを頼む（手順6の4、手順9）。執筆するエージェントから原稿では直らない問題の報告を受けたら、オーナーに上げる | ゲートに落ちた記事の公開 |

原稿をリポジトリに置く理由は3つあります。サブエージェントが EmDash のコネクタを使えなくても執筆は止まりません。D1 が壊れても原稿から戻せます。何をどう書いたかを git の履歴で追えます。公開されている状態の正は EmDash、原稿と経緯の正はリポジトリです。

## 書く AI と点検する AI

記事は、書いた AI とは別の AI が点検してから公開します（オーナーの裁定 2026-11-11「Codexもclaudeも両方片方でも生成して使えるように！Codexとclaude両方あれば敵対的に使わせられたり両者の善し悪しが使えるから」）。使える道具に合わせて、次の3通りのどれかで回します。

| 使える道具 | 書く（手順1〜9） | 点検する |
|---|---|---|
| Claude だけ | Claude のサブエージェント | その記事を書いていない、新しく起こした Claude のサブエージェント |
| Codex だけ | `codex exec` の1セッション | その記事を書いていない、別の `codex exec` のセッション |
| 両方 | どちらか一方 | もう一方。記事ごとに入れ替えてよい |

- どの場合も、月額プランのログインで動かす。API キーは使わない。Claude は init メッセージの `apiKeySource` が `"none"` であること、Codex は `codex login status` の出力が ChatGPT のログインであることを確かめ、その1行を `review.md` に写す。アカウント名やメールアドレスは写さない。
- 点検する AI には、原稿、`logs/<slug>/`、このスキル、checklist を渡し、「公開してはいけない理由を探す」ように頼む。書いた AI の報告や結論は渡さない。
- ゲートの項目の読み方についての裁定は `docs/decisions/gate-readings.md` にまとめてある。書く AI と点検する AI のどちらにも、このスキルと一緒に渡す。
- 点検では、ゲートで OK とした行が本当に OK か、記事の数値と出力が `run/` のログと一致するか、出典がその断定を支えているか、利用規約についての注意書きが足されていないかを確かめる。
- 結果は `logs/<slug>/review.md` に書く。中身は、書いた道具と点検した道具（名前、バージョン、ログインの方法）、指摘の一覧（直すべきもの、任意のもの）、指摘ごとの対応。直すべき指摘が残っている記事は公開しない（ゲート G11）。
- 出力の照合の例外の候補（手順6の4で `judgments.md` に書いたもの）は、点検する AI がブロックを全部読み、候補ごとに「認める」か「退ける」かと理由を `review.md` に書く。メインエージェントは、`review.md` で認められた候補だけを例外の PR に入れる。例外を入れたあと手順7と8をやり直した記事は、点検する AI がもう一度、C08 と C38 の行と例外の当たったブロックを点検し、結果を `review.md` に足す。
- 両方を使った記事では、どちらが何を見つけたかを `review.md` に残し、道具ごとの得手不得手を比べる材料にする。
- 起動の命令は次のとおり。`<頼む文>` には、このスキルを読んで記事を1本書く（または点検する）依頼を書く。どちらも API キーの環境変数を外して、月額プランのログインで動かす。
  - Claude: 起動前に、init メッセージの `apiKeySource` が `"none"` であることを確かめる。そのうえで `env -u ANTHROPIC_API_KEY claude -p --strict-mcp-config "<頼む文>"` を実行する。
  - Codex: 起動前に、`codex login status` が ChatGPT のログインを示すことを確かめる。そのうえで `env -u OPENAI_API_KEY codex exec "<頼む文>"` を実行する。
- Codex の経路は、まだ実際に動かして確かめていない（2026-11-11 の時点でオーナーの ChatGPT のプランが解約中のため）。最初に Codex を使う記事で、`codex exec` がログインだけで動くことと、上の記録が取れることを確かめ、結果をこの節に書き足す。確かめるまでは、Claude だけの行で回す。
- 2026-11-13 に試した結果: `codex login status` は ChatGPT のログインを示したが、`codex exec` は認証の更新に失敗して動かなかった（401。ログインのし直しが要る）。Claude の経路は同じ日に、ログインだけ（`apiKeySource` が `"none"`）で下調べを書けた。

## 前提（読む順）

1. `docs/tech-writing-pack/checklist.md`（公開前ゲートの本体。下の表に全項目を写してある）
2. `docs/tech-writing-pack/guides/01-seo-for-dev-blogs.md`、`02-article-structures.md`、`09-ai-writing-manual.md`
3. 書いている途中で `03-anti-ai.md`、`04-collocation.md`、`05-technical-writing.md` を引く
4. `keywords/README.md`（CSV の置き場所と列）

pack はどれも Read ツールで読めます。`vendor/` の下に置くと、執筆に使う環境の Read 禁止ルール `Read(./**/vendor/**)` で読めなくなるので、`docs/tech-writing-pack/` から動かしません。

### ゲートの項目はガイドを読んでから判定する

公開前ゲートの各項目は、その項目が指すガイドを Read ツールで読んでから判定します。ガイドを読まずに判定した項目は、根拠が何であっても NG と数えます。lint の結果、スキルの要約、記憶、別の場所にある写しは、ガイドを読んだことの代わりになりません。

| 項目 | 判定の前に読むガイド |
|---|---|
| C01〜C04 | `guides/01-seo-for-dev-blogs.md`（C04 は記事型のテンプレートとして `guides/02-article-structures.md` も読む） |
| C05〜C08 | `guides/02-article-structures.md` |
| C09〜C19、C30〜C32 | `guides/03-anti-ai.md` |
| C20〜C24 | `guides/04-collocation.md` |
| C25〜C29 | `guides/05-technical-writing.md` |
| C33〜C36、G01 | `guides/03-anti-ai.md` の「引用（mention）と使用（use）の区別」 |
| G02 | `guides/09-ai-writing-manual.md`（§2 の機械チェック）と、DENSITY の上限の正本 `guides/08-ai-buntai-ruleset.md` |
| C37〜C39 | `guides/03-anti-ai.md`（5つの不在）と `guides/06-rewriting-prompts.md` の「使い方の流れ」4 |

- `gate.md` の冒頭に、読んだガイドのファイル名と読んだ日を書く。各行の根拠には、照らし合わせたガイドの節を書く（例「guides/05 §1 文の長さ」）。
- ガイドが読めないとき（権限、パスの誤りなど）は、その項目を NG にして止め、読めない理由を報告する。読めないまま lint や要約で OK にしない。
- 判定のために補助のスクリプトを書くときも、checklist とガイドに無い除外を入れない（例 C25 の文字数を数えるときに、インラインコードを1字に縮める、表やリストを飛ばす）。除外しないと通らない文は、除外せずに直す。
- 機械で数えられる行（C16、C17、C25、C26、C28、C30〜C32 と、記事の実行結果・掲載コード・コマンドと証跡の照合）は、共通のスクリプト `scripts/check-article.py` で数える（手順6〜8）。上の補助のスクリプトの決まりは、この共通のスクリプトにも当てはまる。記事ごとの検査スクリプトを `logs/<slug>/lint/` に別に書き起こさない。足りない検査は、記事の PR とは別の PR で `scripts/check-article.py` に足し、`test/check-article.test.ts` に試験を足す（記事の PR で物差しを変えない）。

### 読者

AI 組み込み開発、つまり「自分のアプリに LLM を組み込む開発」を学びたい人です。組み込みシステム（エッジ AI）の話は扱いません。

- メイン読者は、JS/TS か Python で何か作ったことはあるが、LLM の API はまだ触っていないか、チャットを1回作った程度の人です。英語のドキュメントしかない、記事のコードが古くて動かない、料金が怖い、学ぶ順番がわからない、の4点でつまずきます。
- サブ読者は、一度作ったものを本番に出せるレベル（評価・コスト・エラー処理）まで上げたい人です。

### 入門ステップ講座の順番

検索語は3層です。サイトの主キーワード（サイトで1つ。「生成AI API」。2026-11-14 に、ラッコキーワードのサジェスト一覧と Google トレンドの比較から決めた。無料プランなので検索数は無い）、講座のキーワード（下の6語）、記事の副キーワード（`target_query`）です。frontmatter の `main_keyword` は、講座のキーワードのどれかを入れる項目で、名前は変えません。

講座のキーワード6語が、そのまま講座の順番です。`course_step` はこの番号を使います。

| course_step | 講座のキーワード | CSV |
|---|---|---|
| 1 | LLM API | `keywords/LLM API.csv` |
| 2 | 構造化出力 | `keywords/構造化出力.csv` |
| 3 | RAG | `keywords/RAG.csv` |
| 4 | AIエージェント | `keywords/AIエージェント.csv` |
| 5 | MCPサーバー | `keywords/MCPサーバー.csv` |
| 6 | LLM 評価 | `keywords/LLM 評価.csv` |

ファイル名に空白が入るので、シェルでは必ず引用符でくくります。

### 記事の必須条件（どの記事にも入れる）

- 一次情報の URL とアクセス日を、本文に書く。frontmatter の `sources` は記事ページに出ないので、本文の末尾に出典の表（題名、URL、確認日）を置き、断定した文から番号で引く
- コピーして実行すれば動くコード。Claude が実際に動かしたもの
- 料金の目安。API を呼ぶ記事は、公式の料金ページの URL とアクセス日を添えて金額の目安を書く。API を呼ばない記事は、記事の手順のうちどこまでが無料で、どこから料金や有料のアカウントが要るか（例 Claude Code を使う操作）を出典付きで書く。実行していない操作まで「無料」と書かない
- frontmatter の `cost_estimate`（料金の目安）、`run_environment`（動かした環境）、`verified_at`（動作確認日。コードを最後に動かして、動いた日）を埋める。記事ページでは、前の2つがタイトルの下の枠に、`verified_at` が公開日の横に「動作確認日」として出る（README の「記事の任意フィールド」）
- 文体はですます調で統一する（checklist の C19・C29 を満たすため、サイト全体で揃える）
- 言語は TypeScript を基本にする（特典のサンプルアプリと揃える）

## 手順

手順1〜9は執筆するエージェントが、10〜11はメインエージェントが担当します。どの手順も、記録先のファイルに結果を書いてから次へ進みます。

### 1. キーワードを選ぶ

1. `keywords/` にある CSV をすべて読む。CSV が1つも無ければ、その時点で止めて「CSV 待ち」と報告する。ユーザーが CSV なしで書き進めるよう明示したときだけ先へ進めるが、その記事は `target_query: null`、ゲート G10 は NG、`status: draft` のままにする。CSV に無いキーワードを `target_query`、`brief.md`、`selection.md` に作って書かない。
   - CSV は2種類ある。ラッコキーワードの CSV（`keywords/<講座のキーワード>.csv`。ユーザーがラッコにログインし、書き出しと選定は Claude が行う）と、Google のサジェストを集めた CSV（`keywords/google-suggest-*.csv`。列は `suggestion,seed_query,rank,fetched_at` で、キーワードは `suggestion` の列）。選ぶ順は、先にラッコの CSV を使い、ラッコの CSV に合うキーワードが無い記事だけサジェストの CSV で選ぶ（CLAUDE.md の「どこに何を置くか」の表と同じ。`keywords/README.md` も同じ）。「合う」が何を指すかは `docs/decisions/keyword-selection.md` の「選び方」にある。ラッコの画面に出た一覧をプログラムで写し取ることはしない（ラッコの共通規約 第19条がスクレイピングとそれに類する行為を禁じている。https://rakkoid.com/terms 、2026-11-11 確認）。
   - サジェストの CSV には検索ボリュームが無い。`rank` は、その種の語を入れたときに候補が出た順番で、検索回数ではない。
2. 候補の絞り込みは次の順で行う。
   1. 既存記事と重ならないこと。`content/articles/*.md` の frontmatter（`title`、`main_keyword`、`target_query`）を全件読み、同じ検索意図に答える記事が既にある語は外す。表記ゆれ（「LLM API 使い方」と「LLM API 使い方 初心者」など）は同じ意図とみなす。
   2. コードの呼び出し口。読者に見せる LLM 呼び出しのコードは、Claude Agent SDK か `claude -p` で書けるテーマだけを選ぶ（オーナーの裁定 2026-11-11: API キーは使わず、Claude プランの月額で動かす）。Messages API（`@anthropic-ai/sdk`）の書き方が検索意図の中心にあるテーマは書かない。LLM を呼ばないテーマ（MCP サーバー、zod での検証、RAG の検索部分など）はそのまま選べる。`ANTHROPIC_API_KEY` の有無は確かめなくてよい。
   3. 講座の順番。`course_step` の小さい語を優先する。ただし上の2が優先。
   4. 人気度。CSV に検索ボリュームの列があればそれで比べる。ラッコの無料プランには無いので、無ければ Google トレンドで候補を比べ（日本、過去12か月）、同じ条件なら高い語を選ぶ。トレンドの値は比較用の 0〜100 で、検索回数ではない。小さい語は 0 になるので、0 同士は差が無いものとして扱う。公開後は Search Console の実測を優先する。guides/01 の「ビッグキーワードを避けて、具体的なロングテールを狙う」に従い、講座のキーワード単体は狙わない。
3. 選んだ理由を `logs/<slug>/selection.md` に書く（書式は「logs/<slug>/ の中身」を参照）。

### 2. 誰の何を解決するかを決める（guides/01）

- 検索意図を4タイプ（やり方・エラー・比較・概念）から1つ選ぶ。可能なら実際にそのキーワードで検索し、上位記事が何を書いているかを見て判断する。見られなかったときは、見られなかったと `brief.md` に書く。
- checklist の C01 の答えになる1行（「誰の、どんな検索に答える記事か」）を書く。
- 読み終えた人が何をできるようになるかを1行で書く（guides/02 の末尾にある方法）。
- slug を決める。英小文字・数字・ハイフンだけにする（例 `rag-search-without-api-key`）。EmDash が entry の slug に課す制約は、実装時にドキュメントで確認する。

### 3. 記事型を選ぶ（guides/02）

チュートリアル、解説、トラブル解決、比較の4つから、手順2の検索意図に合う型を選び、そのテンプレートの見出し骨格を `brief.md` に写す。トラブル解決ならエラーメッセージをそのままタイトルと見出しに入れる、比較なら比較表を入れて「結局どれか」を言い切る、のように型ごとの決まりもテンプレートの通りに守る。

### 4. 一次情報を調べる

- 公式ドキュメント、公式の料金ページ、仕様、リリースノート、GitHub のリポジトリを優先する。まとめ記事は一次情報に数えない。
- 記事の中で断定する事実（API の引数、制限値、料金、バージョン）には、1つずつ出典を付ける。出典が見つからない断定は書かない。
- 取得した URL、アクセス日、そのページで何を確かめたかを `logs/<slug>/sources.md` に書く。同じ URL とアクセス日を frontmatter の `sources` にも入れる。
- バージョンと日付は記事本文にも書く（guides/09 の §4「数値・年号は取得日とセットで書く」）。

### 5. 書く（guides/09 の文体規約）

guides/09 §1-2 の文体規約を、執筆前に自分への指示として読み込んでから書きます。書いた原稿は、この時点から `content/articles/<slug>.md` に置きます（frontmatter は途中の版で、`status: draft` のままでよい）。手順6〜8の検査はこのファイルを読み、手順9で最終版に上書きします。要点は次のとおりですが、正本は guides/09 です。

- H2 の直下には必ずリード文を置く。リードの述語と節末の締め方は節ごとに変える
- 否定対比（「AではなくB」「〜ではない。」など）は記事全体で1回まで（checklist C15 と ai-smell-lint の ⑧ に合わせる。guides/09 の「2回まで」より厳しいほうを採る）。比喩は1系統・3回まで。ダッシュは使わない（checklist C31）
- 同じ強調語・同じ転用動詞は1記事1回まで
- 具体例は検証できるものだけ。出典のない伝聞は書かない
- 太字マークアップは使わない（checklist C30）。章境界アナウンスと、冒頭の主張を結末でそのまま繰り返す締めも使わない

lint で FATAL になりやすく、技術記事で書きがちな語があります。次の語は地の文に書きません。言い換えが必要なときは括弧内の形にします。この一覧は実際に FATAL になるのを確かめた例で、FATAL になる語をすべて挙げたものではありません。一覧に無い語でも FATAL になるので、合否は必ず手順7で lint を実行して決めます。

- 「仕様書」「設計書」（⑬テンプレ比喩として FATAL）→「仕様」「仕様のページ」「設計」
- 「地図」「レシピ」「スパイス」（同上。「スパイス」は1語だけの文でも FATAL になることを確かめた）→ 具体的な名前で書く
- 「ここから」「まとめます」「整理します」「ということです。」「〜を順番に見ていきます」（⑫章境界アナウンスとして FATAL。「具体的な特徴を順番に見ていきます。」の1文だけでも FATAL になる。「設定を見ていきます。」は ②メタ発言の warn にとどまる）→ 削るか、内容で書く
- 「── 」「—」「─」と、全角コロンの直後の空白（記号NG として FATAL）→ 読点、括弧、改行に開く
- 「――」（U+2015 の二重ダッシュ）は ai-smell-lint では検出されないが、writing-lint の DENSITY「B-5 ダッシュ」に数えられ、checklist C31 にも当たる → 同じく読点、括弧、改行に開く
- 否定対比（「〜ではない。」「〜のではなく」など）は本文で2回以上あると FATAL、見出しの中なら1回でも FATAL になる

悪い例として語を引用するときは、guides/03 の「悪い例を引用するときの書き方」の3点（引用符でくくる、悪い例だと明示する、直後に直し方を置く）を守ります。

記事の構成で守ること。

- 講座の前後リンク。`prev` があれば本文の冒頭近くに前の記事へのリンクを置く。`next` があれば末尾近くに次の記事へのリンクを置く。リンク先は公開済みか、この記事より前の日時で予約済みの記事に限る（リンク切れを出さない）。
- 関連記事への内部リンク。既存の記事（公開済みか、この記事より前に予約済みのもの）が3本以上あるときは、内容が関係する記事への内部リンクを本文中に1本以上入れる（guides/01 §5）。3本未満で入れられないときは、その事実を `gate.md` に書く。
- 末尾の表記。本文の最後の段落を次の形にする。日付は書いた時点でコードを動かして、動いた日（`verified_at` の最初の値と同じ）。公開後に動かし直しても、本文の日付は変えない（「公開後に直す、取り下げる」）。

```
AI 支援で執筆しました。コードは YYYY-MM-DD に実際に実行して確認しています。
```

### 6. コードを実際に動かす

checklist の C08「コードはコピペで動く形（import・前提を省略していない／実行結果を示した）」と C38「コードを実際に動かして確認した」を満たすための手順です。省略できません。

1. 記事に載せるコードを、記事に書いた形のまま `logs/<slug>/code/` に置く。記事のコードと1文字でも違うものを動かしたら確認したことにならない。依存パッケージはバージョンを固定する（`package.json` に `^` を付けない）。
2. 記事に書いた手順どおりのコマンドで実行する。インストールから実行まで、記事の読者が打つコマンドと同じものを打つ。
3. 実行の記録を `logs/<slug>/run/` に残す。1回の実行で1ファイル（`01.log`、`02.log` …）。中身は、実行日時、実行したコマンド、`node -v` などのランタイムのバージョン、終了コード、標準出力と標準エラー。
   - 出力の前に `--- stdout+stderr ---` の見出しの行を、出力の後に `--- exit=<終了コード>` の行を置く。`scripts/check-article.py` はこの2行の間を出力として読む。
   - 見出しの行は、語の前後を `-` 3〜5個で囲み、`-` と語のあいだに空白を1つずつ挟む。語には `stdout`、`stderr`、`output` のどれかを含める。`---stdout+stderr---`、`--- stdout+stderr`（後ろの `-` が無い）、`---exit=0`（空白が無い）は読めない。
   - この形でないログがあると、手順6の4の照合はそのログで落ちる。例外は、スクリプトが読める古い書式（`$ コマンド` の行と、`----` だけの行2本で出力を囲んだもの）だけ。
4. 記事に載せる実行結果は、このログからそのまま写す。手で整えた出力を載せない。
   - 実行結果は ```text のフェンス（情報文字列の最初の語が `text`。~~~text や字下げしたものも同じ）で載せる。照合するのはこのブロックだけ。```console、```output、```shell-session などはスクリプトが `[FAIL OUTPUT] … 実行結果は ```text で載せる` で落とすが、```json や言語の無い ``` に載せた実行結果は照合されずに通ってしまうので、手順8で読んで確かめる。
   - 写したあと、`python3 scripts/check-article.py --only outputs <slug>` で、記事の ```text のブロックがログの出力に1字も違わず載っているか、掲載コードとコマンドが `code/` と `run/` の証跡にあるかを確かめ、`[FAIL OUTPUT]` `[FAIL CODE]` `[FAIL COMMAND]` が0件になるまで原稿を直す（記録は手順7の `check-article.txt` に残す）。
   - `run/` のログは証跡なので、合わせるために手で直さない（#81）。ログと合わない出力は、ログから写し直すか、コードを動かし直して新しいログを足す。
   - `run/` の既存のログが3の形でなく `[FAIL OUTPUT] run/<ファイル>` が出たときは、ログを直さず、そこで止めてメインエージェントに報告する（スクリプトはすべてのログを読むので、新しいログを足しても消えない）。メインエージェントは扱いをオーナーに上げる。
   - 実行の出力ではないブロック（ファイルの木、式、書き方の見本、悪い例や断片と明記したコード）だけは、例外にしてよい。`$` から始まる実行の写し、実行結果として見せるもの、読者が写して動かすコードは例外にしない（`docs/decisions/gate-readings.md` の7）。
   - 書く AI は、例外にしたいブロックの行番号、先頭の行、理由を `logs/<slug>/lint/judgments.md` に書くところまでを行う。例外はブロックの先頭の1行だけで当たり、同じ先頭の行で始まる別のブロックにも当たる。点検する AI が `review.md` で認めたものだけを、メインエージェントが記事の PR とは別の PR で `scripts/check-article-exceptions.json` に足す（記事の PR で物差しを変えないため。例外の PR は1本ずつ順に入れる）。
   - 例外の候補にしたブロックの `[FAIL OUTPUT]` は、その PR が develop に入るまで残る。そのあいだ C08 と C38 は NG のままで、記事は `status: draft` で止まる（手順9）。
5. API キーやトークンは、ログにも記事にも絶対に残さない。出力に混ざったら `***` に置き換えてから保存する。このリポジトリは public です。
6. Messages API（`@anthropic-ai/sdk`）を呼ぶ記事は書かない。API キーは使わない（オーナーの裁定 2026-11-11）。読者に見せる LLM 呼び出しのコードは Claude Agent SDK か `claude -p` にして、下の「Claude プランで動かす記事（Agent SDK、claude -p）」に従って動かす。このセッションの内部の認証情報（ログインのトークン）を取り出したり、Messages API のサンプルコードに流用したりすることは不正利用になるので、回避策として使わない。
7. 記事のコードの `package-lock.json` はコミットしない。`code/` には記事のコードと、版を固定した `package.json` を置く。`package-lock.json` は置かない。読者と同じように入れ直して動かす（ロックファイルを残したまま動かすと、読者が入れる版と違うものを確かめたことになる）。そのとき解決した版（`npm ls` の出力など）は `run/` のログに残す。
8. 権限、ネットワーク、インストールの制限などで実行そのものができなかったときも、同じく下書きで止める。実行できなかった事実とエラーを `run/` に残す。

### 7. lint を2本と共通の検査を回す

リポジトリのルートで実行します。出力と終了コードを `logs/<slug>/lint/` に保存します。保存先のディレクトリが無いとリダイレクトが失敗して lint が走らないので、最初に作ります。

```bash
mkdir -p logs/<slug>/lint

python3 docs/tech-writing-pack/scripts/ai-smell-lint.py content/articles/<slug>.md \
  > logs/<slug>/lint/ai-smell.txt 2>&1; echo "exit=$?" >> logs/<slug>/lint/ai-smell.txt

python3 docs/tech-writing-pack/scripts/writing-lint.py content/articles/<slug>.md --type article --register standard \
  > logs/<slug>/lint/writing-lint.txt 2>&1; echo "exit=$?" >> logs/<slug>/lint/writing-lint.txt

python3 scripts/check-article.py <slug> \
  > logs/<slug>/lint/check-article.txt 2>&1; echo "exit=$?" >> logs/<slug>/lint/check-article.txt
```

3つ目の `scripts/check-article.py` は、pack の2本では数えない checklist の行を、全記事で同じ物差しで数える共通のスクリプトです（#42）。実行はせず、LLM も呼びません。コードブロックは CommonMark のパーサーで取り出すので、リポジトリのルートで `npm ci` を流してから使います。出力の読み方は次のとおりです。

| 出力 | 意味 | 扱い |
|---|---|---|
| `[FAIL C17]` `[FAIL C25]` `[FAIL C30]` `[FAIL C31]` `[FAIL C32]` `[FAIL OUTPUT]` `[FAIL CODE]` `[FAIL COMMAND]` | 確定の検査に落ちた（終了コード 1） | 0件になるまで原稿を直す。C25 と C17 の数え方は `docs/decisions/gate-readings.md` の3と4。`[FAIL OUTPUT]` のうち、`run/<ファイル>`（ログの形）、`exceptions`（例外の書き方の誤りか、どのブロックにも当たらない古い例外）の行は原稿では直らないので、止めてメインエージェントに報告する |
| `[候補 C16]` `[候補 C26]` `[候補 C28]` | 機械では決められない候補（終了コードには入らない） | 1件ずつ読んで判断し、`judgments.md` に書く |
| `C25 で数えなかった URL だけの値（表のセル、frontmatter の値。全体が URL 1つ）: N件` と、その下に字下げした `[SKIP C25-URL]` | 表のセル1つか frontmatter の値1つが丸ごと URL 1つなので、C25 で数えなかった値の件数。`[SKIP C25-URL]` の行は、そのうち60字を超えるものだけを並べる | `N件` の数を `gate.md` の C25 の根拠に写す（`[SKIP C25-URL]` の行数は件数ではない） |
| 末尾の `SUMMARY <slug>: 確定 n … / 候補 m …` | 確定と候補の件数 | 確定が 0 で、`exit=0` であること |

終了コードは、0 が確定の検査がすべて通った、1 が確定の検査に1件以上落ちた、2 が使い方の誤りか記事ファイルが無い、です。スクリプトは補助で、見落としもあります。C17 は、スクリプトが0件でも読んで連続があれば満たしていません（`docs/decisions/gate-readings.md` の4）。

pack の2本（`ai-smell-lint.py` と `writing-lint.py`）について、スクリプトのソースから読み取れる判定の仕組みは次のとおりです。

| スクリプト | 合格の条件（このゲートでの扱い） | 出力の読み方 |
|---|---|---|
| `ai-smell-lint.py` | 終了コード 0、かつ `🚨FATAL` が0件。加えて、下の「frontmatter の扱い」で FATAL に当たるものが0件 | `🚨FATAL` と `⚠️warn` は地の文での使用（use）、`📎mention` は引用符の中か「悪い例」などのマーカーがある行での検出。判定は `  --- 判定:` で始まる行に出る。この行は末尾から6行目で、後ろに `※` の注記4行と、スキルのコマンドが足す `exit=` の行が続く。合否は `exit=` の値と、判定行の中身の両方で読む。終了コード 1 は FATAL あり、2 はファイルが読めない |
| `writing-lint.py` | 終了コード 0、かつ判定行が `### 判定: FATAL 0 / DENSITY超過 0 / SHOULD n` の形で、FATAL と DENSITY超過がどちらも 0 | 出力は `### FATAL` `### DENSITY` `### SHOULD` `### INFO(要人間確認)` の節と、末尾から3行目の判定行（後ろに `→` の1行と `exit=` の行）。原稿に転用動詞（「テストが落ちる」「CIを回す」の落ちる系・回す系など）があるときだけ、DENSITY と SHOULD の間に `### WATCH（転用動詞・参考カウント: …）` の節も出る。無いときは節ごと出ない。FATAL があると終了コード 1。DENSITY 超過（`[🔴超過]` の行）はスクリプト上は終了コード 0 のまま「書き手の判断」になるが、このゲートでは pack の README と guides/09 §2 の「上限まで間引く」に従い、0 になるまで間引く。`SHOULD`、`WATCH`、`INFO(要人間確認)` は違反ではなく判定行にも数えられないが、1件ずつ判断して記録する |

両スクリプトとも frontmatter を含めたファイル全体を読みます（コードフェンスの中は対象外。`ai-smell-lint.py` はインラインコードも対象外）。下の「記事の frontmatter」の例にある `#` のコメントは説明用なので、原稿には写しません。コメントも lint の対象になり、常体のコメント（例「手順10で入れる」）が writing-lint の DENSITY「B-10 文体混在」の超過として出ることを確かめています。

frontmatter の扱い。`ai-smell-lint.py` は ASCII のダブルクオート `"` と鉤括弧「」の中を引用とみなし、そこで見つけた語を `📎mention` にして FATAL の判定から外します。frontmatter の値（`title`、`description`、`sources` の `title`）は `"` でくくるので、そこに FATAL の語があっても終了コードは 0 のままです（くくらなければ use として FATAL になります）。そこで次のように扱います。

1. frontmatter の範囲（1行目の `---` から次の `---` まで）の行番号を確かめる。
2. `ai-smell.txt` で、その範囲の行に出た `📎mention` を探す。出力の件数が表示された行数より多い症状は、下の「警告の扱い」の2つ目のとおり `grep -n` で残りを洗い出し、frontmatter の範囲に入るものを拾う。`--strict` を付けると mention も判定に入るが、本文で悪い例を引用しただけでも終了コードが 1 になるので、このゲートの合否には使わない。
3. frontmatter の行に出た `📎mention` は use として扱う。⑫章境界アナウンス、⑬テンプレ比喩、記号NG は1件で、⑧否定対比構文は本文の use と合わせて2件で FATAL とみなし、G01 と C33 の不合格として直すまで先へ進まない。
4. この扱いをしたことと、frontmatter の行で出た検出の一覧を `judgments.md` に書く。

writing-lint.py の FATAL のうち個人名の検出は、スクリプトの `PERSONAL_NAMES` が空のリストなので、実際には何も検出しません。pack（`docs/tech-writing-pack/`）は書き換えないので、guides/09 §1-1 の禁止事項「個人名なし」は別に確かめます。ユーザーの名前、アカウント名、関係者の名前を1つずつ `grep -n` で原稿にかけ、0件であることを確かめ、かけた語の種類（名前そのものではなく「ユーザーの GitHub アカウント名」のような書き方）と結果を、`gate.md` の G09 の行に秘密情報の確認と並べて書きます。

警告の扱い。

- `ai-smell-lint.py` の `⚠️warn` と `📎mention`、`writing-lint.py` の `SHOULD`、`WATCH`（出たときだけ）、`INFO(要人間確認)`（と、超過したときの DENSITY）は、1件ずつ `logs/<slug>/lint/judgments.md` に書く。書く内容は、行番号、検出された語、use か mention か、直したか残したか、残した理由。`WATCH` は「転用か、実体のある用法か」を判断し、転用なら具体的な動作に書き直す（例「テストが落ちる」→「テストが失敗する」）。
- 両スクリプトは、症状やカウンタごとに先頭の数件しか行番号を出さない（`ai-smell-lint.py` は1症状5件まで、`writing-lint.py` は SHOULD が12件、DENSITY が1カウンタ4件、WATCH が1動詞5件まで。INFO は9件まで全部出ることを確かめている）。出力にある件数（例「7件(use)」「SHOULD: 15件」）が表示された行数より多いときは、検出語で原稿を `grep -n` して残りの行番号を自分で洗い出し、全件を judgments.md に書く。スクリプトは書き換えない。
- `📎mention` と出ても地の文で使っていれば直す。悪い例の引用なのに `🚨FATAL`（use）と判定されたときは、guides/03「悪い例を引用するときの書き方」の3点に合わせて書き直し、lint が `📎mention` と判定する形にする。checklist の C35 は「引用なら合格」としているが、このゲートは C33「FATALがゼロ」も同時に求めるので、終了コード 0 になるまで書き直す。判断の経緯は judgments.md に書く。
- 直したら3つとも回し直し、最後の実行結果で上書きする。

### 8. checklist.md を1項目ずつ確かめる

下の「公開前ゲート」の表を `logs/<slug>/gate.md` に写し、全行の判定と根拠を埋めます。根拠は「どのファイルの何行目を見たか」「どのログのどの出力か」のように、後から人が確かめられる形で書きます。「問題なし」だけの行は不合格とみなします。

`gate.md` の最後には「## 機械で読む合否」の節を置き、表と追記で決まった今の G01〜G11 の判定を `gate: G01=OK G02=OK … G11=未判定` の1行で書きます。判定は OK・NG・未判定 の3つで、「OK（注記あり）」は OK と書きます。表や追記で判定を変えたときは、同じ commit でこの行も直します（表に G の行がある項目は、最後の行の判定とこの行が違うと一覧のコマンドが落ちます）。G11 は、点検する AI が `review.md` に判定を書くときに、この行も同じ判定に直します。全記事の合否は `npm run gate:list`（`scripts/gate-list.py`）で一覧にできます（合否の欄は 合格・不合格（NG がある）・未判定あり（NG は無いが未判定がある）の3つです）。

次の行は、手順7の `lint/check-article.txt` を根拠の1つにします。どの行も、指すガイドを読んでから判定する決まり（「ゲートの項目はガイドを読んでから判定する」）は変わりません。

| 行 | `check-article.txt` の読み方 |
|---|---|
| C17、C25、C30、C31、C32 | その行の `[FAIL …]` が0件なら、読んで判定する材料がそろう。1件でもあれば NG |
| C08、C38 | `[FAIL OUTPUT]` が0件で、使った例外があれば `例外:` の行の理由を根拠に写す。1件でもあれば NG。原稿のコードブロックを全部読み、実行結果を載せたブロックを数える。実行結果がすべて ```text で載っていること（ほかの言語のフェンスにあれば NG）と、`ログに一致 M件` の M がその数以上であること（ファイルの木などの実行結果でないブロックもログに一致すれば M に入る。例外で通したブロックは M に入らない）を確かめ、数を根拠に書く。M が少なければ、照合されていない実行結果があるので NG。例外はブロックの先頭の1行だけで当てていて、出力に行番号は出ない。例外の `first_line` で原稿を検索し、当たったブロックは全部の行を読んで、実行の出力ではないことを確かめてから根拠にする |
| C16、C26、C28 | `[候補 …]` を1件ずつ読み、`judgments.md` に書いた判断を根拠にする。候補が0件でも、読んで判定する |

### 9. 原稿を書き出す

`content/articles/<slug>.md` を frontmatter と本文の最終版で上書きします（書式は「記事の frontmatter」を参照）。最終版を書いたら、その版で手順7と8をやり直します（途中の版で通っても、最終版で足した文や直した本文は検査を通っていないため）。最終版でゲートを全部通ったら `status: ready`、1つでも落ちたら `status: draft` にして、執筆するエージェントの仕事はここで終わりです。報告には slug、`status`、落ちた項目を入れます。出力の照合の例外を待っているだけで落ちた記事は、報告に例外の候補（`judgments.md` の行）も入れます。例外の PR が develop に入ったら、メインエージェントが記事の作業ブランチに develop を取り込みます。その作業ツリーで、執筆するエージェントが手順7と8をやり直し、通ればここで `status: ready` にします。そのあと点検する AI が点検し直します（「書く AI と点検する AI」）。

### 10. 予約公開する（メインエージェント）

公開は `content/plan.md` の「公開の順番」の表の上から1本ずつ行う。表の1番（`claude-p-script-first-call`）がパイロットで、手順11を終えるまで2番以降は予約しない。

1. `logs/<slug>/gate.md` と lint の出力を読み直す。`status: ready` 以外は投稿しない。
   - 予約の前に、ローカルの下書きで描画を確かめる。`npm run build` のあと、新しいスクラッチのフォルダを渡して `npx wrangler dev --local --port 8787 --persist-to <新しいスクラッチ> --var EMDASH_SITE_URL:http://localhost:8787` を起動し、そのローカル DB に管理者とローカル専用のトークンを作る（`--persist-to` を省くと既定の `.wrangler/state` に確かめ用の記事が公開されるので、必ず別のフォルダにする）（`docs/verification/local-mcp.md` の「予約の前の描画の確認」）。
   - `EMDASH_TOKEN=<ローカル専用のトークン> node scripts/render-check.mjs <slug>` を流す。原稿をローカル DB に作って描画を読み、表の数、表のセルのコードとリンク、URL だけのセルのリンク、Markdown の記号の残りを原稿と比べる。`[FAIL]` が出た記事は予約しない。原稿を回避のために書き換えず、原因を issue に書いて止める（#64）。
   - 続けて `node scripts/wrap-check.mjs <slug>` を流す。幅 1440px と 390px のブラウザで、表の番号・日付のセルと文の中の日付・数字の並びが1行か、ページが横にはみ出していないか、表が横に切れていないかを測る（#9、#75。初めての環境では `npx playwright install chromium`）。`[FAIL]` が出た記事は予約しない。
   - 2つの結果の行（`[OK] <slug>: 表 …` と `[OK] <slug> @1440: …`、`@390`）を `publish.md` に写す。トークンとローカル DB は本番に使わず、終わったら wrangler を止めてスクラッチのフォルダごと消す。
2. 公開日を決める。1日1本。`content/articles/*.md` の `publish_at` で最も遅い日の翌日と、今日の翌日の、遅いほうにする。時刻は毎日同じにし、最初の記事で決めた時刻を README に書いて以後それに揃える。
3. EmDash の MCP（`/_emdash/api/mcp`、OAuth 2.1）で `posts` に記事を作り、予約公開にする。`posts` コレクションは `seed/seed.json` で `drafts`、`revisions`、`preview`、`scheduling` を持っていて、予約公開の実行は Worker の scheduled handler と毎分の cron（`wrangler.jsonc`）が担う。作成は `content_create`（`collection:"posts"`、`slug`、`data:{title, excerpt, content, cost_estimate, run_environment, verified_at}`。既定で draft になる。`content` には Markdown の文字列をそのまま渡せば Portable Text に変換される。EmDash 1.5.0 で確かめた変換（2026-11-14、原稿30本）: GFM のパイプの表は `table` のブロックになる、セルの中のインラインコードは `<code>` で出る、文字にインラインコードを含むリンクが出る、語の途中の `_` は斜体にならず文字のまま、1つの改行はソフトな改行になる、表のセルの中の裸の URL は Portable Text ではリンクにならず、記事ページを描画するときにリンクにする（#76）。1.4.0 以前は表が変換されず、`_` が斜体になる）、予約は `content_get` で `_rev` を取ってから `content_schedule`（未来の ISO 8601。`+09:00` 付きでよい）で行う。`content_publish` は予約を消してすぐ公開するので、予約した記事には使わない。返った ULID の `id` を `publish.md` に記録する。根拠はローカルでの検証記録 `docs/verification/local-mcp.md`（2026-10-31。1.5.0 での再確認は 2026-11-14）。予約時刻を過ぎた記事は Cron Trigger で scheduled handler が動いた時点で公開される。本番の Cron が実際に動くことは、deploy 後に確かめる。
   - タグは、`content_create` より先に term を揃えてから渡す。frontmatter の `tags` は `tag` タクソノミーの term の slug に直し、`taxonomies:{tag:[<slug>, …]}` で渡す。まず `taxonomy_list_terms`（`taxonomy:"tag"`）で既存の term を読み、`label` がタグと同じ term の `slug` を使う。無いタグは `taxonomy_create_term`（`taxonomy:"tag"`、`label` はタグそのまま、`slug` は英小文字・数字・ハイフン）で先に作る。無い slug を渡すと、`content_create` は `isError:true`、`[VALIDATION_ERROR] Unknown taxonomy term` を返すのに、下書きはもうできている。EmDash 1.4.0 は記事を書いたあとで term を引き（この挙動は 1.4.0 で確かめたもので、1.5.0 では未確認。1.5.0 で確かめたのは既存の term を渡す場合だけ）、D1 ではトランザクションが効かないので、記事の行が残る（`docs/verification/local-mcp.md` の #22〜#28）。
   - `content_create` が `isError:true` を返したら、作り直す前に `content_get`（`id` に slug）を呼ぶ。`[NOT_FOUND]` なら原因を直して作り直す。下書きが返ったら作り直さない（同じ slug は `[SLUG_CONFLICT]` になる）。その ULID を `publish.md` に記録し、足りなかった分を `content_get` → `content_update`（`_rev` と `taxonomies` など）で足す。
4. MCP で予約公開ができなかったときは、記事を下書きとして投稿しておき、Claude Code の scheduled task で毎日1本ずつ公開する。scheduled task のプロンプトには「`publish_at` が今日の記事を1本だけ公開し、`publish.md` に記録する」と書く。
5. 投稿したら frontmatter の `status` を `scheduled` に、`publish_at` を予約日時に更新し、`logs/<slug>/publish.md` に記録する。
6. この記事の `prev` に当たる記事の `next` が空なら、その記事を手順「公開後に直す」で更新して、この記事へのリンクを足す。

### 11. 1本目（パイロット）のあと

`content/articles/` に `status: scheduled` か `published` の記事が無い状態で書いた1本目は、パイロットです。予約公開まで通したら、ゲートの結果と気になった点をユーザーに報告し、返事があるまで2本目に進みません。

## Claude プランで動かす記事（Agent SDK、claude -p）

読者に見せるコードが Claude Agent SDK（`@anthropic-ai/claude-agent-sdk`）か `claude -p` の記事は、オーナー自身の Claude プランでログインした Claude Code で動かして検証してよい。オーナーが自分で使う範囲の利用で、次の2つのページの条件の内側にある（どちらも 2026-11-10 確認）。

- https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan （Claude プランでログインしていれば、Agent SDK と `claude -p` の利用はプランの利用枠から引かれる）
- https://code.claude.com/docs/en/legal-and-compliance の「Usage policy」（プランの利用枠は Claude Code と Agent SDK の個人の通常利用が前提。他の開発者が自分のアプリに claude.ai のログインを組み込むこと、利用者に代わって Free・Pro・Max・Ultra のプランの認証情報で通信を中継すること、claude.ai の認証情報やセッショントークンを集めたり保存したりすることは禁止。Agent SDK を使って製品やサービスを作る開発者は API キーで認証する）

守ること。

1. 読者に見せる LLM 呼び出しのコードは、Agent SDK か `claude -p` にする。Messages API（`@anthropic-ai/sdk`）の書き方を見せる記事は書かない。API キーは費用の面から使わない（オーナーの裁定 2026-11-11。費用を月額のプランの範囲に収めるため）。検索意図が API の機能（構造化出力、ストリーミング、認証エラーなど）にある場合も、Agent SDK か `claude -p` で同じ問いに答えられる形に書く。どの記事がどれかは `content/plan.md` の「キー不要」の列。
2. 本文に、利用規約や利用条件についての注意書きを足さない（オーナーの裁定 2026-11-11。余計な文を足さないため）。「個人で試す用途に限る」「ほかの人に使わせるなら API キーで認証する」「Claude Console でキーを発行する」のような文は書かない。
3. 料金は、プランの利用枠から引かれることを書く。SDK の `total_cost_usd` は定価で換算した見積もりで、プランで動かしたときの請求額ではない（型定義のコメントに「An estimate, not a billing statement」とある）。`cost_estimate` もこれに合わせる。
4. `run/` のログには、SDK の init メッセージの `apiKeySource`（`"none"` なら API キーを使っていない）と、Agent SDK と Claude Code のバージョンを残す。ログイン中のアカウント名、メールアドレス、セッションの ID、認証情報はログにも記事にも残さない。
5. 認証情報は Claude Code のログインに任せる。このセッションの内部の認証情報やトークンを取り出してコードに渡したり、`@anthropic-ai/sdk` から使ったりしない。
6. claude.ai のコネクタを読み込ませない。Agent SDK の `query()` には `strictMcpConfig: true` を、`claude -p` には `--strict-mcp-config` を必ず付ける。付けないと、ログイン中のアカウントのコネクタのツールが数百個読み込まれ、入力トークンが大きく増える（`tools: []` では外れない。2026-11-11 にこの環境で確かめた）。`settings.disableClaudeAiConnectors` など別の書き方は使わず、この2つに揃える。理由を書くなら、設定の横に短いコードコメントで1行だけにする。本文に段落を足して説明しない。

2026-11-10 にこの環境で確かめた挙動（Agent SDK 0.3.322、Claude Code 2.1.322）は `content/plan.md` の「プラン（Agent SDK、claude -p）の判定基準」にある。

## 公開前ゲート

ひとつでも落ちたら、その記事は下書きで止めて報告します。

### A. このリポジトリで足しているゲート

| # | 条件 | 確かめ方と記録先 |
|---|---|---|
| G01 | `ai-smell-lint.py` の FATAL が0件。frontmatter の行（`title`、`description`、`sources` の `title`）で出た `📎mention` は use として扱い、FATAL に当たる種類なら不合格（手順7の「frontmatter の扱い」）。warn は1件ずつ判断し、use か mention かを記録した | `lint/ai-smell.txt`、`lint/judgments.md` |
| G02 | `writing-lint.py` の判定行が `### 判定: FATAL 0 / DENSITY超過 0 / SHOULD n` の形で、FATAL と DENSITY超過がどちらも 0。SHOULD、WATCH（出たときだけ）、INFO(要人間確認) は1件ずつ判断を記録した。この FATAL 0 では個人名を検出できない（`PERSONAL_NAMES` が空）ので、個人名は G09 で確かめる | `lint/writing-lint.txt`、`lint/judgments.md` |
| G03 | 下の B の全項目を満たす | `gate.md` |
| G04 | 記事のコードを記事の形のまま実際に動かし、ログがある。Agent SDK や `claude -p` の記事は、オーナーの Claude プランで動かしたログがあれば合格（「Claude プランで動かす記事」）。Messages API を呼ぶコードの記事は書かない | `code/`、`run/` |
| G05 | 断定した事実すべてに一次情報の出典（URL とアクセス日）があり、それが本文に出ている（frontmatter の `sources` だけでは不合格）。料金の目安がある（API を呼ぶ記事は出典付きの金額、呼ばない記事は無料の範囲と、有料になる操作）。frontmatter の `cost_estimate`、`run_environment`、`verified_at` が埋まっていて、`run_environment` と `verified_at` が `run/` のログと一致する。公開後に動かし直して通ったときは、根拠をその回の実行ログに向ける（日付と版の更新は「公開後に直す、取り下げる」） | 原稿の出典の表、`sources.md`、frontmatter |
| G06 | 既存記事と検索意図が重ならない | `selection.md` |
| G07 | 講座の前後リンク（`prev`、`next` のうち存在するもの）と、既存記事が3本以上なら関連記事への内部リンクが本文にある。リンク先は公開済みか先に予約済み | `gate.md` にリンク先の slug を列挙 |
| G08 | 本文の最後の段落が「AI 支援で執筆」を含む決まった表記になっている | 原稿の末尾 |
| G09 | 原稿、ログ、frontmatter に秘密情報（API キー、トークン、パスワード）が無い。原稿に個人名（ユーザーや関係者の名前）が無い | `gate.md` に確かめ方を書く。個人名は手順7のとおり `grep -n` で0件を確かめる |
| G10 | `target_query` が `keywords/*.csv` のどれかの行のキーワードと1文字も違わない。CSV が無いとき、`target_query` が null のとき、CSV に無い値のときは不合格（「CSV 待ち」）。値を作って合格にしない | `selection.md` に読んだ CSV のファイル名と、一致した行があることを書く（行や数値は写さない） |

G11 は、書いたエージェントの仕事が終わったあとに、点検するエージェントが判定します。

| # | 条件 | 確かめ方と記録先 |
|---|---|---|
| G11 | 書いた AI とは別の AI が点検し、直すべき指摘が0件になっている。書いた道具と点検した道具が、名前、バージョン、ログインの方法つきで記録されている | `review.md` |

### B. checklist.md の全項目（原文のまま）

`docs/tech-writing-pack/checklist.md` の項目を、文言を変えずに全部写しています。区分の列は checklist の見出しそのままです。C33 のコマンドは pack のディレクトリから見たパスなので、このリポジトリでは手順7のコマンドで実行します。C39 は checklist 自身が「（任意）」としている項目なので、入れたかどうかを記録します。C37 の「実体験・判断・動作確認」は、Claude が実際に動かした結果（`run/` のログ）と、その結果から下した判断で満たし、どれを根拠にしたかを `gate.md` に書きます。満たせなければ下書きで止めます。

`gate.md` には、この表に「判定（OK / NG / 任意・なし）」と「根拠」の2列を足して写します。

| # | 区分 | 項目 |
|---|---|---|
| C01 | 設計（→ 01-seo-for-dev-blogs.md） | 「誰の、どんな検索に答える記事か」が1行で言える |
| C02 | 設計（→ 01-seo-for-dev-blogs.md） | タイトルにキーワードが含まれ、具体的（「徹底解説」「完全ガイド」を使っていない） |
| C03 | 設計（→ 01-seo-for-dev-blogs.md） | リード文の3行で「何が解決するか」が伝わる |
| C04 | 設計（→ 01-seo-for-dev-blogs.md） | 検索意図のタイプ（やり方/エラー/比較/概念）に構成が合っている |
| C05 | 構成（→ 02-article-structures.md） | 結論先行になっている（答え → 理由 → 詳細） |
| C06 | 構成（→ 02-article-structures.md） | 1見出し1トピック。見出しを読むだけで流れがわかる |
| C07 | 構成（→ 02-article-structures.md） | 見出しが「作業の実況」でなく「内容」で書かれている |
| C08 | 構成（→ 02-article-structures.md） | コードはコピペで動く形（import・前提を省略していない／実行結果を示した） |
| C09 | AI臭（→ 03-anti-ai.md） | 書き手の態度が感じられる（全部同じ温度になっていない） |
| C10 | AI臭（→ 03-anti-ai.md） | 各セクションに言い切りの文が最低1つある |
| C11 | AI臭（→ 03-anti-ai.md） | ヘッジ（〜でしょう/かもしれません）が過剰でない |
| C12 | AI臭（→ 03-anti-ai.md） | メタ発言（〜を解説します/見ていきましょう）を削った |
| C13 | AI臭（→ 03-anti-ai.md） | 章境界アナウンス（ここから〜/ここまで〜してきました/次は〜）が無い |
| C14 | AI臭（→ 03-anti-ai.md） | テンプレ比喩（地図/土台/車の両輪/潤滑油/スパイス…）を使っていない |
| C15 | AI臭（→ 03-anti-ai.md） | 「〜じゃない。〜だ。」の対比構文が1記事に2回以上出ていない |
| C16 | AI臭（→ 03-anti-ai.md） | 文長に緩急がある（短文と長文が混ざっている） |
| C17 | AI臭（→ 03-anti-ai.md） | 同じ語尾が3回以上連続していない |
| C18 | AI臭（→ 03-anti-ai.md） | 一文を短くしすぎて主語・目的語を削っていない（ブツ切り回避） |
| C19 | AI臭（→ 03-anti-ai.md） | ですます/である調が統一されている（常体落ちが無い） |
| C20 | コロケーション（→ 04-collocation.md） | 「課題・問題・エラー・目標・効果」に付く動詞が正しい |
| C21 | コロケーション（→ 04-collocation.md） | 漢語サ変動詞の助詞（が/を）が合っている（速度が向上する／速度を向上させる） |
| C22 | コロケーション（→ 04-collocation.md） | 形容詞と名詞が合っている（理解は深い、精度は高い） |
| C23 | コロケーション（→ 04-collocation.md） | 重言が無い（まず最初に／throwを投げる／約〜程度） |
| C24 | コロケーション（→ 04-collocation.md） | 翻訳調が無い（影響を作る → 影響を与える） |
| C25 | 正確さ（→ 05-technical-writing.md） | 60字超の長文を分割した |
| C26 | 正確さ（→ 05-technical-writing.md） | 用語が記事全体で統一されている |
| C27 | 正確さ（→ 05-technical-writing.md） | 数量・期間が具体的な数値（早めに → 1週間以内に） |
| C28 | 正確さ（→ 05-technical-writing.md） | AND/ORが明確（「AやB」で曖昧にしていない） |
| C29 | 正確さ（→ 05-technical-writing.md） | ですます/である調が混在していない |
| C30 | 記号（→ 03-anti-ai.md） | `**太字**` のアスタリスク残りが無い（コードブロック外） |
| C31 | 記号（→ 03-anti-ai.md） | `—`（em-dash）`──`（罫線）を使っていない |
| C32 | 記号（→ 03-anti-ai.md） | `：`+半角スペース、`／`での概念並列を使っていない |
| C33 | 機械チェック | `python3 scripts/ai-smell-lint.py 記事.md` を実行し、FATALがゼロ |
| C34 | 機械チェック | warnは目視で要否を判断した |
| C35 | 機械チェック | FATAL/warnが「自分が使っている(use)」か「悪い例の引用(📎mention)」かを確認した（引用なら合格） |
| C36 | 機械チェック | 悪い例を引用したときは、引用符でくくり・悪い例と明示し・直後に直し方を置いた |
| C37 | 最後の一押し（人間にしかできない） | 自分の実体験・判断・動作確認した結果が入っている |
| C38 | 最後の一押し（人間にしかできない） | コードを実際に動かして確認した |
| C39 | 最後の一押し（人間にしかできない） | 「答えを書かずに問いで終わる」箇所が1〜2箇所ある（任意） |

## 記事の frontmatter

```yaml
---
title: "RAG の検索部分だけを TypeScript で作る【API キーなしで動く】"
slug: "rag-search-without-api-key"
description: "リード文の要約を1〜2文で。EmDash の excerpt に入れる"
tags: ["RAG", "TypeScript"]
main_keyword: "RAG"
target_query: "rag 検索 仕組み typescript"
course_step: 3
cost_estimate: "API を呼ばないので無料（npm の依存のインストールだけ）"
run_environment: "Node.js 22.22.0、TypeScript 7.0.2"
verified_at: "2026-10-30"
prev: "structured-output-zod"   # 講座で1つ前の記事の slug。無ければ null
next: null                      # 講座で1つ後の記事の slug。まだ無ければ null
sources:
  - url: "https://example.com/official-doc"
    title: "ページの題名"
    accessed: 2026-10-30
ai_assisted: true
needs_api_key: false            # 新規の記事は常に false（API キーは使わない）
status: draft                   # draft / ready / scheduled / published
publish_at: null                # 予約日時（ISO 8601、タイムゾーン付き）。手順10で入れる
updated: 2026-10-30             # 本文を直した日。verified_at だけの更新では変えない
---
```

| フィールド | 必須 | 決まり |
|---|---|---|
| `title` | 必須 | 検索キーワードを前方に入れる。「徹底解説」「完全ガイド」を使わない（C02） |
| `slug` | 必須 | ファイル名と同じ。英小文字・数字・ハイフン |
| `description` | 必須 | リード文の要約。lint の対象になる |
| `tags` | 必須 | 講座のキーワードを1つ目に入れる |
| `main_keyword` | 必須 | 講座の表の6語のどれか |
| `target_query` | 必須（CSV が無いときだけ null） | 選んだ CSV の行のキーワードをそのまま。CSV が無ければ null にし、G10 を NG にする。CSV に無い語を作って入れない |
| `course_step` | 必須 | 1〜6。講座の表の番号 |
| `cost_estimate` | 必須 | 料金の目安を1文で。API を呼ぶ記事は出典付きの金額、呼ばない記事は無料の範囲と有料になる操作。本文の料金の記述と食い違わせない |
| `run_environment` | 必須 | コードを動かした環境。`run/` のログにあるランタイムと主要パッケージのバージョン（例「Node.js 22.22.0、TypeScript 7.0.2」） |
| `verified_at` | 必須 | 動作確認日。コードを最後に動かして、動いた日（`YYYY-MM-DD`）。`run/` の最後の成功したログの日付にそろえる。新規の記事では末尾の「AI 支援で執筆」の日付にもそろえる。公開後の動かし直しで通ったときの更新は「公開後に直す、取り下げる」 |
| `prev` / `next` | 必須（値は null 可） | 講座の順番で前後にある記事の slug。同じ `course_step` の中は公開順で並べる |
| `sources` | 必須（1件以上） | `url`、`title`、`accessed`（YYYY-MM-DD）。`sources.md` と一致させる |
| `ai_assisted` | 必須 | 常に `true` |
| `needs_api_key` | 必須 | 新規の記事は常に `false`。API キーは使わない（オーナーの裁定 2026-11-11）。本文のコードは Agent SDK か `claude -p`、または LLM を呼ばないものだけにする |
| `status` | 必須 | 手順9と10で更新する |
| `publish_at` | 予約後に必須 | 1日1本になるように入れる |
| `updated` | 必須 | 本文を直した日。`verified_at` だけの更新では変えない |

EmDash の `posts` は `title`、`featured_image`、`content`（Portable Text）、`excerpt`、`cost_estimate`、`run_environment`、`verified_at` と、タクソノミー `category`、`tag` を持っています（`seed/seed.json`、README の「記事の任意フィールド」）。`title` は `title` に、`description` は `excerpt` に、本文は `content` に、`tags` は `tag` に、`cost_estimate`、`run_environment`、`verified_at` は同じ名前のフィールドに入れます。`course_step`、`prev`、`next`、`sources` に当たるフィールドは今のスキーマに無いので、前後リンクと出典は本文に書いたものが読者に見える形になります。専用のフィールドを足すか、`seo` の欄に何を入れるかは、「実装時にドキュメントで確認する」項目です。

## logs/<slug>/ の中身

```
logs/<slug>/
├── selection.md      # 手順1 キーワードを選んだ理由
├── brief.md          # 手順2・3 誰の何を解決するか、記事型、見出し骨格
├── sources.md        # 手順4 一次情報（URL、アクセス日、確かめたこと）
├── code/             # 手順6 記事に載せたコードと同じもの（package.json はバージョン固定。package-lock.json は置かない）
├── run/              # 手順6 実行ログ 01.log, 02.log …
├── lint/
│   ├── ai-smell.txt      # 手順7 最後の実行の出力と exit=
│   ├── writing-lint.txt  # 手順7 最後の実行の出力と exit=
│   ├── check-article.txt # 手順7 scripts/check-article.py の最後の実行の出力と exit=
│   └── judgments.md      # 手順7 warn・mention・SHOULD・WATCH・INFO と、check-article の候補を1件ずつ判断した記録
├── gate.md           # 手順8 公開前ゲートの表（A と B の全行に判定と根拠）
├── review.md         # 別の AI による点検の記録（書いた道具、点検した道具、指摘と対応）
└── publish.md        # 手順10 以降 投稿・予約・公開・修正・取り下げの記録
```

`node_modules` はルートの `.gitignore` で除外されています。`code/` で依存を入れても、コミットに入らないことを `git status` で確かめます。

各ファイルの最低限の中身。

- `selection.md`: 読んだ CSV のファイル名、選んだキーワード、人気度の大小関係とその出どころ（CSV の検索ボリューム、Google トレンド、Search Console のどれか）を言葉で（例「候補の中で最も高い」。CSV の行や数値はそのまま写さない。ラッコ規約と public リポジトリの関係は keywords/README.md）、外した候補と外した理由（重なり、Messages API が検索意図の中心、講座の順番）、選んだ日。
- `brief.md`: C01 の1行、検索意図のタイプ、上位記事を見たかどうかと見た結果、記事型、見出し骨格、読み終えた人ができるようになること。
- `sources.md`: 出典ごとに URL、題名、アクセス日、そのページで確かめた事実、記事のどの文の根拠か。
- `publish.md`: 日時、操作（作成、予約、公開、修正、動作確認日の更新、定期の動かし直し、下書きに戻す、リビジョンを戻す）、EmDash 側の entry の ID、予約日時、操作した理由。

## 公開後に直す、取り下げる

- 原稿の正はリポジトリである。EmDash の MCP を通すのは、公開、予約、取り下げの操作だけにする。急ぎの直しを MCP で行ったら、同じ会話のうちに、リポジトリの原稿と `logs/<slug>/publish.md` へ書き戻す。
- 直すときは、必ず `content/articles/<slug>.md` と EmDash の両方を更新する。片方だけ直すと、どちらが正しいかわからなくなる。EmDash の管理画面で人が直した記事は、先にその内容を原稿へ取り込んでから手を入れる。
- 直した原稿は手順7と8をもう一度通し、`logs/<slug>/lint/` と `gate.md` を更新する。ゲートに落ちる直し方はしない。
- 公開後にコードを動かし直して通ったときは、`verified_at` を新しい日付にする。更新するのは原稿の frontmatter、EmDash の `verified_at`、`publish.md`（日時、操作「動作確認日の更新」、実行ログの場所）の3か所。EmDash の欄は `content_get` → `content_update`（`data` に新しい `verified_at`。`run_environment` も変わるときは一緒に入れる）→ `content_publish` の順に呼んで更新する。`content_update` だけでは公開ページは変わらない（`docs/verification/local-mcp.md`）。`gate.md` の G05 の根拠は、その回の `run/` のログに向ける。本文は変えないので、手順7、8のやり直しと点検はいらない。`updated` は本文を直したときの日付なので変えない。
  - 通ったが、動かした環境のツールの版だけが違うときは、`verified_at` に加えて `run_environment` の版の数字も更新する（項目と書き方は今のまま、数字だけ）。3か所は同じで、ゲートと点検のやり直しはいらない。
  - 本文に書いた版が、動かした版と合わなくなったときは、本文の直しになる。手順7と8を通し、終わるまで `verified_at` は変えない。
  - 記事で固定した直接の依存の版を変えないと動かなかったときは、通ったことにしない。本文の直しとして同じ手順を通す。
  - 動かして落ちたときは `verified_at` を変えず、原因を直す（手順7と8を通す）か、記事を下書きに戻す。
- 本文を直したら frontmatter の `updated` を更新し、`publish.md` に何をなぜ直したかを書く。
- 誤りが見つかって、すぐに直せないときは、EmDash のリビジョンで前の版に戻すか、記事を下書きに戻す（`posts` は `revisions` と `drafts` を持っている）。MCP では、リビジョンで戻すなら `revision_list`（`id` には slug ではなく ULID を渡す。slug を渡すとエラーにならずに空の一覧が返る）→ `revision_restore`（下書きが置き換わるだけ）→ `content_get` → `content_publish` の順に呼ぶ。下書きに戻すなら `content_get` → `content_unpublish` を呼ぶ（根拠は `docs/verification/local-mcp.md`）。原稿側は `status` を `draft` に戻し、git の履歴は消さずに新しいコミットで戻す。
- 前後リンクの更新（手順10の6）もこの手順で行う。

## 公開済みの全記事のコードを定期的に動かし直す

公開した記事のコードは、月に1回まとめて動かし直す（オーナーの裁定。https://github.com/kouiso/ai-eng-blog/issues/18#issuecomment-6877253957 ）。読者がつまずく点の1つ「記事のコードが古くて動かない」を、公開後も検出できるようにするためである。対象は `status: published` の全記事で、キーの要らない記事だけに限らない（全記事をオーナーの Claude プランで動かす方針のため）。

- 回し方: 月に1回、手で1つのコマンドを打って回す。まとめて動かし直すコマンドそのものは #45 の作業単位で置く。1回目は、公開から30日の報告（README の「役に立ったかを測る」）をするときに行う。定期実行（scheduled task など）にするかは、1回目でかかった使用量（実行時間、プランの利用枠の消費）を測ってから持ち主に聞く。測る前に定期実行にはしない。
- 実行の中身: 各記事について、記事に書いた手順どおりのコマンドで、依存の導入（`npm install` など）から動かす。`code/` に `package-lock.json` は置かない方針のままなので、毎回読者と同じように入れ直し、解決した版は実行ログに残す。実行ログは `logs/<slug>/run/` に連番で足し、`logs/<slug>/publish.md` に操作「定期の動かし直し」として日時と結果を記録する。
- 通ったとき: 上の「公開後に直す、取り下げる」のとおり、`verified_at` をその実行の日付に更新する（原稿の frontmatter、EmDash の欄、`publish.md` の3か所。ツールの版だけが違うときは `run_environment` の版の数字も）。本文は変えないので lint、ゲート、点検はやり直さない。
- 落ちたとき: 上の「公開後に直す、取り下げる」と同じ扱いである。`verified_at` は変えず、手順7と8を通して原因を直すか、すぐに直せなければ記事を下書きに戻す。固定した直接の依存の版を変えないと動かなかった場合も、通ったことにせず本文の直しとして扱う。落ちた記事を公開のまま放置しない。
- 報告: 回したあとは、通った本数と落ちた本数を数えて報告する。落ちた記事は slug と原因を添える。1回目では使用量も添え、定期実行にするかの判断材料にする。

## 止めて報告する条件

次のどれかに当たったら、その場で止めて、何が起きたか、どのファイルに記録したかを報告します。

- `keywords/` に CSV が無い、または CSV の列が `keywords/README.md` の想定と違って読めない
- 公開前ゲートのどれかに落ちた（下書きで止める）
- ゲートの項目が指すガイドを読めない（その項目は NG）
- コードを実行できなかった（権限、ネットワーク、Claude プランの利用枠）
- 一次情報が見つからず、出典の無い断定が残る
- EmDash の MCP に接続できない（原稿は `ready` のまま残し、メインエージェントが接続を回復してから投稿する）
