import handler, { createScheduledHandler, PluginBridge } from "@emdash-cms/cloudflare/worker";
import { gateAdminRequest } from "./utils/admin-basic-auth";

export { PluginBridge };

// 管理画面（/_emdash 以下）の Basic 認証は、Astro の middleware ではなくここで掛ける。EmDash の
// 入口は、co-editing の WebSocket を Astro の前で Durable Object に渡すので、middleware だけでは
// その経路が塞げない。Worker の fetch が一番外側で、全部の要求はここを通る。止めるのは管理画面の
// パスだけで、公開ページと公開画像の読み取りは EmDash 側へ渡す（docs/decisions/admin-basic-auth.md）
export default {
	...handler,
	async fetch(request, env, ctx) {
		const vars: Record<string, unknown> = env && typeof env === "object" ? { ...env } : {};
		const credentials = {
			user: typeof vars.ADMIN_BASIC_USER === "string" ? vars.ADMIN_BASIC_USER : undefined,
			password: typeof vars.ADMIN_BASIC_PASSWORD === "string" ? vars.ADMIN_BASIC_PASSWORD : undefined,
		};
		const denied = await gateAdminRequest(request, credentials);
		if (denied) return denied;
		if (!handler.fetch) throw new Error("The EmDash handler has no fetch");
		return handler.fetch(request, env, ctx);
	},
	scheduled: createScheduledHandler(),
} satisfies ExportedHandler;
