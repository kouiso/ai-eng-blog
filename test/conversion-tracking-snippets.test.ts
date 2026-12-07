import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";

import { describe, expect, it } from "vitest";

const genericSnippetPath = resolve(
	__dirname,
	"../.claude/skills/conversion-tracking/assets/snippets/generic-ajax-form.js",
);
const thankYouSnippetPath = resolve(
	__dirname,
	"../.claude/skills/conversion-tracking/assets/snippets/thank-you-page.js",
);
const genericSnippet = readFileSync(genericSnippetPath, "utf8");
const thankYouSnippet = readFileSync(thankYouSnippetPath, "utf8");

type ElementOptions = Record<string, string | boolean | undefined>;

interface MockElement {
	nodeType: 1;
	tagName: string;
	id: string;
	className: string;
	textContent: string;
	hidden: boolean;
	parentNode: MockElement | null;
	children: MockElement[];
	getAttribute(name: string): string | null;
	checkValidity(): boolean;
	querySelectorAll(): MockElement[];
}

interface MockTextNode {
	nodeType: 3;
	textContent: string;
	parentNode: MockElement;
}

interface DataLayerEvent {
	event?: string;
	[key: string]: unknown;
}

type Listener = (event: unknown) => void;

function element(tag: string, attrs: ElementOptions = {}): MockElement {
	const el: MockElement = {
		nodeType: 1,
		tagName: tag.toUpperCase(),
		id: typeof attrs.id === "string" ? attrs.id : "",
		className: typeof attrs.className === "string" ? attrs.className : "",
		textContent: typeof attrs.textContent === "string" ? attrs.textContent : "",
		hidden: false,
		parentNode: null,
		children: [],
		getAttribute(name: string) {
			const value = attrs[name];
			return typeof value === "string" ? value : null;
		},
		checkValidity() {
			return attrs.valid !== false;
		},
		querySelectorAll() {
			const found: MockElement[] = [];
			const visit = (node: MockElement) => {
				for (const child of node.children) {
					const cls = child.className || "";
					if (
						child.getAttribute("aria-invalid") === "true" ||
						/(^|\s)(error|is-invalid)(\s|$)/.test(cls) ||
						cls.includes("error")
					) {
						found.push(child);
					}
					visit(child);
				}
			};
			visit(el);
			return found;
		},
	};
	return el;
}

function textNode(text: string, parent: MockElement): MockTextNode {
	return { nodeType: 3, textContent: text, parentNode: parent };
}

function within(node: MockElement | MockTextNode | null, root: MockElement | undefined): boolean {
	let current: MockElement | null = node && node.nodeType === 3 ? node.parentNode : node;
	for (; current; current = current.parentNode) {
		if (current === root) return true;
	}
	return false;
}

interface FakeMutation {
	type: string;
	target?: unknown;
	addedNodes: unknown[];
}

type MutationCallback = (mutations: FakeMutation[]) => void;

