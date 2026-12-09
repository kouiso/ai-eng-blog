/**
 * 管理画面まわり（/_emdash 以下。公開画像の読み取りだけ除く）に掛ける Basic 認証。
 *
 * 初回セットアップが済む前の EmDash は、最初に終えた人が管理者になる。パスキーの登録まで
 * 誰にでも開いているので、その手前で Worker の入口を塞ぐ。公開のページ（トップ・記事・robots・
 * sitemap・og 画像・/api/subscribe）には掛けない。
 *
 * 資格情報は Worker の secret（ADMIN_BASIC_USER、ADMIN_BASIC_PASSWORD）から読む。どちらかが
 * 無いか空のときは、誰も通さない（fail closed）。
 */

const ADMIN_PREFIX = "/_emdash";
const REALM = "ai-eng-blog admin";
const MAX_DECODE_ROUNDS = 8;
// 公開記事の画像（R2 のアップロード）の読み取り。EmDash の保存名は ULID と拡張子で、符号化は要らない。
// 符号化を含むパスは、外し方で別の経路に化けうるので、ここでは免除せず管理画面と同じ扱いにする
const PUBLIC_MEDIA_PATH = /^\/_emdash\/api\/media\/file\/[A-Za-z0-9._-]+$/;

// EmDash が認証プロトコルとして public にしている endpoint だけを外側の Basic から外す。
// setup と passkey 登録はここに入れない。 prefix ではなく exact にし、将来増える管理 API を
// うっかり公開しないようにする
const PUBLIC_AUTH_PROTOCOL_PATHS = new Set([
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
	"/_emdash/api/auth/mode",
	"/_emdash/api/auth/passkey/options",
	"/_emdash/api/auth/passkey/verify",
]);

export interface AdminBasicCredentials {
	user: string | undefined;
	password: string | undefined;
}

/**
 * パスが /_emdash 以下かどうかを、ルーターに見える形に直して判定する。
 * Astro はパーセントエンコード（`%5F` などの符号化）を外したパスで経路を選ぶので、
 * `/%5Femdash/admin` や `//_emdash/admin`、`/_EMDASH/admin`、`/x/%252e%252e/_emdash/admin` も
 * 管理画面として扱う。正規化したパスに `/_emdash/` が含まれていれば管理画面とみなす。
 * co-editing の WebSocket は前に別のパスが付いた形でも EmDash の入口で部屋へ振り分けられるためだ。
 * 外し方が壊れているパスは、判定できないので管理画面側に倒す。
 */
function normalizePath(pathname: string): string | null {
	let path = pathname;
	let settled = false;
	for (let i = 0; i < MAX_DECODE_ROUNDS; i++) {
		let decoded: string;
		try {
			decoded = decodeURIComponent(path);
		} catch {
			return null;
		}
		if (decoded === path) {
			settled = true;
			break;
		}
		path = decoded;
	}
	if (!settled) return null;
	const segments: string[] = [];
	for (const segment of path.replaceAll("\\", "/").split("/")) {
		if (segment === "" || segment === ".") continue;
		if (segment === "..") segments.pop();
		else segments.push(segment.toLowerCase());
	}
	return `/${segments.join("/")}`;
}

export function isAdminPath(pathname: string): boolean {
	const normalized = normalizePath(pathname);
	// 外し方が壊れているパスや何重にも符号化したパスは、Astro がさらに外して管理 API に
	// 振り分けうる。判定できないものを公開扱いにせず、管理画面側に倒す
	if (normalized === null) return true;
	return normalized === ADMIN_PREFIX || normalized.includes(`${ADMIN_PREFIX}/`);
}

