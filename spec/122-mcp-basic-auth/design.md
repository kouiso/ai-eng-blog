状態: 済み（PR #129）

# #122 MCP/OAuth/Bearer と Basic 認証の両立

## 目的

初回セットアップの乗っ取りを防ぐ Basic 認証を残しながら、セットアップ後の EmDash MCP・OAuth・Bearer API を正規の経路で使えるようにする。

## 確かめた事実

- EmDash 1.5.0 は `/_emdash/api/mcp` を Bearer-only にし、未認証では `WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource"` を返す（`node_modules/emdash/src/astro/middleware/auth.ts`）。
- OAuth discovery・dynamic client registration・authorization code・device flow の経路は EmDash 側で public route として扱われている（同ファイルの `PUBLIC_API_PREFIXES` / `PUBLIC_API_EXACT`）。
- Bearer token の解決は `resolveApiToken` / `resolveOAuthToken`、scope の判定は EmDash 側の `enforceTokenScope` が行う。Worker 入口で token をもう一度検証すると二重実装になる。
- 初回セットアップの経路は `/_emdash/admin/setup` と `/_emdash/api/setup/*`。ここを開くと最初に終えた人が管理者になる。
- co-editing の WebSocket room は `/_emdash/api/content/<collection>/<id>/room` で、base path が付いた形でも部屋へ振り分けられる。room は query token でjoinし、ブラウザの WebSocket は Bearer header を付けられないため、従来どおり Basic の内側に残す。

## 設計

Worker 入口の Basic 認証は「セットアップと通常の管理画面を守る外側の門」に限定し、EmDash が public と定める認証プロトコル境界は通す。

通すもの:

1. `/_emdash/api/mcp`。未認証でも EmDash まで届け、OAuth discovery 付きの 401 を返させる。Bearer はここでは検証せず、EmDash の正規の認証・scope 判定に任せる。
2. OAuth/discovery/クライアント登録/トークン交換/device flow の endpoint: `/_emdash/.well-known/auth`、`/_emdash/api/oauth/*`、`/_emdash/oauth/authorize`。
3. OAuth/device flow の consent の前に必要なログイン境界: `/_emdash/admin/login`、`/_emdash/api/auth/mode`、`/_emdash/api/auth/passkey/options`、`/_emdash/api/auth/passkey/verify`。device consent がログイン状態を読む `GET /_emdash/api/auth/me` だけは通し、表示設定を書く POST は通さない。
4. Bearer を伴う `/_emdash/api/*`（ただし setup API・auth API・co-editing room を除く）。Bearer の有無だけ見て通し、有効性は EmDash に任せる。無効 token でも EmDash が 401 を返すので、入口で塞がなくてよい。表記は EmDash と同じく `Bearer ` で始まるものだけに限り、符号化や冗長な区切りを含むパスは Astro の経路解決と EmDash の scope 判定がずれうるので通さない。ただし content item の id は Unicode slug を符号化して運ぶので、collection・操作名など経路を決める部分が変わらず、復号しても区切りや `..` を生まない場合だけ通す。
5. 既存どおり、公開ページと公開画像 read は認証なし。

通さないもの:

1. setup 画面と setup API（`/_emdash/admin/setup`、`/_emdash/api/setup/*`）。Bearer が付いていても外側の Basic を必須にする。
2. passkey 登録 API（`/register/options` `/register/verify`）。初回管理者を作る経路に化けうるため Basic の内側。
3. 通常の admin UI・admin API・co-editing WebSocket。Basic の内側に残す。

## 境界の正規化

公開 endpoint の判定は、Basic の対象判定と同じ decode・dot segment 解決・小文字化を使う。`%2f` や `..` で公開 endpoint に化けるパスを免除しない。exact match と、区切りのある prefix match だけを使う。

## 失敗の予防（premortem）

1. OAuth discovery を通し忘れて MCP client が 401 のまま → endpoint ごとの単体試験と wrangler 実検証で固定する。
2. Bearer を外側で素通ししすぎて setup 乗っ取りに使える → setup API は Bearer 付きでも Basic 必須にする試験を入れる。
3. encoded path で公開 endpoint 判定をすり抜ける → decode 済みパスで exact/prefix 判定する試験を入れる。
4. co-editing room を誤って公開する → websocket upgrade 付きの room path が 401 のままである試験を残す。
5. 公開画像免除を広げすぎる → 既存の media 免除 test を変えない。

## 完了の数字

- 単体試験: OAuth/MCP/Bearer 境界の新規 test が緑。
- `npm run check`: 緑。
- wrangler 実検証: Basic なしの `POST /_emdash/api/mcp` が Worker 入口の Basic 401 ではなく、EmDash の Bearer 401（`WWW-Authenticate: Bearer resource_metadata=...`）を返す。有効な PAT で `initialize` / `tools/list` が通る。
