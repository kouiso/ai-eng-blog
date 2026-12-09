import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	handlerFetch: vi.fn(),
}));

vi.mock("@emdash-cms/cloudflare/worker", () => {
	class PluginBridge {}
	return {
		default: { fetch: mocks.handlerFetch },
		createScheduledHandler: vi.fn(() => vi.fn()),
		PluginBridge,
	};
});

import worker from "../src/worker";

const ORIGIN = "https://ai-eng-blog.kouiso.workers.dev";
const CREDS = { user: "test-admin", password: "dummy-pass-01234567" };

function basic(user: string, password: string): string {
	const bytes = new TextEncoder().encode(`${user}:${password}`);
	return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

function request(path: string, options: { authorization?: string; upgradeWebSocket?: boolean; method?: string } = {}): Request {
	const headers = new Headers();
	if (options.authorization) headers.set("Authorization", options.authorization);
	if (options.upgradeWebSocket) headers.set("Upgrade", "websocket");
	return new Request(`${ORIGIN}${path}`, { method: options.method ?? "GET", headers });
}

type WorkerFetch = NonNullable<typeof worker.fetch>;
type WorkerRequest = Parameters<WorkerFetch>[0];
type WorkerEnv = Parameters<WorkerFetch>[1];
type WorkerContext = Parameters<WorkerFetch>[2];

function callWorker(requestToPass: Request, env: Record<string, unknown>) {
	if (!worker.fetch) throw new Error("worker.fetch is missing");
	const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() };
	// 実行時は同じオブジェクトだが、Node の型と Workers の型では Request の cf プロパティの形が違う
	return {
		ctx,
		env,
		responsePromise: worker.fetch(
			requestToPass as unknown as WorkerRequest,
			env as unknown as WorkerEnv,
			ctx as unknown as WorkerContext,
		),
	};
}

