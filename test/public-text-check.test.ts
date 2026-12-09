// public-text-check のテスト（#3 の 1）。判定の本体は brain #110 の写し（Python）で、
// ここでは写しの一致、規則名だけを返すこと、イベントごとの通知の作り分けを確かめる。
// 秘密の形の例は、検査ツールに本物と間違われないよう文字をつないで作る（どれも作り物）。
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';

const require = createRequire(import.meta.url);
type SourceFile = { path: string; sha256: string };
type SourceMetadata = { status: string; repo: string; issue: number; commit: string; files: SourceFile[] };
const caller: any = require('../.github/scripts/text-checks-caller.cjs');
const config: { marker: string } = require('../.github/text-checks.config.json');
const source: SourceMetadata = require('../.github/text-checks.source.json');

const ROOT = path.resolve(import.meta.dirname, '..');
const join = (...parts: string[]) => parts.join('');

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

describe('写しのずれ検査（brain #110 の本体）', () => {
  test('元のリポと固定したコミットが書いてある', () => {
    expect(source.status).toBe('vendored');
    expect(source.repo).toBe('kouiso/brain');
    expect(source.issue).toBe(110);
    expect(source.commit).toMatch(/^[0-9a-f]{40}$/);
  });

  test.each(source.files.map((f): [string, SourceFile] => [f.path, f]))('%s が写したときの中身と一致する', (_p: string, f: SourceFile) => {
    const actual = createHash('sha256').update(readFileSync(path.join(ROOT, f.path))).digest('hex');
    expect(actual).toBe(f.sha256);
  });

  test('写しの置き場所には、記録にないファイルが無い', () => {
    const listed = source.files.map((f) => f.path).sort();
    const present = listFiles(caller.CHECKS_DIR)
      .map((p: string) => path.relative(ROOT, p))
      .filter((p: string) => !p.includes('__pycache__'))
      .sort();
    expect(present).toEqual(listed);
  });
});

describe('公開内容チェック（呼び出し側）', () => {
  test('普通の本文は緑', () => {
    expect(caller.runPublicCheck('公開してよい本文です')).toMatchObject({ ok: true, hits: [] });
  });

  test('秘密らしい形とメールアドレスは規則名と行番号だけで返す', () => {
    const token = join('ghp_', '1234567890abcdef');
    const body = `1行目\n2行目 ${token}\n3行目 someone@example.com`;
    const r = caller.runPublicCheck(body);
    expect(r.ok).toBe(false);
    const text = caller.formatReport('public', r, config, 'public-body');
    expect(text).toContain('公開内容チェック: 要確認');
    expect(text).toContain('2行目');
    expect(text).toContain('3行目');
    expect(text).not.toContain(token);
    expect(text).not.toContain('someone@example.com');
  });

  test('追加の禁止語は一時ファイルで渡し、語そのものは通知へ出さない', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'public-text-extra-'));
    try {
      const extraFile = caller.writeExtraFile('customer-code-word\n', dir);
      const r = caller.runPublicCheck('customer-code-word を書く', { extraFile });
      expect(r.ok).toBe(false);
      const text = caller.formatReport('public', r, config, 'public-body');
      expect(text).toContain('追加の禁止語');
      expect(text).not.toContain('customer-code-word');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('持ち主の規則は番号だけで知らせ、読めない時は赤にする', () => {
    const owner = caller.loadOwnerRules(JSON.stringify([{ id: 'customer-secret-name', pattern: 'customer-[0-9]+' }]));
    const hit = caller.runPublicCheck('customer-123 について書く', { ownerRules: owner });
    expect(hit.ok).toBe(false);
    expect(hit.hits.some((h: { rule: string }) => h.rule === '持ち主の規則 1 番目')).toBe(true);
    expect(JSON.stringify(hit.hits)).not.toContain('customer-secret-name');

    const unreadable = caller.runPublicCheck('customer-123 について書く', { ownerRules: caller.loadOwnerRules('{broken') });
    expect(unreadable.ok).toBe(false);
    expect(unreadable.hits).toEqual([{ rule: '持ち主の規則を読めません', line: null, count: 1 }]);
  });
});

