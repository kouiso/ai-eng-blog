// assign-pr-author.cjs の単体試験（#3）。GitHub へは書かず、分岐だけを確かめる。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, test } from 'vitest';

const require = createRequire(import.meta.url);
const { assignPullRequestAuthor }: any = require('../.github/scripts/assign-pr-author.cjs');

function contextFor(pr: any) {
  const { action = 'opened', ...pullRequest } = pr;
  return {
    repo: { owner: 'kouiso', repo: 'ai-eng-blog' },
    payload: { action, pull_request: { number: 12, ...pullRequest } },
  };
}

function githubFor(assignees: string[] = []) {
  const calls: any[] = [];
  return {
    calls,
    github: {
      rest: {
        issues: {
          get: async () => ({ data: { assignees: assignees.map((login) => ({ login })) } }),
          addAssignees: (input: any) => calls.push(input),
        },
      },
    },
  };
}

describe('PR作成者の担当者設定', () => {
  test('PRを作った人を担当者にする', async () => {
    const { calls, github } = githubFor();
    const result = await assignPullRequestAuthor({
      github,
      core: { warning: () => {} },
      context: contextFor({ user: { login: 'kouiso', type: 'User' } }),
    });
    expect(result).toEqual({ changed: true, assignee: 'kouiso' });
    expect(calls).toEqual([
      { owner: 'kouiso', repo: 'ai-eng-blog', issue_number: 12, assignees: ['kouiso'] },
    ]);
  });

  test('すでに担当者なら何もしない', async () => {
    const { calls, github } = githubFor(['kouiso']);
    const result = await assignPullRequestAuthor({
      github,
      core: { warning: () => {} },
      context: contextFor({ user: { login: 'kouiso', type: 'User' } }),
    });
    expect(result).toEqual({ changed: false, assignee: 'kouiso' });
    expect(calls).toEqual([]);
  });

  test('botのPRは対象にしない', async () => {
    const { calls, github } = githubFor();
    const result = await assignPullRequestAuthor({
      github,
      core: { warning: () => {} },
      context: contextFor({ user: { login: 'devin-ai-integration[bot]', type: 'Bot' } }),
    });
    expect(result).toEqual({ skipped: 'botのPRです' });
    expect(calls).toEqual([]);
  });

  test('forkのPRは読み取り専用なのでAPIを呼ばず対象外にする', async () => {
    const warnings: string[] = [];
    const github = {
      rest: {
        issues: {
          get: async () => {
            throw new Error('呼ばれないこと');
          },
        },
      },
    };
    const result = await assignPullRequestAuthor({
      github,
      core: { warning: (message: string) => warnings.push(message) },
      context: contextFor({ user: { login: 'outside-user', type: 'User' }, head: { repo: { fork: true } } }),
    });
    expect(result).toEqual({ skipped: 'forkのPRです' });
    expect(warnings).toEqual([]);
  });

  test('担当者の事前確認に失敗しても例外で止めない', async () => {
    const warnings: string[] = [];
    const github = {
      rest: {
        issues: {
          get: async () => {
            throw new Error('rate limited');
          },
          addAssignees: async () => {
            throw new Error('呼ばれないこと');
          },
        },
      },
    };
    const result = await assignPullRequestAuthor({
      github,
      core: { warning: (message: string) => warnings.push(message) },
      context: contextFor({ user: { login: 'kouiso', type: 'User' } }),
    });
    expect(result).toEqual({ changed: false, assignee: 'kouiso', failed: true });
    expect(warnings).toEqual(['PR作成者の担当者確認に失敗しました: rate limited']);
  });

  test('synchronize では、作成者を手で外した履歴がある時は担当者へ戻さない', async () => {
    const calls: any[] = [];
    const github = {
      rest: {
        issues: {
          get: async () => ({ data: { assignees: [] } }),
          addAssignees: (input: any) => calls.push(input),
          listEventsForTimeline: async () => ({}),
        },
      },
      paginate: async () => [
        { event: 'assigned', assignee: { login: 'kouiso' } },
        { event: 'unassigned', assignee: { login: 'kouiso' } },
      ],
    };
    const result = await assignPullRequestAuthor({
      github,
      core: { warning: () => {} },
      context: contextFor({ action: 'synchronize', user: { login: 'kouiso', type: 'User' } }),
    });
    expect(result).toEqual({ skipped: '作成者は手で担当から外されています' });
    expect(calls).toEqual([]);
  });

  test('synchronize では、外した後に再オープンされている時は競合解消後の担当者設定をやり直す', async () => {
    const calls: any[] = [];
    const github = {
      rest: {
        issues: {
          get: async () => ({ data: { assignees: [] } }),
          addAssignees: (input: any) => calls.push(input),
          listEventsForTimeline: async () => ({}),
        },
      },
      paginate: async () => [
        { event: 'assigned', assignee: { login: 'kouiso' } },
        { event: 'unassigned', assignee: { login: 'kouiso' } },
        { event: 'closed' },
        { event: 'reopened' },
      ],
    };
    const result = await assignPullRequestAuthor({
      github,
      core: { warning: () => {} },
      context: contextFor({ action: 'synchronize', user: { login: 'kouiso', type: 'User' } }),
    });
    expect(result).toEqual({ changed: true, assignee: 'kouiso' });
    expect(calls).toHaveLength(1);
  });

  test('synchronize でも、外した履歴が無ければ競合解消後の初回として担当者にする', async () => {
    const calls: any[] = [];
    const github = {
      rest: {
        issues: {
          get: async () => ({ data: { assignees: [] } }),
          addAssignees: (input: any) => calls.push(input),
          listEventsForTimeline: async () => ({}),
        },
      },
      paginate: async () => [],
    };
    const result = await assignPullRequestAuthor({
      github,
      core: { warning: () => {} },
      context: contextFor({ action: 'synchronize', user: { login: 'kouiso', type: 'User' } }),
    });
    expect(result).toEqual({ changed: true, assignee: 'kouiso' });
    expect(calls).toHaveLength(1);
  });

  test('担当者設定に失敗しても例外で止めない', async () => {
    const warnings: string[] = [];
    const github = {
      rest: {
        issues: {
          get: async () => ({ data: { assignees: [] } }),
          addAssignees: async () => {
            throw new Error('forbidden');
          },
        },
      },
    };
    const result = await assignPullRequestAuthor({
      github,
      core: { warning: (message: string) => warnings.push(message) },
      context: contextFor({ user: { login: 'kouiso', type: 'User' } }),
    });
    expect(result).toEqual({ changed: false, assignee: 'kouiso', failed: true });
    expect(warnings).toEqual(['PR作成者の担当者設定に失敗しました: forbidden']);
  });
});


describe('担当者設定 workflow の権限', () => {
  test('PR の担当者 REST API に要る pull-requests/write だけを持つ', () => {
    const workflow = readFileSync(new URL('../.github/workflows/assign-pr-author.yml', import.meta.url), 'utf8');
    expect(workflow).toContain('pull-requests: write');
    expect(workflow).not.toMatch(/^\s+issues: write$/m);
  });

  test('public repository で既定blockされる pull_request_target ではなく pull_request で起動する', () => {
    const workflow = readFileSync(new URL('../.github/workflows/assign-pr-author.yml', import.meta.url), 'utf8');
    expect(workflow).toContain('  pull_request:');
    expect(workflow).toContain('types: [opened, reopened, synchronize]');
    expect(workflow).not.toMatch(/^\s+pull_request_target:/m);
  });
});