function loadGenericPage() {
	const timers: Array<{ id: number; fn: () => void; ms: number }> = [];
	const observers: MockMutationObserver[] = [];
	const listeners: Record<string, Listener[]> = {};
	let nextId = 1;
	const dataLayer: DataLayerEvent[] = [];
	const window = {
		location: { pathname: "/contact" },
		dataLayer,
		setTimeout(fn: () => void, ms: number) {
			const id = nextId++;
			timers.push({ id, fn, ms });
			return id;
		},
		clearTimeout(id: number) {
			const index = timers.findIndex((timer) => timer.id === id);
			if (index >= 0) timers.splice(index, 1);
		},
	};
	const document = {
		readyState: "complete",
		addEventListener(type: string, fn: Listener) {
			(listeners[type] = listeners[type] || []).push(fn);
		},
	};
	class MockMutationObserver {
		callback: MutationCallback;
		target?: MockElement;
		options?: { childList?: boolean; attributes?: boolean; characterData?: boolean };

		constructor(callback: MutationCallback) {
			this.callback = callback;
		}
		observe(target: MockElement, options: { childList?: boolean; attributes?: boolean; characterData?: boolean }) {
			this.target = target;
			this.options = options;
			observers.push(this);
		}
		disconnect() {
			const index = observers.indexOf(this);
			if (index >= 0) observers.splice(index, 1);
		}
	}
	const context = vm.createContext({
		window,
		document,
		MutationObserver: MockMutationObserver,
		setTimeout: window.setTimeout,
		clearTimeout: window.clearTimeout,
	});
	vm.runInContext(genericSnippet, context, { filename: genericSnippetPath });

	const notify = (target: MockElement | MockTextNode, mutation: { type: string; addedNodes?: unknown[] }) => {
		for (const observer of observers.slice()) {
			if (!within(target, observer.target)) continue;
			if (mutation.type === "childList" && !observer.options?.childList) continue;
			if (mutation.type === "attributes" && !observer.options?.attributes) continue;
			if (mutation.type === "characterData" && !observer.options?.characterData) continue;
			observer.callback([{ addedNodes: [], ...mutation, target }]);
		}
	};

	return {
		dataLayer: window.dataLayer,
		submit(form: MockElement) {
			const event = { type: "submit", target: form, defaultPrevented: true };
			for (const fn of listeners.submit || []) fn(event);
		},
		appendChild(parent: MockElement, child: MockElement) {
			child.parentNode = parent;
			parent.children.push(child);
			notify(parent, { type: "childList", addedNodes: [child] });
		},
		writeText(el: MockElement, text: string) {
			el.textContent = text;
			const node = textNode(text, el);
			notify(el, { type: "childList", addedNodes: [node] });
		},
		changeText(el: MockElement, text: string) {
			el.textContent = text;
			notify(textNode(text, el), { type: "characterData" });
		},
		elapse(ms: number) {
			for (const timer of timers.splice(0)) if (timer.ms <= ms) timer.fn();
		},
	};
}

function renderGeneric({
	response,
	mutateExisting,
}: {
	response: "success-alert" | "error-alert" | "success-text";
	mutateExisting?: "write" | "change";
}) {
	const page = loadGenericPage();
	const container = element("div");
	const form = element("form", { id: "contact", name: "contact" });
	page.appendChild(container, form);
	let status: MockElement | null = null;
	if (mutateExisting) {
		status = element("p", { role: "status", textContent: "" });
		page.appendChild(form, status);
	}
	page.submit(form);

	if (response === "success-alert") {
		page.appendChild(form, element("div", { role: "alert", className: "success", textContent: "Thank you" }));
	} else if (response === "error-alert") {
		page.appendChild(form, element("div", { role: "alert", className: "error", textContent: "Please enter a valid email address." }));
	} else if (response === "success-text" && status) {
		if (mutateExisting === "write") page.writeText(status, "Thank you");
		if (mutateExisting === "change") page.changeText(status, "Thank you");
	}
	page.elapse(8000);
	return page.dataLayer.filter((event) => event.event === "form_submitted").length;
}