describe('イベントと通知', () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'public-text-check-'));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));
  const BOT = 'github-actions[bot]';

  type FakeComment = { id: number; body: string; user: { login: string } };
  type FakeErrorOptions = { updateError?: Error; createError?: Error; deleteError?: Error };
  function fakeGithub(existing: FakeComment[] = [], { updateError, createError, deleteError }: FakeErrorOptions = {}) {
    const calls: { paginate: number; create: any[]; update: any[]; del: any[] } = { paginate: 0, create: [], update: [], del: [] };
    return {
      calls,
      paginate: async () => {
        calls.paginate += 1;
        return existing;
      },
      rest: {
        issues: {
          listComments: () => {},
          createComment: async (a: any) => {
            if (createError) throw createError;
            calls.create.push(a);
          },
          updateComment: async (a: any) => {
            if (updateError) throw updateError;
            calls.update.push(a);
          },
          deleteComment: async (a: any) => {
            if (deleteError) throw deleteError;
            calls.del.push(a);
          },
        },
      },
    };
  }

  function fakeCore() {
    const log: { info: string[]; warning: string[]; failed: string[] } = { info: [], warning: [], failed: [] };
    return {
      log,
      info: (m: string) => log.info.push(m),
      warning: (m: string) => log.warning.push(m),
      setFailed: (m: string) => log.failed.push(m),
    };
  }

  const context = (eventName: string, payload: any) => ({ eventName, payload, repo: { owner: 'o', repo: 'r' } });
  const commentEvent = (login: string, body: string, id = 11) =>
    context('issue_comment', { action: 'created', issue: { number: 5 }, comment: { id, body, user: { login } } });

  async function run(ctx: any, { github = fakeGithub(), env = {} }: { github?: ReturnType<typeof fakeGithub>; env?: Record<string, string> } = {}) {
    const core = fakeCore();
    await caller.runTextChecks({ github, core, context: ctx, env: { RUNNER_TEMP: tmp, ...env } });
    return { github, core };
  }

  test('issue と PR の本文は、公開内容チェックと書き方チェックに必要な対象情報を持つ', () => {
    const issue = caller.describeEvent('issues', {
      action: 'opened', issue: { number: 1, body: 'x', user: { login: 'u' }, labels: [], title: 't' },
    });
    const pr = caller.describeEvent('pull_request_target', {
      action: 'opened', pull_request: { number: 2, body: 'x', user: { login: 'u' }, draft: false },
    });
    expect(issue.key).toBe('public-body');
    expect(pr.key).toBe('public-body');
    expect(issue.kind).toBe('issue');
    expect(pr.kind).toBe('pull_request');
    expect(pr.draft).toBe(false);
  });

  test('自分の通知は検査せず、API も呼ばない', async () => {
    const own = commentEvent(BOT, `${config.marker}:public-comment-1\n公開内容チェック: 要確認`);
    const { github, core } = await run(own);
    expect(github.calls.paginate).toBe(0);
    expect(core.log.failed).toEqual([]);
  });

  test('許可したボットの定型文は対象外、未知のボットは検査する', async () => {
    const body = 'Bumps the npm_and_yarn group and mentions token=abc.';
    const skipped = await run(commentEvent('dependabot[bot]', body));
    expect(skipped.core.log.failed).toEqual([]);
    const checked = await run(commentEvent('unknown-app[bot]', body));
    expect(checked.core.log.failed).toHaveLength(1);
  });

  test('同じ対象の通知は新規投稿せず更新する', async () => {
    const marker = `${config.marker}:public-comment-11`;
    const old = { id: 900, body: `${marker}\n公開内容チェック: 要確認`, user: { login: BOT } };
    const { github } = await run(commentEvent('someone', 'token=abc'), { github: fakeGithub([old]) });
    expect(github.calls.create).toEqual([]);
    expect(github.calls.update).toHaveLength(1);
    expect(github.calls.update[0]).toMatchObject({ comment_id: 900 });
  });

  test('消えたコメントの通知は自分のものだけ消す', async () => {
    const marker = `${config.marker}:public-comment-11`;
    const old = { id: 900, body: `${marker}\n公開内容チェック: 要確認`, user: { login: BOT } };
    const ctx = context('issue_comment', { action: 'deleted', issue: { number: 5 }, comment: { id: 11, body: 'x', user: { login: 'someone' } } });
    const { github, core } = await run(ctx, { github: fakeGithub([old]) });
    expect(github.calls.del).toEqual([{ owner: 'o', repo: 'r', comment_id: 900 }]);
    expect(core.log.failed).toEqual([]);
  });

  test('issue 本文の見出しが足りない時は、書き方チェックの通知を1つ作って赤にする', async () => {
    const ctx = context('issues', {
      action: 'opened',
      issue: { number: 5, body: '## 背景\n理由だけ。\n', user: { login: 'someone' }, labels: [], title: '題' },
    });
    const { github, core } = await run(ctx);
    expect(github.calls.create).toHaveLength(1);
    expect(github.calls.create[0].body).toContain('書き方チェック');
    expect(github.calls.create[0].body).toContain('今どこまで');
    expect(core.log.failed.join('\n')).toContain('書き方チェック');
  });

  test('直った issue では新規投稿せず、既存の書き方チェックを OK に更新する', async () => {
    const bodyFormat = require('../.github/scripts/body-format.cjs');
    const fullIssue = '## 背景\n合成。\n## 今どこまで\n済み\n## 次にやること\nなし\n## 誰の判断待ち\nなし\n## 完了条件\n通る\n';
    const marker = `${config.marker}:format-body`;
    const old = { id: 901, body: `${marker}\n書き方チェック: 要確認`, user: { login: BOT } };
    const ctx = context('issues', {
      action: 'edited',
      changes: { body: 'x' },
      issue: { number: 5, body: fullIssue, user: { login: 'someone' }, labels: [], title: '題' },
    });
    const { github, core } = await run(ctx, { github: fakeGithub([old]) });
    expect(github.calls.create).toEqual([]);
    expect(github.calls.update).toHaveLength(1);
    expect(github.calls.update[0].body).toBe(bodyFormat.render('issue', { ok: true, missing: [] }));
    expect(core.log.failed).toEqual([]);
  });

  test('通知を書けない時も静かに通さず赤にする', async () => {
    const err = Object.assign(new Error('forbidden'), { status: 403 });
    const { core } = await run(commentEvent('someone', 'token=abc'), { github: fakeGithub([], { createError: err }) });
    expect(core.log.warning.join('\n')).toContain('通知コメントを書けませんでした');
    expect(core.log.failed.join('\n')).toContain('通知コメントを書けません');
  });
});