async function sha256(value: string): Promise<Uint8Array> {
	return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

/**
 * ユーザー名とパスワードは、それぞれ SHA-256 にしてから比べる。比べる時間は入力によって
 * 変わらないよう、差を最後まで OR でためる。長さの違いが漏れないのも、両辺がハッシュで
 * 同じ長さになるためだ。Node の試験でも Workers でも同じ式で動く。
 */
async function equalsConstantTime(a: string, b: string): Promise<boolean> {
	const [da, db] = await Promise.all([sha256(a), sha256(b)]);
	let diff = da.length ^ db.length;
	for (let i = 0; i < da.length; i++) diff |= (da[i] ?? 0) ^ (db[i] ?? 0);
	return diff === 0;
}

function parseBasic(header: string | null): { user: string; password: string } | null {
	if (!header) return null;
	const match = /^basic +([A-Za-z0-9+/_-]+=*)$/i.exec(header.trim());
	if (!match?.[1]) return null;
	let decoded: string;
	try {
		const binary = atob(match[1].replaceAll("-", "+").replaceAll("_", "/"));
		decoded = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
	} catch {
		return null;
	}
	const colon = decoded.indexOf(":");
	if (colon < 0) return null;
	return { user: decoded.slice(0, colon), password: decoded.slice(colon + 1) };
}

function deny(configured: boolean): Response {
	const headers = new Headers({
		"Cache-Control": "no-store",
		"Content-Type": "text/plain; charset=utf-8",
	});
	if (configured) headers.set("WWW-Authenticate", `Basic realm="${REALM}", charset="UTF-8"`);
	return new Response("Unauthorized", { status: 401, headers });
}

/**
 * 公開記事の画像の読み取り（GET と HEAD の /_emdash/api/media/file/<保存名>）だけを指す。
 * アップロード、削除、管理 API は含まない。
 */
export function isPublicMediaRead(method: string, pathname: string): boolean {
	return (method === "GET" || method === "HEAD") && PUBLIC_MEDIA_PATH.test(pathname);
}

function isSetupApiPath(normalizedPath: string): boolean {
	return normalizedPath === "/_emdash/api/setup" || normalizedPath.startsWith("/_emdash/api/setup/");
}

function isAdminApiPath(normalizedPath: string): boolean {
	return normalizedPath === "/_emdash/api" || normalizedPath.startsWith("/_emdash/api/");
}

function isAuthApiPath(normalizedPath: string): boolean {
	return normalizedPath === "/_emdash/api/auth" || normalizedPath.startsWith("/_emdash/api/auth/");
}

function isCoEditingRoomPath(normalizedPath: string): boolean {
	return /^\/_emdash\/api\/content\/[^/]+\/[^/]+\/room$/.test(normalizedPath);
}

function hasBearerAuthorization(header: string | null): boolean {
	// EmDash の Bearer 判定は大文字小文字を区別する。ここだけ広く認めると、EmDash 側では
	// Bearer 不明のまま session cookie へ落ち、外側 Basic を越えた管理 API になる
	return header !== null && header.startsWith("Bearer ") && header.length > "Bearer ".length;
}

function decodePathSegment(segment: string): string | null {
	let current = segment;
	let settled = false;
	for (let i = 0; i < MAX_DECODE_ROUNDS; i++) {
		let decoded: string;
		try {
			decoded = decodeURIComponent(current);
		} catch {
			return null;
		}
		if (decoded === current) {
			settled = true;
			break;
		}
		current = decoded;
	}
	return settled ? current : null;
}

function isEncodedContentItemPath(pathname: string, normalizedPath: string): boolean {
	const rawSegments = pathname.toLowerCase().split("/").slice(1);
	const normalizedSegments = normalizedPath.split("/").slice(1);
	if (rawSegments.length !== normalizedSegments.length || rawSegments.length < 5) return false;
	if (normalizedSegments[0] !== "_emdash" || normalizedSegments[1] !== "api" || normalizedSegments[2] !== "content") {
		return false;
	}
	for (let i = 0; i < rawSegments.length; i++) {
		const raw = rawSegments[i];
		const normalized = normalizedSegments[i];
		if (raw === undefined || normalized === undefined || raw === "") return false;
		// content item の id だけは Unicode slug を運ぶ。scope は `/content` の prefix で決まり、
		// id は操作と scope の境界を決めないので、符号化された文字列を復号後の同じ id として通す
		if (i === 4) {
			const decoded = decodePathSegment(raw);
			if (decoded === null || decoded.toLowerCase() !== normalized) return false;
			// 復号で区切りや巡回へ化ける id は、Astro の経路解決と EmDash の見え方をずらすので通さない
			if (decoded.includes("/") || decoded.includes("\\") || decoded === "." || decoded === "..") return false;
			continue;
		}
		// collection や publish など経路を決める部分は、符号化した形を canonical として扱わない
		if (raw !== normalized) return false;
	}
	return true;
}

function hasCanonicalBearerApiPath(pathname: string, normalizedPath: string): boolean {
	return pathname.toLowerCase() === normalizedPath || isEncodedContentItemPath(pathname, normalizedPath);
}

/**
 * 管理画面のパスで認証が通らなければ 401 の Response を返す。通すとき、公開のパスのとき、
 * 公開の画像の読み取りのときは null。
 */
export async function gateAdminRequest(request: Request, credentials: AdminBasicCredentials): Promise<Response | null> {
	const { pathname } = new URL(request.url);
	if (isPublicMediaRead(request.method, pathname)) return null;
	if (!isAdminPath(pathname)) return null;

	const normalizedPath = normalizePath(pathname);
	// normalizedPath が null のものは isAdminPath で管理画面側に倒している。ここで公開 endpoint
	// とみなさず、従来どおり Basic へ進める
	if (normalizedPath !== null) {
		if (PUBLIC_AUTH_PROTOCOL_PATHS.has(normalizedPath)) return null;
		// device consent は auth/me でログイン状態を読むだけ。同じ endpoint の POST は
		// 管理者の表示設定を書くので、外側 Basic の外へ出さない
		if (normalizedPath === "/_emdash/api/auth/me" && request.method === "GET") return null;
		// Bearer の中身はここで検証しない。無効 token かどうかまで入口で判断すると、EmDash の
		// token 解決と失効の正本を写すことになる。setup、認証情報の登録、co-editing room は
		// Bearer pass-through に入れず、初回セットアップと管理者のログイン境界を守る。
		// 符号化や冗長な区切りを含むパスは、Astro の経路解決と EmDash の scope 判定がずれうるので通さない。
		// ただし content item の id は Unicode slug を符号化して運ぶので、経路を決める部分が変わらない時だけ認める
		if (
			hasCanonicalBearerApiPath(pathname, normalizedPath) &&
			isAdminApiPath(normalizedPath) &&
			!isSetupApiPath(normalizedPath) &&
			!isAuthApiPath(normalizedPath) &&
			!isCoEditingRoomPath(normalizedPath) &&
			hasBearerAuthorization(request.headers.get("Authorization"))
		) {
			return null;
		}
	}

	const expectedUser = credentials.user?.trim();
	// secret を流し込むときに末尾へ付く改行や空白で、本物の資格情報が通らなくならないよう、両方 trim する
	const expectedPassword = credentials.password?.trim();
	if (!expectedUser || !expectedPassword) return deny(false);

	const given = parseBasic(request.headers.get("Authorization"));
	// 失敗の理由で処理時間が変わらないよう、header が無い時も同じ比較を回す
	const [userOk, passwordOk] = await Promise.all([
		equalsConstantTime(given?.user ?? "", expectedUser),
		equalsConstantTime(given?.password ?? "", expectedPassword),
	]);
	return given && userOk && passwordOk ? null : deny(true);
}
