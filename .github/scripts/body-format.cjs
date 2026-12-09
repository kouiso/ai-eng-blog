// issue・PR 本文の書き方チェック（#3 の 2）。文字の規則だけで判定し、AI は使わない。
// 判定の形は course-library の同じ検査にそろえ、通知の目印だけこのリポの text-checks のものを使う。
const DEFAULT_CONFIG = require('../text-checks.config.json');

const issueSections = [
  { name: '背景' },
  { name: '今どこまで' },
  { name: '次にやること' },
  { name: '誰の判断待ち' },
  { name: '完了条件' },
];

// アカウント共通の PR テンプレート（関連 Issue・概要・背景・妥協点・やったこと）も
// 同じ内容を持つ別名として認める。テンプレート統一の issue を別に持つ間に、
// どちらの書き方でも赤くならないようにするため。
const prSections = [
  { name: '概要', aliases: ['概要・背景・妥協点'] },
  { name: '変更内容', aliases: ['やったこと'] },
  {
    name: '関連Issue',
    aliases: ['関連 Issue'],
    pattern: /\b(?:Closes|Refs):?\s+(?:[\w.-]+\/[\w.-]+)?#\d+/i,
  },
];

const alertLabels = ['alert', 'alerts'];

function normalize(heading) {
  return heading
    .replace(/[（(]\s*(?:必須|任意)\s*[）)]/g, '')
    .replace(/\s+/g, '')
    .replace(/[:：]$/, '');
}

// Markdown の fenced code の中では見出しを数えない。コード例の見出しを本文の
// 記入と取り違えると、空の issue でも通ってしまうため。
function fenceTracker() {
  let marker = null;
  return function fenced(line) {
    let content = line.replace(/\r$/, '');
    let indent = 0;
    let quotes = 0;
    let container;
    if (marker) {
      for (let i = 0; i < marker.quotes; i += 1) {
        const quote = /^ {0,3}>[ \t]?/.exec(content);
        if (!quote) {
          marker = null;
          return fenced(line);
        }
        content = content.slice(quote[0].length);
      }
      if (marker.indent) {
        if (content.startsWith(' '.repeat(marker.indent))) content = content.slice(marker.indent);
        else if (content.trim()) {
          marker = null;
          return fenced(line);
        }
      }
    } else {
      while ((container = /^ {0,3}>[ \t]?/.exec(content))) {
        quotes += 1;
        content = content.slice(container[0].length);
      }
      while ((container = /^ {0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+/.exec(content))) {
        indent += container[0].length;
        content = content.slice(container[0].length);
      }
    }
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(content);
    if (marker) {
      if (match && match[1][0] === marker.char && match[1].length >= marker.length && /^\s*$/.test(match[2])) {
        marker = null;
      }
      return true;
    }
    if (match && !(match[1][0] === '`' && match[2].includes('`'))) {
      marker = { char: match[1][0], length: match[1].length, indent, quotes };
      return true;
    }
    return false;
  };
}

function sections(markdown) {
  const found = new Map();
  const active = [];
  const fenced = fenceTracker();
  for (const line of String(markdown || '').replace(/\r\n?/g, '\n').split('\n')) {
    const inside = fenced(line);
    const heading = !inside && /^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      const depth = heading[1].length;
      const name = normalize(heading[2]);
      while (active.length && active.at(-1).depth >= depth) active.pop();
      if (!found.has(name)) found.set(name, []);
      active.push({ depth, name });
      continue;
    }
    for (const name of new Set(active.map((section) => section.name))) found.get(name).push(line);
  }
  return new Map([...found].map(([key, value]) => [key, value.join('\n')]));
}

// 見出しだけ・ダッシュだけ・空の checkbox・HTML コメント・フォームの placeholder は未記入。
function filled(content) {
  const text = String(content || '')
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(/_No response_/g, '');
  return text.split('\n').some((line) => !/^\s*(?:[-*+]\s*)?(?:\[[ xX]?\]\s*)?(?:>\s*)?$/.test(line));
}

function isBot(user) {
  return user?.type === 'Bot' || /\[bot\]$/.test(user?.login || '');
}

function evaluate({ kind, body, author, draft = false, labels = [] }) {
  if (kind === 'pr' && isBot(author)) return { skipped: 'bot-author' };
  if (kind === 'pr' && draft) return { skipped: 'draft-pr' };
  if (kind === 'issue' && labels.some((label) => alertLabels.includes(String(label.name ?? label).toLowerCase()))) {
    return { skipped: 'alert-issue' };
  }
  const rules = kind === 'pr' ? prSections : issueSections;
  const parsed = sections(body);
  const missing = rules
    .filter((rule) => {
      const names = [rule.name, ...(rule.aliases || [])].map(normalize);
      const content = names.filter((name) => parsed.has(name)).map((name) => parsed.get(name)).join('\n');
      return !filled(content) || (rule.pattern && !rule.pattern.test(content.replace(/<!--[\s\S]*?-->/g, '')));
    })
    .map((rule) => rule.name);
  return { ok: missing.length === 0, missing };
}

function render(kind, result, config = DEFAULT_CONFIG) {
  const marker = `${config.marker}:format-body`;
  if (result.ok) return `${marker}\n書き方チェック: OK`;
  const target = kind === 'pr' ? 'PR' : 'issue';
  const relatedIssueNote = kind === 'pr' && result.missing.includes('関連Issue')
    ? '\n\n関連Issueには `Closes #番号` か `Refs #番号` を書いてください。'
    : '';
  return `${marker}\n書き方チェック: ${target}本文に、中身が書かれていない見出しがあります。\n\n${result.missing.map((name) => `- ${name}`).join('\n')}${relatedIssueNote}\n\n直すとこのコメントが更新されます。`;
}

module.exports = {
  issueSections,
  prSections,
  alertLabels,
  normalize,
  sections,
  filled,
  evaluate,
  render,
};
