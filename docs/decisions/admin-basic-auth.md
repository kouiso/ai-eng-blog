# 管理画面（/_emdash 以下）に Basic 認証を掛ける理由と作り（2026-11-30）

結論: EmDash は、初回セットアップを最初に終えた人を管理者にする。セットアップ前の本番を他人に取られないよう、持ち主の指示（2026-11-30）で `/_emdash` 以下に Basic 認証を掛けた。公開のページ（トップ・記事・robots・sitemap・og 画像・`/api/subscribe`）と、公開記事の画像の読み取りには掛けない。

## 作り

| 項目 | 内容 |
|---|---|
| 置き場所 | `src/worker.ts` の `fetch`。判定は `src/utils/admin-basic-auth.ts` の `gateAdminRequest` |
| Astro の middleware にしなかった理由 | EmDash の Worker 入口は、co-editing の WebSocket を Astro の前で Durable Object に渡す（`@emdash-cms/cloudflare` 1.5.0 の `worker.mjs`、`handleRoomUpgrade`）。middleware だけではその経路が塞げない。Worker の `fetch` が一番外側で、全部の要求が通る |
| 対象のパス | パーセントエンコード（`%5F` などの符号化）を最大 8 回まで戻し（戻し切れないパスは管理画面側に倒す）、`..` と重ねたスラッシュを畳み、小文字にしたあとで判定する。`/_emdash` 自身か、正規化したパスに `/_emdash/` が含まれていれば管理画面として扱う。`/_emdash/admin` だけでなく `/x/_emdash/api/content/<collection>/<id>/room` も止めるのは、EmDash の co-editing の WebSocket が前に別のパスが付いた形でも部屋へ振り分けられるため。外し方が壊れたパスは管理画面として扱う |
| 認証 | `Authorization: Basic`。ユーザー名とパスワードは、それぞれ SHA-256 にしてから比べる。比べる時間は入力によって変わらない |
| 失敗したとき | 401、`WWW-Authenticate: Basic`、`Cache-Control: no-store` |
| secret | `ADMIN_BASIC_USER`、`ADMIN_BASIC_PASSWORD`（Worker の secret）。どちらかが無いか空なら、誰も通さない（fail closed。この時は `WWW-Authenticate` も付けない） |
| 値の置き場所 | secret は `wrangler secret put` で入れる。コードにも `wrangler.jsonc` の `vars` にも書かない。deploy では消えない（`site-url.md` の「ダッシュボードで変数を設定しない」と同じ理由で、`vars` に書くと deploy のたびに上書きされるため secret にする） |
| 公開する画像 | `GET` と `HEAD` の `/_emdash/api/media/file/<保存名>` だけは認証なしで通す。R2 の画像は記事と OGP の画像として未認証の読者と SNS が読むため。パーセントエンコードを戻す前のパスが、正確にこの形のときだけ免除する。保存名は英数字と `.` `_` `-` だけを許し、符号化を含むパスは免除しない。アップロード・削除・ほかの管理 API は 401 のまま |

## セットアップ後の MCP・OAuth・Bearer（#122、2026-12-09）

結論: 初回セットアップの乗っ取りを防ぐ Basic 認証は残し、EmDash が認証プロトコルとして公開している経路だけを外側の Basic の対象から外す。Bearer token の有効性や scope は Worker 入口で検証せず、EmDash の middleware に任せる。Worker 入口で同じ検証を写すと、失効・scope・token 種別の正本が二重になるため。

| 境界 | 扱い |
|---|---|
| `/_emdash/api/mcp` | Bearer が無くても EmDash へ通す。未認証なら EmDash が `WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource"` 付きの 401 を返す |
| OAuth discovery・dynamic client registration・token exchange・device flow・consent に必要なログイン endpoint | exact path だけ Basic なしで EmDash へ通す。対象は `PUBLIC_AUTH_PROTOCOL_PATHS` に列挙し、似た prefix だけでは公開しない。device flow の consent は `/_emdash/admin/device` と、その画面がログイン状態を読む `GET /_emdash/api/auth/me` だけ必要。同じ endpoint の POST は表示設定を書くので Basic の内側 |
| Bearer を伴う `/_emdash/api/*` | setup API・passkey 登録などの auth API・co-editing room を除き、Basic なしで EmDash へ通す。Bearer の形式だけを見て、有効性は EmDash が検証する。形式は EmDash と同じく `Bearer ` で始まる表記だけに限る。符号化や冗長な区切りを含むパスは、Astro の経路解決と EmDash の scope 判定がずれうるので通さない。ただし content item の id は Unicode slug を符号化して運ぶので、collection・操作名など経路を決める部分が変わらず、復号しても区切りや `..` を生まない場合だけ通す |
| setup 画面と setup API | Bearer の有無に関係なく Basic の内側。初回管理者を作る経路を公開しない |
| passkey 登録 API | Basic の内側。初回管理者や追加 passkey の登録に化けるため |
| 通常の admin UI・admin API・co-editing WebSocket room | Basic の内側。room は query token を使い、ブラウザの WebSocket は Bearer header を付けられないので Bearer pass-through の対象にしない |
| 公開ページと公開画像 read | 既存どおり認証なし |

## 副作用

