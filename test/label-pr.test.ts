// label-pr.cjs の単体試験（#3）。GitHub へは書かず、ラベル選択と失敗時の継続だけを確かめる。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, test } from 'vitest';

const require = createRequire(import.meta.url);
const { branchLabels, fileLabels, labelPullRequest }: any = require('../.github/scripts/label-pr.cjs');

describe('PRラベル選択', () => {
  test('ブランチ名からラベルを選ぶ', () => {
    expect(branchLabels('feature/x')).toEqual(['feature']);
    expect(branchLabels('feat/x')).toEqual(['feature']);
    expect(branchLabels('fix/x')).toEqual(['bugfix']);
    expect(branchLabels('bugfix/x')).toEqual(['bugfix']);
    expect(branchLabels('hotfix/x')).toEqual(['hotfix']);
    expect(branchLabels('chore/x')).toEqual(['chore']);
    expect(branchLabels('refactor/x')).toEqual(['chore']);
    expect(branchLabels('docs/x')).toEqual(['documentation']);
    expect(branchLabels('release/x')).toEqual(['release']);
    expect(branchLabels('devin/61-x')).toEqual([]);
  });

  test('ファイルの場所からラベルを選ぶ', () => {
    expect(fileLabels(['doc/text-checks.md'])).toEqual(['documentation']);
    expect(fileLabels(['README.md'])).toEqual(['documentation']);
    expect(fileLabels(['package.json'])).toEqual(['dependencies']);
    expect(fileLabels(['package-lock.json'])).toEqual(['dependencies']);
    expect(fileLabels(['.github/workflows/ci.yml'])).toEqual(['configuration']);
    expect(fileLabels(['vercel.json'])).toEqual(['configuration']);
    expect(fileLabels(['wrangler.jsonc'])).toEqual(['configuration']);
    expect(fileLabels(['vite.config.ts'])).toEqual(['configuration']);
    expect(fileLabels(['src/app.tsx'])).toEqual([]);
  });
});

describe('PRラベル付け', () => {
  function harness({ labels = [], failLabel = null, fork = false }: { labels?: string[]; failLabel?: string | null; fork?: boolean } = {}) {
    const added: string[] = [];
    const created: string[] = [];
    const warnings: string[] = [];
    const github = {
      paginate: async () => [{ filename: 'package.json' }],
      rest: {
        pulls: { listFiles: () => {} },
        issues: {
          get: async () => ({ data: { labels: labels.map((name) => ({ name })) } }),
          getLabel: async ({ name }: any) => {
            if (name === 'dependencies') return { data: { name } };
            throw Object.assign(new Error('not found'), { status: 404 });
          },
          createLabel: async (input: any) => {
            created.push(input.name);
            if (input.name === failLabel) throw new Error('forbidden');
            return { data: {} };
          },
          addLabels: async ({ labels: input }: any) => {
            added.push(...input);
            return { data: {} };
          },
        },
      },
    };
    const context = {
      repo: { owner: 'kouiso', repo: 'ai-eng-blog' },
      payload: { pull_request: { number: 12, head: { ref: 'feat/x', ...(fork ? { repo: { fork: true } } : {}) } } },
    };
    const core = { warning: (message: string) => warnings.push(message) };
    return { added, created, warnings, github, context, core };
  }

  test('ブランチと依存ファイルのラベルを足し、既存ラベルは消さない', async () => {
    const h = harness({ labels: ['keep-me'] });
    const result = await labelPullRequest(h);
    expect(result.added).toEqual(['feature', 'dependencies']);
    expect(h.created).toEqual(['feature']);
    expect(h.added).toEqual(['feature', 'dependencies']);
  });

  test('forkのPRは読み取り専用なのでAPIを呼ばず対象外にする', async () => {
    const h = harness({ fork: true });
    const result = await labelPullRequest(h);
    expect(result).toEqual({ skipped: 'forkのPRです' });
    expect(h.added).toEqual([]);
    expect(h.warnings).toEqual([]);
  });

  test('すでに付いているラベルは足し直さない', async () => {
    const h = harness({ labels: ['feature', 'dependencies'] });
    const result = await labelPullRequest(h);
    expect(result).toEqual({ changed: false, labels: ['feature', 'dependencies'] });
    expect(h.added).toEqual([]);
  });

  test('1つのラベルが失敗しても後ろのラベルを続ける', async () => {
    const h = harness({ failLabel: 'feature' });
    const result = await labelPullRequest(h);
    expect(result.added).toEqual(['dependencies']);
    expect(result.failed).toEqual(['feature']);
    expect(h.added).toEqual(['dependencies']);
    expect(h.warnings).toEqual(['ラベル feature の付与に失敗しました: forbidden']);
  });

  test('別PRが先にラベルを作った競合では付与を続ける', async () => {
    const added: string[] = [];
    let featureReads = 0;
    const github = {
      paginate: async () => [{ filename: 'package.json' }],
      rest: {
        pulls: { listFiles: () => {} },
        issues: {
          get: async () => ({ data: { labels: [] } }),
          getLabel: async ({ name }: any) => {
            if (name === 'dependencies') return { data: { name } };
            featureReads += 1;
            if (featureReads === 1) throw Object.assign(new Error('not found'), { status: 404 });
            return { data: { name } };
          },
          createLabel: async () => {
            throw Object.assign(new Error('already exists'), { status: 422 });
          },
          addLabels: async ({ labels: input }: any) => {
            added.push(...input);
            return { data: {} };
          },
        },
      },
    };
    const result = await labelPullRequest({
      github,
      core: { warning: () => {} },
      context: {
        repo: { owner: 'kouiso', repo: 'ai-eng-blog' },
        payload: { pull_request: { number: 12, head: { ref: 'feat/x' } } },
      },
    });
    expect(result.failed).toEqual([]);
    expect(result.added).toEqual(['feature', 'dependencies']);
    expect(added).toEqual(['feature', 'dependencies']);
  });
});


describe('PRラベル workflow の権限', () => {
  test('PR のラベル付けに要る最小権限だけを持つ', () => {
    const workflow = readFileSync(new URL('../.github/workflows/label-pr.yml', import.meta.url), 'utf8');
    expect(workflow).toContain('pull-requests: write');
    expect(workflow).not.toMatch(/^\s+issues: write$/m);
    expect(workflow).not.toContain('pull-requests: read');
  });

  test('public repository で既定blockされる pull_request_target ではなく pull_request で起動する', () => {
    const workflow = readFileSync(new URL('../.github/workflows/label-pr.yml', import.meta.url), 'utf8');
    expect(workflow).toContain('  pull_request:');
    expect(workflow).not.toMatch(/^\s+pull_request_target:/m);
  });
});
