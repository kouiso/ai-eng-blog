# 管理画面（/_emdash 以下）に Basic 認証を掛ける理由と作り（2026-11-30）

結論: 初回セットアップが終わる前の管理画面は、最初に終えた人が管理者になる。持ち主の指示（2026-11-30）で、`/_emdash` 以下の全部に Basic 認証を掛けた。公開のページ（トップ・記事・robots・sitemap・og 画像・`/api/subscribe`）には掛けない。

## 作り

| 項目 | 内容 |
|---|---|
| 置き場所 | `src/worker.ts` の `fetch`。判定は `src/utils/admin-basic-auth.ts` の `gateAdminRequest` |
| Astro の middleware にしなかった理由 | EmDash の Worker 入口は、co-editing の WebSocket を Astro の前で Durable Object に渡す（`@emdash-cms/cloudflare` 1.5.0 の `worker.mjs`、`handleRoomUpgrade`）。middleware だけではその経路が塞げない。Worker の `fetch` が一番外側で、全部の要求が通る |
| 対象のパス | 百分率符号を最大 8 回まで外し（外し切れないパスは管理画面側に倒す）、`..` と重ねたスラッシュを畳み、小文字にしたあとで `/_emdash` 自身か `/_emdash/` 以下。Astro は外したパスで経路を選ぶので、`/%5Femdash/admin`、`//_emdash/admin`、`/_EMDASH/admin` も止める。外し方が壊れたパスは管理画面として扱う |
| 認証 | `Authorization: Basic`。ユーザー名とパスワードを別々に、SHA-256 にしたうえで最後の 1 バイトまで比べる（時間が一定。Node の試験でも Workers でも同じ式） |
| 失敗したとき | 401、`WWW-Authenticate: Basic`、`Cache-Control: no-store` |
| secret | `ADMIN_BASIC_USER`、`ADMIN_BASIC_PASSWORD`（Worker の secret）。どちらかが無いか空なら、誰も通さない（fail closed。この時は `WWW-Authenticate` も付けない） |
| 値の置き場所 | secret は `wrangler secret put` で入れる。コードにも `wrangler.jsonc` の `vars` にも書かない。deploy では消えない（`site-url.md` の「ダッシュボードで変数を設定しない」と同じ理由で、`vars` に書くと deploy のたびに上書きされるため secret にする） |

| 公開する画像 | `GET` と `HEAD` の `/_emdash/api/media/file/<保存名>` だけは認証なしで通す。R2 の画像は記事と OGP の画像として未認証の読者と SNS が読むため。保存名は英数字と `.` `_` `-` だけを許し、符号化を含むパスは免除しない。アップロード・削除・ほかの管理 API は 401 のまま |

## 副作用

- EmDash の API トークン（`Authorization: Bearer ec_pat_...`）や MCP のクライアントは、`/_emdash/api` に Basic 認証を付けられず 401 になる。初回セットアップの前は使っていないので影響しない。セットアップのあとで MCP をつなぐときは、Bearer を通す形に直すかどうかを持ち主に決めてもらう。
- `astro dev` と `astro preview` は Worker の入口を通らないので、この認証は効かない。確かめるときは、ビルドのあとに `npx wrangler dev --local --var ADMIN_BASIC_USER:... --var ADMIN_BASIC_PASSWORD:...` を使う。
- `/_astro/` の静的ファイル（管理画面の JS・CSS）は Workers の静的アセットとして Worker を通らず公開される。中身はビルド済みの画面部品で、データは含まない。

## ローカルで起動する

`npx wrangler dev --local --var ADMIN_BASIC_USER:<ローカル専用の値> --var ADMIN_BASIC_PASSWORD:<ローカル専用の値>` を使う（手順の全文は README の「ローカルで動かす」）。値を足さないと、管理画面は認証のダイアログを出さずに 401 を返す。

## 確かめたこと

- 単体の試験: `test/admin-basic-auth.test.ts`（公開のパスは素通り、`/_emdash` は認証なしで 401、正しい認証で通る、secret が無い時は 401、百分率符号や大文字などの迂回）
- ビルドのあと `npx wrangler dev --local` で、公開のページ（`/`、`/posts`、`/robots.txt`、`/sitemap.xml`）は 200、`/_emdash/admin` は認証なしで 401、正しい認証で 302、secret を外すと正しい形の認証でも 401。トップと `/posts` の HTML に `/_emdash` への参照は 0 件