describe('issue・PR の書き方チェック', () => {
  let bodyFormat: any;
  try {
    bodyFormat = require('../.github/scripts/body-format.cjs');
  } catch {
    bodyFormat = null;
  }

  const human = { login: 'synthetic-writer', type: 'User' };
  const fullIssue = '## 背景\n合成の背景。\n## 今どこまで\n- 調べた\n## 次にやること\n- 直す\n## 誰の判断待ち\nなし\n## 完了条件\n- [ ] 試験が通る\n';

  test('issue は5つの見出しと中身があれば通る', () => {
    expect(bodyFormat?.evaluate({ kind: 'issue', body: fullIssue, author: human })).toEqual({ ok: true, missing: [] });
  });

  test('空・ダッシュだけ・コメントだけの見出しは未記入にする', () => {
    const form = fullIssue
      .replace('合成の背景。', '_No response_')
      .replace('- 調べた', '-')
      .replace('- 直す', '<!-- 未記入 -->');
    expect(bodyFormat?.evaluate({ kind: 'issue', body: form, author: human }).missing).toEqual(['背景', '今どこまで', '次にやること']);
    expect(bodyFormat?.evaluate({ kind: 'issue', body: '## 背景\n本文\n', author: human }).missing).toEqual(['今どこまで', '次にやること', '誰の判断待ち', '完了条件']);
  });

  test('コードフェンスの中の見出しは本文の見出しにしない', () => {
    expect(bodyFormat?.evaluate({ kind: 'issue', body: '```\n## 背景\n```\n', author: human }).missing).toContain('背景');
  });

  test('PR は概要・変更内容・関連Issueが要り、既定テンプレートの別名も認める', () => {
    const ok = '## 概要\n合成。\n## 変更内容\n- 一つ\n## 関連Issue\nRefs #8\n';
    expect(bodyFormat?.evaluate({ kind: 'pr', body: ok, author: human }).ok).toBe(true);
    const defaults = '## 関連 Issue\n- Closes #7\n## 概要・背景・妥協点\n合成。\n## やったこと\n- 一つ\n';
    expect(bodyFormat?.evaluate({ kind: 'pr', body: defaults, author: human }).ok).toBe(true);
  });

  test('PR の関連Issueは Closes か Refs の番号が無ければ未記入にする', () => {
    const unlinked = '## 関連 Issue\n- Closes #\n- Refs:\n## 概要・背景・妥協点\n合成。\n## やったこと\n-\n';
    const result = bodyFormat?.evaluate({ kind: 'pr', body: unlinked, author: human });
    expect(result.missing).toEqual(['変更内容', '関連Issue']);
    expect(bodyFormat?.render('pr', result)).toContain('Closes #番号');
  });

  test('ボットのPR・draft PR・alertラベルのissueは対象外にする', () => {
    expect(bodyFormat?.evaluate({ kind: 'pr', body: '', author: { login: 'dependabot[bot]', type: 'Bot' } })).toEqual({ skipped: 'bot-author' });
    expect(bodyFormat?.evaluate({ kind: 'pr', body: '', author: human, draft: true })).toEqual({ skipped: 'draft-pr' });
    expect(bodyFormat?.evaluate({ kind: 'issue', body: '', author: human, labels: [{ name: 'alert' }] })).toEqual({ skipped: 'alert-issue' });
    expect(bodyFormat?.evaluate({ kind: 'issue', body: '', author: { login: 'unknown-app[bot]', type: 'Bot' } }).missing).toHaveLength(5);
  });
});

describe('workflow の配線', () => {
  test('PR 側のコードを取り出さず、権限と action の pin を絞る', () => {
    const yml = readFileSync(path.join(ROOT, '.github/workflows/public-text-check.yml'), 'utf8');
    expect(yml).toContain('pull_request_target:');
    expect(yml).toContain('ref: ${{ github.event.repository.default_branch }}');
    expect(yml).not.toContain('pull_request.head.sha');
    expect(yml).toContain('contents: read');
    expect(yml).toContain('issues: write');
    expect(yml).toContain('pull-requests: write');
    expect(yml).toMatch(/pull_request_target:\n\s+types: \[opened, edited, reopened, ready_for_review\]/);
    expect(yml).toMatch(/issues:\n\s+types: \[opened, edited, reopened\]/);
    expect(yml).toContain('.github/scripts/body-format.cjs');
    expect(yml).toContain('actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1');
    expect(yml).toContain('actions/github-script@3a2844b7e9c422d3c10d287c895573f7108da1b3');
  });
});
