# #122 MCP/OAuth/Bearer と Basic 認証の両立 Implementation Plan

**Goal:** Basic 認証を保ちながら、EmDash の MCP/OAuth/Bearer の正規経路を Worker 入口で通す。

**Architecture:** `src/utils/admin-basic-auth.ts` に公開認証プロトコル境界の判定を足し、Bearer token の検証は EmDash 側へ委ねる。Worker 入口 `src/worker.ts` の構成は変えない。

**Tech Stack:** TypeScript / Cloudflare Workers / Vitest / Wrangler / Playwright

**Spec:** `spec/122-mcp-basic-auth/design.md`

## Global Constraints

- secret をコードや `wrangler.jsonc` に書かない。
- Bearer token の検証を二重実装しない。
- setup endpoint は Bearer 付きでも Basic 必須。
- co-editing WebSocket は公開しない。
- コメントは日本語で「なぜ」だけ。

## Review Focus

- encoded slash / dot segment で公開 endpoint に化けるパスは公開しない。
- `/_emdash/api/oauth/tokenish` のような接頭辞だけ似たパスは公開しない。
- `Authorization: Bearer` が付いた setup API は公開しない。
- `/_emdash/api/mcp` の未認証要求は Basic 401 ではなく EmDash の Bearer 401 になる。
- 公開ページと公開画像 read は従来どおり認証なし。

---

### Task 1: 公開認証プロトコル境界の単体試験

**Files:**
- Modify: `test/admin-basic-auth.test.ts`

- [x] **Step 1: Write the failing tests**

追加する主な断言:

```ts
expect(await gateAdminRequest(req("/_emdash/api/mcp"), CREDS)).toBeNull();
expect(await gateAdminRequest(req("/_emdash/api/oauth/token"), CREDS)).toBeNull();
expect(await gateAdminRequest(req("/_emdash/oauth/authorize"), CREDS)).toBeNull();
expect(await gateAdminRequest(req("/_emdash/admin/login"), CREDS)).toBeNull();
expect(await gateAdminRequest(req("/_emdash/api/mcp", "Bearer ec_pat_dummy"), CREDS)).toBeNull();
expect((await gateAdminRequest(req("/_emdash/api/setup/status", "Bearer ec_pat_dummy"), CREDS))?.status).toBe(401);
expect((await gateAdminRequest(req("/_emdash/api/oauth/tokenish"), CREDS))?.status).toBe(401);
```

- [x] **Step 2: Run tests to verify they fail**

Run: `npm test -- --run test/admin-basic-auth.test.ts`
Expected: 新規 test が FAIL。

### Task 2: 公開境界判定を実装する

**Files:**
- Modify: `src/utils/admin-basic-auth.ts`

- [x] **Step 1: Implement exact/prefix route classification**

既存の decode/normalize ロジックを再利用し、公開認証プロトコル route・Bearer API route・setup route を判定する。公開 endpoint は exact または path-boundary 付き prefix だけ。

- [x] **Step 2: Run tests to verify they pass**

Run: `npm test -- --run test/admin-basic-auth.test.ts`
Expected: PASS。

### Task 3: Worker 入口の境界を固定する

**Files:**
- Modify: `test/worker-entry.test.ts`

- [x] **Step 1: Write failing worker tests**

- 認証なし `/_emdash/api/mcp` は `handler.fetch` に渡す。
- Bearer 付き `/_emdash/api/content/...` は `handler.fetch` に渡す。
- Bearer 付き `/_emdash/api/setup/status` は `handler.fetch` に渡さず 401。
- websocket room は引き続き 401。

- [x] **Step 2: Run tests to verify they fail**

Run: `npm test -- --run test/worker-entry.test.ts`
Expected: 新規 test が FAIL または現行実装で期待と食い違う。

- [x] **Step 3: Implement worker integration only if needed**

`src/worker.ts` は `gateAdminRequest` を呼ぶだけなので、原則変更なし。型や責務がずれる場合だけ最小修正する。

- [x] **Step 4: Run tests to verify they pass**

Run: `npm test -- --run test/admin-basic-auth.test.ts test/worker-entry.test.ts`
Expected: PASS。

### Task 4: 実物検証と文書化

**Files:**
- Modify: `docs/decisions/admin-basic-auth.md`
- Modify: `CHANGELOG.md`（user-facing 変更があれば）

- [x] **Step 1: Run full verification**

Run: `npm run check`
Expected: PASS。

- [x] **Step 2: Verify with wrangler**

`npm run build` 後に `npx wrangler dev --local` を起動し、Basic なしの MCP POST が EmDash の Bearer 401 を返すことを確かめる。可能なら local setup と PAT 発行まで行い、`initialize` / `tools/list` を確かめる。

- [x] **Step 3: Update decision doc**

公開する endpoint、setup に残す endpoint、Bearer を再検証しない理由、wrangler 実検証の数字を記録する。

- [x] **Step 4: Commit**

Conventional Commit で commit し、PR に含める。