describe("conversion-tracking generic-ajax-form.js", () => {
	it("role=alert の成功通知をエラーと誤判定せず成果にする", () => {
		expect(renderGeneric({ response: "success-alert" })).toBe(1);
	});

	it("明示的な error class を持つ role=alert は拒否として成果にしない", () => {
		expect(renderGeneric({ response: "error-alert" })).toBe(0);
	});

	it("既存の通知欄へ追加されたテキストノードの親要素を成功判定する", () => {
		expect(renderGeneric({ response: "success-text", mutateExisting: "write" })).toBe(1);
	});

	it("既存テキストの characterData 更新でも親要素を成功判定する", () => {
		expect(renderGeneric({ response: "success-text", mutateExisting: "change" })).toBe(1);
	});

	function submitWithExistingSuccessStatus() {
		const page = loadGenericPage();
		const container = element("div");
		const form = element("form", { id: "contact", name: "contact" });
		page.appendChild(container, form);
		const status = element("p", { className: "success-message", textContent: "" });
		page.appendChild(form, status);
		page.submit(form);
		return { page, status };
	}

	it("成功クラスの通知欄が送信中の文言では発火せず、後の成功文言で発火する", () => {
		const { page, status } = submitWithExistingSuccessStatus();
		page.changeText(status, "Submitting…");
		expect(page.dataLayer.filter((event) => event.event === "form_submitted")).toHaveLength(0);
		page.changeText(status, "Thank you");
		expect(page.dataLayer.filter((event) => event.event === "form_submitted")).toHaveLength(1);
	});

	it("送信中の文言のあとに拒否の文言が出た場合は発火しない", () => {
		const { page, status } = submitWithExistingSuccessStatus();
		page.changeText(status, "Submitting…");
		page.changeText(status, "Please try again");
		page.elapse(8000);
		expect(page.dataLayer.filter((event) => event.event === "form_submitted")).toHaveLength(0);
	});

	it("非表示の成功要素だけでは発火しない", () => {
		const page = loadGenericPage();
		const container = element("div");
		const form = element("form", { id: "contact", name: "contact" });
		page.appendChild(container, form);
		page.submit(form);
		const hiddenSuccess = element("div", { className: "success-message", textContent: "Thank you" });
		hiddenSuccess.hidden = true;
		page.appendChild(form, hiddenSuccess);
		page.elapse(8000);
		expect(page.dataLayer.filter((event) => event.event === "form_submitted")).toHaveLength(0);
	});

	it("親が非表示なら中の表示された成功要素では発火しない", () => {
		const page = loadGenericPage();
		const container = element("div");
		const form = element("form", { id: "contact", name: "contact" });
		page.appendChild(container, form);
		page.submit(form);
		const hiddenWrap = element("div");
		hiddenWrap.hidden = true;
		page.appendChild(form, hiddenWrap);
		page.appendChild(hiddenWrap, element("div", { className: "success-message", textContent: "Thank you" }));
		page.elapse(8000);
		expect(page.dataLayer.filter((event) => event.event === "form_submitted")).toHaveLength(0);
	});

	it("success クラスの完了通知に required を含む文があっても成果にする", () => {
		const page = loadGenericPage();
		const container = element("div");
		const form = element("form", { id: "contact", name: "contact" });
		page.appendChild(container, form);
		page.submit(form);
		page.appendChild(form, element("div", { className: "success", textContent: "Thanks! No further action is required." }));
		page.elapse(8000);
		expect(page.dataLayer.filter((event) => event.event === "form_submitted")).toHaveLength(1);
	});

	it("success クラスのまま必須エラーを出す状態欄は成果にしない", () => {
		const page = loadGenericPage();
		const container = element("div");
		const form = element("form", { id: "contact", name: "contact" });
		page.appendChild(container, form);
		page.submit(form);
		page.appendChild(form, element("div", { className: "success", textContent: "Email is required" }));
		page.elapse(8000);
		expect(page.dataLayer.filter((event) => event.event === "form_submitted")).toHaveLength(0);
	});

	it("success クラスで error の語を出す状態欄は成果にしない", () => {
		const page = loadGenericPage();
		const container = element("div");
		const form = element("form", { id: "contact", name: "contact" });
		page.appendChild(container, form);
		page.submit(form);
		page.appendChild(form, element("div", { className: "success", textContent: "An error occurred. Please try again" }));
		page.elapse(8000);
		expect(page.dataLayer.filter((event) => event.event === "form_submitted")).toHaveLength(0);
	});

	it("クラスの無い欄の this field is required は成果にしない", () => {
		const page = loadGenericPage();
		const container = element("div");
		const form = element("form", { id: "contact", name: "contact" });
		page.appendChild(container, form);
		page.submit(form);
		page.appendChild(form, element("div", { textContent: "this field is required" }));
		page.elapse(8000);
		expect(page.dataLayer.filter((event) => event.event === "form_submitted")).toHaveLength(0);
	});
});

function createSessionStorage() {
	const values = new Map<string, string>();
	return {
		getItem(key: string) {
			return values.has(key) ? values.get(key) ?? null : null;
		},
		setItem(key: string, value: string) {
			values.set(key, String(value));
		},
		removeItem(key: string) {
			values.delete(key);
		},
		values,
	};
}