- 無効な Bearer token を付けた `/_emdash/api/*` も Worker 入口は通すが、EmDash が 401 を返す。入口で先に止めないのは意図した挙動。
- `astro dev` と `astro preview` は Worker の入口を通らないので、この認証は効かない。確かめるときは、ビルドのあとに `npx wrangler dev --local --var ADMIN_BASIC_USER:... --var ADMIN_BASIC_PASSWORD:...` を使う。
- `/_astro/` の静的ファイル（管理画面の JS・CSS）は Workers の静的アセットとして Worker を通らず公開される。中身はビルド済みの画面部品で、データは含まない。
- 画像の保存名に英数字と `.` `_` `-` 以外の文字が入る形は、安全側に倒して 401 になる。EmDash 1.5.0 が実際に付ける保存名は ULID と拡張子なので通常は当たらないが、別の保存名を使う場合は公開画像として表示されない。
- EmDash の `media/file` の経路はもともと認証を見ない。下書きに使った画像でも、保存名を知っていれば読める。今回の免除はこの振る舞いを変えず、公開記事の画像を読めるように残しているだけだ。
- パーセントエンコードを戻すと `%` が残る公開パス（例: `/posts/100%25-off`）や、`%zz` のように壊れた符号化を含む公開パスは、安全側に倒して 401 になる。404 ではない。
- 公開ページのパスに `/_emdash/` が含まれる場合も、co-editing の経路に化けうるので 401 になる。

## ローカルで起動する

`npx wrangler dev --local --var ADMIN_BASIC_USER:<ローカル専用の値> --var ADMIN_BASIC_PASSWORD:<ローカル専用の値>` を使う（手順の全文は README の「ローカルで動かす」）。値を足さないと、管理画面は認証のダイアログを出さずに 401 を返す。

## 確かめたこと

- 単体の試験: `test/admin-basic-auth.test.ts`（公開のパスは素通り、`/_emdash` は認証なしで 401、正しい認証で通る、secret が無い時は 401、パーセントエンコードや大文字などの迂回、画像の免除、base64url、UTF-8 の不正なバイト。OAuth/MCP exact path、device authorization page と GET の `auth/me`、POST の `auth/me` の保護、Bearer pass-through、EmDash と違う bearer 表記の拒否、日本語 slug の content API の通過、符号化された backup 経路の拒否、setup と passkey 登録の保護、類似 prefix の拒否）
- Worker 入口の試験: `test/worker-entry.test.ts`（`/_emdash/admin` は `handler.fetch` を呼ばず 401、正しい認証と公開のパスは `handler.fetch` へ渡す、`Upgrade: websocket` 付きも止める。認証なし MCP、Bearer を伴う管理 API、EmDash と違う bearer 表記、日本語 slug の content API、符号化された backup 経路、POST の `auth/me`、Bearer を伴っても setup API と co-editing room は 401）
- wrangler 実検証（#122、2026-12-09）: `npx wrangler dev --local --port 8793`、ローカル専用 Basic 認証付き。`/` は認証なしで 200、`/_emdash/admin` は Basic の 401。`POST /_emdash/api/mcp` は認証なしでも Worker 入口の Basic 401 ではなく、EmDash の `WWW-Authenticate: Bearer resource_metadata="http://localhost:8793/.well-known/oauth-protected-resource"` 付き 401。`/_emdash/.well-known/auth` と `/.well-known/oauth-protected-resource` は 200。`/_emdash/api/setup/status` は Bearer があっても Basic の 401。`/_emdash/api/content/posts/<id>/room` に Bearer と `Upgrade: websocket` を付けても Basic の 401。Playwright と仮想 WebAuthn 認証器でローカル管理者を作り、ローカル DB だけの 7 日 PAT を発行。PAT で `initialize` は 200、`tools/list` は 200、無効な `ec_pat_invalid` は EmDash の 401。トークンは権限 600 のファイルにだけ置き、検証後にファイルとローカル DB を消した。device flow の境界を直した head では、同じくローカル専用 Basic 認証付きの port 8794 で、`/_emdash/admin/device` が Basic の 401 ではなく EmDash の 302（未セットアップのローカル DB なので `/_emdash/admin/setup` へ）、`/_emdash/api/auth/me` が Basic challenge の無い EmDash の 401、`/_emdash/admin` が従来どおり Basic の 401 だった。セッション境界と scope 境界を直した head では、port 8795 で `GET /_emdash/api/auth/me` が Basic challenge の無い EmDash の 401、`POST /_emdash/api/auth/me` が Basic の 401、小文字 `bearer` の `/_emdash/api/admin/users` が Basic の 401、`/_emdash/api/settings/%62ackups/export` が Basic の 401、正確な `/_emdash/api/settings/backups/export` は invalid token を EmDash の `INVALID_TOKEN` 401 へ通した。日本語 slug の `/_emdash/api/content/posts/%E7%94%9F%E6%88%90ai` は invalid token を EmDash の `INVALID_TOKEN` 401 へ通し、`/_emdash/api/content/posts/a%2fb` と `/_emdash/api/content/%70osts/01JABCDEF` は Basic の 401 のままだった
- ビルドのあと `npx wrangler dev --local --port 8791`（ローカル専用の認証の値付き）で確認。公開のページ（`/`、`/posts`、`/robots.txt`、`/sitemap.xml`）は 200。`/_emdash/admin` は認証なしと誤った認証で 401、正しい認証で 302。5 重に符号化した `/_emdash/admin` と `/x/_emdash/api/content/posts/<id>/room`（`Upgrade: websocket` 付きを含む）は 401。`GET` と `HEAD` の `/_emdash/api/media/file/<存在しない保存名>` は 401 ではなく EmDash の 404。同じパスへの `POST`、`GET /_emdash/api/media`、符号化した `..` を含む画像パスは 401。`/tag/%E7%94%9F%E6%88%90AI` は 401 にならず EmDash 側の 404