describe("src/worker.ts の入口", () => {
	beforeEach(() => {
		mocks.handlerFetch.mockReset();
		mocks.handlerFetch.mockResolvedValue(new Response("ok", { status: 200 }));
	});

	it.each([false, true])(
		"認証の無い /_emdash/admin は 401 で handler.fetch を呼ばない（Upgrade websocket: %s）",
		async (upgradeWebSocket) => {
			const req = request("/_emdash/admin", { upgradeWebSocket });
			const { responsePromise } = callWorker(req, {
				ADMIN_BASIC_USER: CREDS.user,
				ADMIN_BASIC_PASSWORD: CREDS.password,
			});
			const res = await responsePromise;
			expect(res.status).toBe(401);
			expect(res.headers.get("WWW-Authenticate")).toMatch(/^Basic realm=/);
			expect(mocks.handlerFetch).not.toHaveBeenCalled();
		},
	);

	it("正しい認証なら、同じ request・env・ctx で handler.fetch を1回呼ぶ", async () => {
		const req = request("/_emdash/admin", { authorization: basic(CREDS.user, CREDS.password) });
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const { ctx, responsePromise } = callWorker(req, env);
		const res = await responsePromise;
		expect(res.status).toBe(200);
		expect(mocks.handlerFetch).toHaveBeenCalledTimes(1);
		expect(mocks.handlerFetch).toHaveBeenCalledWith(req, env, ctx);
	});

	it("公開のパスは secret が無くても handler.fetch へ渡す", async () => {
		const req = request("/posts");
		const { responsePromise } = callWorker(req, {});
		const res = await responsePromise;
		expect(res.status).toBe(200);
		expect(mocks.handlerFetch).toHaveBeenCalledTimes(1);
	});

	it("公開画像の GET は認証なしで handler.fetch へ渡し、POST は 401 で止める", async () => {
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const getRes = await callWorker(request("/_emdash/api/media/file/01JABCDEF.jpg"), env).responsePromise;
		expect(getRes.status).toBe(200);
		expect(mocks.handlerFetch).toHaveBeenCalledTimes(1);

		mocks.handlerFetch.mockClear();
		const postRes = await callWorker(request("/_emdash/api/media/file/01JABCDEF.jpg", { method: "POST" }), env).responsePromise;
		expect(postRes.status).toBe(401);
		expect(mocks.handlerFetch).not.toHaveBeenCalled();
	});

	it.each(["/_emdash/admin/device", "/_emdash/api/auth/me"])(
		"device authorization に必要な %s は認証なしで handler.fetch へ渡す",
		async (path) => {
			const res = await callWorker(request(path), {
				ADMIN_BASIC_USER: CREDS.user,
				ADMIN_BASIC_PASSWORD: CREDS.password,
			}).responsePromise;
			expect(res.status).toBe(200);
			expect(mocks.handlerFetch).toHaveBeenCalledTimes(1);
			mocks.handlerFetch.mockClear();
		},
	);

	it("認証なしの MCP POST は EmDash の Bearer 判定へ渡す", async () => {
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const res = await callWorker(request("/_emdash/api/mcp", { method: "POST" }), env).responsePromise;
		expect(res.status).toBe(200);
		expect(mocks.handlerFetch).toHaveBeenCalledTimes(1);
	});

	it("Bearer を伴う管理 API は token 検証を EmDash へ任せて渡す", async () => {
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const res = await callWorker(request("/_emdash/api/content/posts/01JABCDEF", { authorization: "Bearer ec_pat_dummy" }), env).responsePromise;
		expect(res.status).toBe(200);
		expect(mocks.handlerFetch).toHaveBeenCalledTimes(1);
	});

	it("Bearer を伴う日本語 slug の content API は符号化のまま handler.fetch へ渡す", async () => {
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const res = await callWorker(
			request("/_emdash/api/content/posts/%E7%94%9F%E6%88%90ai", { authorization: "Bearer ec_pat_dummy" }),
			env,
		).responsePromise;
		expect(res.status).toBe(200);
		expect(mocks.handlerFetch).toHaveBeenCalledTimes(1);
	});

	it("EmDash が解釈しない bearer 表記では session 認証へ落とさず 401", async () => {
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const res = await callWorker(request("/_emdash/api/admin/users", { authorization: "bearer ec_pat_dummy" }), env).responsePromise;
		expect(res.status).toBe(401);
		expect(mocks.handlerFetch).not.toHaveBeenCalled();
	});

	it("符号化で backup へ解決する settings API は scope 判定のずれを防ぐため 401", async () => {
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const res = await callWorker(
			request("/_emdash/api/settings/%62ackups/export", { authorization: "Bearer ec_pat_dummy" }),
			env,
		).responsePromise;
		expect(res.status).toBe(401);
		expect(mocks.handlerFetch).not.toHaveBeenCalled();
	});

	it("auth/me の POST は device consent の読み取りに不要なので 401", async () => {
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const res = await callWorker(request("/_emdash/api/auth/me", { method: "POST" }), env).responsePromise;
		expect(res.status).toBe(401);
		expect(mocks.handlerFetch).not.toHaveBeenCalled();
	});

	it("Bearer を伴っても setup API は 401 で handler.fetch を呼ばない", async () => {
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const res = await callWorker(request("/_emdash/api/setup/status", { authorization: "Bearer ec_pat_dummy" }), env).responsePromise;
		expect(res.status).toBe(401);
		expect(mocks.handlerFetch).not.toHaveBeenCalled();
	});

	it("co-editing の websocket room は Bearer を伴っても 401 で handler.fetch を呼ばない", async () => {
		const env = {
			ADMIN_BASIC_USER: CREDS.user,
			ADMIN_BASIC_PASSWORD: CREDS.password,
		};
		const res = await callWorker(
			request("/_emdash/api/content/posts/01JABCDEF/room", {
				authorization: "Bearer ec_pat_dummy",
				upgradeWebSocket: true,
			}),
			env,
		).responsePromise;
		expect(res.status).toBe(401);
		expect(mocks.handlerFetch).not.toHaveBeenCalled();
	});
});
