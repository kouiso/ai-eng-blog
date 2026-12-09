import { describe, expect, it } from "vitest";
import { gateAdminRequest, isAdminPath } from "../src/utils/admin-basic-auth";

const ORIGIN = "https://ai-eng-blog.kouiso.workers.dev";
// 試験用のダミー。本物の資格情報ではない
const CREDS = { user: "test-admin", password: "dummy-pass-01234567" };

function basic(user: string, password: string): string {
	const bytes = new TextEncoder().encode(`${user}:${password}`);
	return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

function basicBytes(bytes: number[] | Uint8Array): string {
	return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

function req(path: string, authorization?: string, method = "GET"): Request {
	return new Request(`${ORIGIN}${path}`, {
		method,
		headers: authorization ? { Authorization: authorization } : {},
	});
}

describe("isAdminPath", () => {
	it.each(["/_emdash", "/_emdash/", "/_emdash/admin", "/_emdash/admin/setup", "/_emdash/api/setup/admin"])(
		"%s は管理画面",
		(path) => {
			expect(isAdminPath(path)).toBe(true);
		},
	);

	it.each([
		"/%5Femdash/admin",
		"/%5femdash/admin",
		"/_emdash%2Fadmin",
		"//_emdash/admin",
		"///_emdash",
		"/_EMDASH/admin",
		"/./_emdash/admin",
		"/posts/../_emdash/admin",
		"/x/%252e%252e/_emdash/admin",
		"/%255Femdash/admin",
		"/\\_emdash/admin",
		"/_emdash/%zz",
		"/x/_emdash/api/content/posts/01JABCDEF/room",
		"/posts/_emdash/api/content/posts/01JABCDEF/room",
		// 復号すると `%` が残り、次の復号で外し方が壊れるパスも、判定できないので管理画面側に倒す
		"/posts/%zz",
		"/posts/100%25-off",
		// 外し切る前に打ち切ると、Astro が続きを外して管理 API に化ける形
		`/${"%".concat("25".repeat(5), "5Femdash")}/admin`,
		`/${"%".concat("25".repeat(6), "5Femdash")}/api/setup/admin`,
		`/${"%".concat("25".repeat(20), "5Femdash")}/api/setup/admin`,
	])("%s も管理画面として扱う", (path) => {
		expect(isAdminPath(path)).toBe(true);
	});

	it.each([
		"/",
		"/posts",
		"/posts/some-article",
		"/category/llm-api",
		"/tag/rag",
		"/robots.txt",
		"/sitemap.xml",
		"/static-sitemap.xml",
		"/privacy",
		"/api/subscribe",
		"/og/posts/some-article",
		"/_emdashx",
		"/x/_emdash",
		"/tag/%E7%94%9F%E6%88%90AI",
		"/posts/%E8%A8%98%E4%BA%8B-slug",
		"/.well-known/oauth-protected-resource",
	])("%s は公開のページ", (path) => {
		expect(isAdminPath(path)).toBe(false);
	});
});

describe("gateAdminRequest", () => {
	it.each(["/", "/posts", "/posts/some-article", "/robots.txt", "/sitemap.xml", "/api/subscribe"])(
		"公開の %s は認証なしで素通り",
		async (path) => {
			expect(await gateAdminRequest(req(path), CREDS)).toBeNull();
		},
	);

	it("公開のパスは、secret が無くても素通り", async () => {
		expect(await gateAdminRequest(req("/posts"), { user: undefined, password: undefined })).toBeNull();
	});

	it("/_emdash/admin は認証なしで 401 と WWW-Authenticate", async () => {
		const res = await gateAdminRequest(req("/_emdash/admin"), CREDS);
		expect(res?.status).toBe(401);
		expect(res?.headers.get("WWW-Authenticate")).toMatch(/^Basic realm="[^"]+"/);
		expect(res?.headers.get("Cache-Control")).toBe("no-store");
	});

	it.each([
		"/_emdash/admin/setup",
		"/_emdash/api/setup/status",
		"/_emdash/api/auth/passkey/register/options",
		"/%5Femdash/admin",
		"//_emdash/admin",
		"/_EMDASH/admin",
	])("%s は認証なしで 401", async (path) => {
		expect((await gateAdminRequest(req(path), CREDS))?.status).toBe(401);
	});

	it.each([
		"/_emdash/api/mcp",
		"/_emdash/.well-known/auth",
		"/_emdash/api/oauth/register",
		"/_emdash/api/oauth/token",
		"/_emdash/api/oauth/token/refresh",
		"/_emdash/api/oauth/token/revoke",
		"/_emdash/api/oauth/device/code",
		"/_emdash/api/oauth/device/token",
		"/_emdash/api/oauth/device/authorize",
		"/_emdash/oauth/authorize",
		"/_emdash/admin/device",
		"/_emdash/admin/login",
		"/_emdash/api/auth/me",
		"/_emdash/api/auth/mode",
		"/_emdash/api/auth/passkey/options",
		"/_emdash/api/auth/passkey/verify",
	])("%s は Basic なしで EmDash の認証境界へ通す", async (path) => {
		expect(await gateAdminRequest(req(path), CREDS)).toBeNull();
	});

	it("POST の MCP と OAuth token も Basic なしで EmDash の認証境界へ通す", async () => {
		expect(await gateAdminRequest(req("/_emdash/api/mcp", undefined, "POST"), CREDS)).toBeNull();
		expect(await gateAdminRequest(req("/_emdash/api/oauth/token", undefined, "POST"), CREDS)).toBeNull();
	});

	it("auth/me の POST は device consent の読み取りに不要なので Basic なしで 401", async () => {
		expect((await gateAdminRequest(req("/_emdash/api/auth/me", undefined, "POST"), CREDS))?.status).toBe(401);
	});

	it("符号化した OAuth endpoint も、正規化後に同じ公開境界として扱う", async () => {
		expect(await gateAdminRequest(req("/%5Femdash/api/oauth/token"), CREDS)).toBeNull();
		expect(await gateAdminRequest(req("//_emdash/api/oauth/device/code"), CREDS)).toBeNull();
	});

	it.each([
		"/_emdash/api/oauth/tokenish",
		"/_emdash/api/oauth/registermember",
		"/_emdash/api/oauth/../setup/status",
		"/_emdash/admin/device/extra",
		"/_emdash/api/auth/me/extra",
		"/_emdash/api/setup/status",
	])("%s は公開認証境界の見た目が似ていても 401", async (path) => {
		expect((await gateAdminRequest(req(path), CREDS))?.status).toBe(401);
	});

	it.each(["/_emdash/api/mcp", "/_emdash/api/content/posts/01JABCDEF", "/_emdash/api/settings"])(
		"Bearer を伴う %s は token 検証を二重にせず EmDash へ通す",
		async (path) => {
			expect(await gateAdminRequest(req(path, "Bearer ec_pat_dummy"), CREDS)).toBeNull();
		},
	);

	it("Bearer を伴う日本語 slug の content API は、符号化のままの正当な入力として EmDash へ通す", async () => {
		expect(
			await gateAdminRequest(
				req("/_emdash/api/content/posts/%E7%94%9F%E6%88%90ai", "Bearer ec_pat_dummy"),
				CREDS,
			),
		).toBeNull();
	});

	it.each([
		"/_emdash/api/content/posts/a%2fb",
		"/_emdash/api/content/posts/a%5cb",
		"/_emdash/api/content/%70osts/01JABCDEF",
	])("Bearer を伴っても経路の境界を変える %s は 401", async (path) => {
		expect((await gateAdminRequest(req(path, "Bearer ec_pat_dummy"), CREDS))?.status).toBe(401);
	});

	it.each(["bearer ec_pat_dummy", "BEARER ec_pat_dummy"])(
		"EmDash が Bearer と解釈しない %s では session 認証へ落ちないよう 401",
		async (authorization) => {
			expect((await gateAdminRequest(req("/_emdash/api/admin/users", authorization), CREDS))?.status).toBe(401);
		},
	);

	it("符号化で backup へ解決する settings API は、scope 判定と経路がずれるので Bearer だけでは 401", async () => {
		const res = await gateAdminRequest(
			req("/_emdash/api/settings/%62ackups/export", "Bearer ec_pat_dummy"),
			CREDS,
		);
		expect(res?.status).toBe(401);
	});

	it.each(["/_emdash/api/setup/status", "/_emdash/api/setup/admin"])(
		"Bearer を伴っても setup API の %s は Basic なしで 401",
		async (path) => {
			expect((await gateAdminRequest(req(path, "Bearer ec_pat_dummy"), CREDS))?.status).toBe(401);
		},
	);

	it.each(["/_emdash/api/auth/passkey/register/options", "/_emdash/api/auth/passkey/register/verify"])(
		"Bearer を伴っても passkey 登録 API の %s は Basic なしで 401",
		async (path) => {
			expect((await gateAdminRequest(req(path, "Bearer ec_pat_dummy"), CREDS))?.status).toBe(401);
		},
	);

	it("Bearer を伴う admin UI は API ではないので Basic なしで 401", async () => {
		expect((await gateAdminRequest(req("/_emdash/admin", "Bearer ec_pat_dummy"), CREDS))?.status).toBe(401);
	});

	it.each(["/_emdash/api/media/file/01JABCDEF.jpg", "/_emdash/api/media/file/a-b_c.png"])(
		"公開の画像 %s は GET と HEAD なら認証なしで通る",
		async (path) => {
			expect(await gateAdminRequest(req(path), CREDS)).toBeNull();
			expect(await gateAdminRequest(req(path, undefined, "HEAD"), CREDS)).toBeNull();
		},
	);

	it.each([
		["POST", "/_emdash/api/media/file/01JABCDEF.jpg"],
		["DELETE", "/_emdash/api/media/file/01JABCDEF.jpg"],
		["GET", "/_emdash/api/media"],
		["POST", "/_emdash/api/media"],
		["GET", "/_emdash/api/media/01JABCDEF"],
		["GET", "/_emdash/api/media/file/"],
		["GET", "/_emdash/api/media/file/a/b.jpg"],
		["GET", "/_emdash/api/media/file/..%2F..%2Fsetup%2Fadmin"],
		["GET", "/_emdash/api/media/file/%2e%2e/setup/status"],
		["GET", "/_emdash/api/media/file/x.jpg%2F..%2F..%2Fsetup"],
		["GET", "/_emdash/api/media/files/x.jpg"],
		["GET", "/_EMDASH/api/media/file/x.jpg"],
		["GET", "/_emdash/api/media/upload-url"],
		["GET", "/_emdash/api/setup/status"],
	])("%s %s は認証なしでは 401（画像の免除に含めない）", async (method, path) => {
		expect((await gateAdminRequest(req(path, undefined, method), CREDS))?.status).toBe(401);
	});

	it("書き込み系のメソッドも認証なしでは 401", async () => {
		for (const method of ["POST", "PUT", "DELETE", "OPTIONS", "HEAD"]) {
			const res = await gateAdminRequest(req("/_emdash/api/setup/admin", undefined, method), CREDS);
			expect(res?.status, method).toBe(401);
		}
	});

	it("正しい認証なら通す（null）", async () => {
		expect(await gateAdminRequest(req("/_emdash/admin", basic(CREDS.user, CREDS.password)), CREDS)).toBeNull();
		expect(await gateAdminRequest(req("/%5Femdash/admin", basic(CREDS.user, CREDS.password)), CREDS)).toBeNull();
	});

	it("scheme の大文字小文字は問わない", async () => {
		const header = basic(CREDS.user, CREDS.password).replace("Basic", "bAsIc");
		expect(await gateAdminRequest(req("/_emdash/admin", header), CREDS)).toBeNull();
	});

	it("パスワードにコロンが入っていても通る", async () => {
		const creds = { user: "test-admin", password: "a:b:c-0123456789" };
		expect(await gateAdminRequest(req("/_emdash/admin", basic("test-admin", "a:b:c-0123456789")), creds)).toBeNull();
	});

	it("日本語のパスワードが通る", async () => {
		const creds = { user: "test-admin", password: "パスワード" };
		expect(await gateAdminRequest(req("/_emdash/admin", basic("test-admin", "パスワード")), creds)).toBeNull();
	});

	it("base64url の資格情報が通る", async () => {
		const creds = { user: "u", password: "??" };
		const header = basic(creds.user, creds.password).replaceAll("+", "-").replaceAll("/", "_");
		expect(header).toContain("_");
		expect(await gateAdminRequest(req("/_emdash/admin", header), creds)).toBeNull();
	});

	it.each([
		["パスワード違い", basic(CREDS.user, "wrong-password")],
		["ユーザー違い", basic("admin", CREDS.password)],
		["パスワードの末尾違い", basic(CREDS.user, `${CREDS.password}x`)],
		["パスワードの先頭一致", basic(CREDS.user, CREDS.password.slice(0, 5))],
		["空の資格情報", basic("", "")],
		["Bearer", "Bearer ec_pat_dummy"],
		["Basic だけ", "Basic"],
		["base64 でない", "Basic !!!!"],
		["コロンが無い", `Basic ${btoa("test-adminpassword")}`],
		["UTF-8 でない", `Basic ${btoa("\xff\xfe:\xff")}`],
	])("%s は 401", async (_label, header) => {
		expect((await gateAdminRequest(req("/_emdash/admin", header), CREDS))?.status).toBe(401);
	});

	it("コロンの無い資格情報は、区切りを足した解釈では通さない", async () => {
		// `indexOf` の -1 を弾く分岐を外すと、user "ab"・password "abc" として誤って通る形
		const creds = { user: "ab", password: "abc" };
		const header = basicBytes(new TextEncoder().encode("abc"));
		expect((await gateAdminRequest(req("/_emdash/admin", header), creds))?.status).toBe(401);
	});

	it("UTF-8 として不正なバイトは、置換文字の資格情報として通さない", async () => {
		// `fatal: true` を外すと 0xff が U+FFFD になり、パスワード "�" として誤って通る形
		const prefix = new TextEncoder().encode("test-admin:");
		const header = basicBytes(new Uint8Array([...prefix, 0xff]));
		const creds = { user: "test-admin", password: "�" };
		expect((await gateAdminRequest(req("/_emdash/admin", header), creds))?.status).toBe(401);
	});

	it.each([
		["両方無い", { user: undefined, password: undefined }],
		["パスワードが無い", { user: "test-admin", password: undefined }],
		["ユーザーが無い", { user: undefined, password: CREDS.password }],
		["パスワードが空白", { user: "test-admin", password: "   " }],
		["ユーザーが空", { user: "", password: CREDS.password }],
	])("secret が%sなら、どんな認証でも 401（fail closed）", async (_label, creds) => {
		expect((await gateAdminRequest(req("/_emdash/admin"), creds))?.status).toBe(401);
		expect((await gateAdminRequest(req("/_emdash/admin", basic("", "")), creds))?.status).toBe(401);
		expect((await gateAdminRequest(req("/_emdash/admin", basic("test-admin", CREDS.password)), creds))?.status).toBe(401);
	});

	it("secret が無いときの 401 は、使えない認証を求めない（WWW-Authenticate なし）", async () => {
		const res = await gateAdminRequest(req("/_emdash/admin"), { user: undefined, password: undefined });
		expect(res?.headers.get("WWW-Authenticate")).toBeNull();
	});

	it("secret の前後の空白は無視する（改行付きで入れても本物の認証が通る）", async () => {
		const creds = { user: "test-admin\n", password: `${CREDS.password}\n` };
		expect(await gateAdminRequest(req("/_emdash/admin", basic("test-admin", CREDS.password)), creds)).toBeNull();
	});
});