function openThankYouTab(code = thankYouSnippet) {
	const sessionStorage = createSessionStorage();
	return {
		sessionStorage,
		load(pathname: string, navigationType = "navigate", readyState = "complete") {
			const timers: Array<() => void> = [];
			const listeners: Record<string, Listener[]> = {};
			const docListeners: Record<string, Listener[]> = {};
			const location = { pathname };
			const dataLayer: DataLayerEvent[] = [];
			const window = {
				location,
				dataLayer,
				sessionStorage,
				history: {
					pushState(_state: unknown, _title: unknown, url: string) {
						location.pathname = url;
					},
					replaceState(_state: unknown, _title: unknown, url: string) {
						location.pathname = url;
					},
				},
				performance: {
					getEntriesByType: (type: string) => (type === "navigation" ? [{ type: navigationType }] : []),
				},
				addEventListener(type: string, fn: Listener) {
					(listeners[type] = listeners[type] || []).push(fn);
				},
			};
			const document = {
				readyState,
				addEventListener(type: string, fn: Listener) {
					(docListeners[type] = docListeners[type] || []).push(fn);
				},
			};
			const context = vm.createContext({
				window,
				document,
				setTimeout(fn: () => void) {
					timers.push(fn);
					return timers.length;
				},
				clearTimeout() {},
			});
			vm.runInContext(code, context, { filename: thankYouSnippetPath });
			const flush = () => {
				for (const fn of timers.splice(0)) fn();
			};
			flush();
			return {
				count: () => window.dataLayer.filter((event) => event.event === "thank_you_page_view").length,
				submit(valid = true, defaultPrevented = false) {
					const form = { tagName: "FORM", checkValidity: () => valid };
					for (const fn of docListeners.submit || []) fn({ target: form, defaultPrevented });
				},
				pushState(url: string) {
					window.history.pushState({}, "", url);
					flush();
				},
				replaceState(url: string) {
					window.history.replaceState({}, "", url);
					flush();
				},
				domReady() {
					for (const fn of docListeners.DOMContentLoaded || []) fn({});
					flush();
				},
				popstateTo(url: string) {
					location.pathname = url;
					for (const fn of listeners.popstate || []) fn({});
					flush();
				},
			};
		},
	};
}

describe("conversion-tracking thank-you-page.js", () => {
	it("送信を伴わない確認ページへの直接訪問は成果にしない", () => {
		const tab = openThankYouTab();
		expect(tab.load("/thank-you", "navigate").count()).toBe(0);
	});

	it("同じタブの有効なフォーム送信のあとの確認ページは1回成果にする", () => {
		const tab = openThankYouTab();
		const formPage = tab.load("/contact", "navigate");
		formPage.submit();
		expect(tab.load("/thank-you", "navigate").count()).toBe(1);
	});

	it("無効なフォーム送信では引き継ぎを残さない", () => {
		const tab = openThankYouTab();
		const formPage = tab.load("/contact", "navigate");
		formPage.submit(false);
		expect(tab.load("/thank-you", "navigate").count()).toBe(0);
	});

	it("preventDefault された SPA の送信でも引き継ぎを残し確認ページを1回数える", () => {
		const tab = openThankYouTab();
		const page = tab.load("/contact", "navigate");
		page.submit(true, true);
		page.pushState("/thank-you");
		expect(page.count()).toBe(1);
	});

	it("送信の引き継ぎは1回だけ使い、再読み込みでは再計上しない", () => {
		const tab = openThankYouTab();
		const formPage = tab.load("/contact", "navigate");
		formPage.submit();
		expect(tab.load("/thank-you", "navigate").count()).toBe(1);
		expect(tab.load("/thank-you", "reload").count()).toBe(0);
	});

	it("送信後に別ページへ行った場合は引き継ぎを破棄し、後の直接訪問に使わない", () => {
		const tab = openThankYouTab();
		const formPage = tab.load("/contact", "navigate");
		formPage.submit();
		expect(tab.load("/pricing", "navigate").count()).toBe(0);
		expect(tab.load("/thank-you", "navigate").count()).toBe(0);
	});

	it("120 秒を過ぎた引き継ぎは確認ページへ使わない", () => {
		const tab = openThankYouTab();
		tab.sessionStorage.setItem("__ctThankYouSubmitV1", JSON.stringify({ time: Date.now() - 120001, path: "/contact" }));
		expect(tab.load("/thank-you", "navigate").count()).toBe(0);
	});

	it("SPA のフォーム送信後の確認ページ遷移を1回数え、戻る操作では再計上しない", () => {
		const tab = openThankYouTab();
		const page = tab.load("/contact", "navigate");
		page.submit(true, true);
		page.pushState("/thank-you");
		expect(page.count()).toBe(1);
		page.pushState("/pricing");
		page.popstateTo("/thank-you");
		expect(page.count()).toBe(1);
	});
});
