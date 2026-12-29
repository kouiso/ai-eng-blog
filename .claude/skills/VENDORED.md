# 同梱した外部 skill（.claude/skills）

Claude Code が読み込む外部 skill の一覧です。フォルダ名の先頭に出どころの印を付け、名前の衝突を避けています。
SKILL.md の本文は原則として編集していません。例外は、aaron-marketing-skills 系と `seo-blog` の参照先・同梱していない実行物の案内で、下の「aaron-he-zhu/aaron-marketing-skills の参照ファイル」に書く分です。frontmatter の `name` はフォルダ名に合わせています。
各 skill のライセンスは `LICENSES/` に置いています。取り込み日は 2026-12-05。

このリポジトリは public です。MIT・Apache-2.0 の skill だけを入れ、LICENSE を残しています。出どころの著作権表示は各 LICENSE にあります。

## anthropics/knowledge-work-plugins

- 出典: https://github.com/anthropics/knowledge-work-plugins
- 取り込みコミット: `93a4bd1e3f6d2fcdb8a826e036fe4a2c2fa006c6`
- ライセンス: Apache-2.0
- ライセンス本文: `LICENSES/knowledge-work-plugins.LICENSE`
- 本数: 8
- skill: `kw-campaign-plan`、`kw-competitive-brief`、`kw-content-creation`、`kw-customer-research`、`kw-email-sequence`、`kw-performance-report`、`kw-research-synthesis`、`kw-seo-audit`
- 注意: `marketing/`、`customer-support/customer-research`、`design/research-synthesis` から取り込み。各 SKILL.md 冒頭の `../CONNECTORS.md` は同梱していないため、リンク切れ（コネクタ名の説明だけで、使うのに支障はない）。

## AgriciDaniel/claude-seo

- 出典: https://github.com/AgriciDaniel/claude-seo
- 取り込みコミット: `b209a0976b2bf5b1363c537c2505a53c2680316f`
- ライセンス: MIT
- ライセンス本文: `LICENSES/claude-seo.LICENSE`
- 本数: 6
- skill: `cs-seo-audit`、`cs-seo-content`、`cs-seo-google`、`cs-seo-page`、`cs-seo-schema`、`cs-seo-technical`
- 注意: 各 skill の `LICENSE.txt` も同梱。本文が呼ぶ `${CLAUDE_PLUGIN_ROOT}/scripts/claude-seo` などの Python スクリプト（crawl、render、Google API）は plugin 本体にあり、同梱していない。スクリプトの手順は実行できず、診断の観点と手順だけを使う。実行する前に所有者の承認を得る。

## OpenClaudia/openclaudia-skills

- 出典: https://github.com/OpenClaudia/openclaudia-skills
- 取り込みコミット: `673e282fedfd03a644c3ee57c7fa3e64be270d18`
- ライセンス: MIT
- ライセンス本文: `LICENSES/openclaudia-skills.LICENSE`
- 本数: 6
- skill: `oc-copywriting`、`oc-email-sequence`、`oc-google-analytics`、`oc-lead-magnet`、`oc-page-cro`、`oc-search-console`

## phuryn/pm-skills

- 出典: https://github.com/phuryn/pm-skills
- 取り込みコミット: `9af7bfd0bc47fdad43c2eaa7a43cd13918e7aaef`
- ライセンス: MIT
- ライセンス本文: `LICENSES/pm-skills.LICENSE`
- 本数: 10
- skill: `pm-cohort-analysis`、`pm-customer-journey-map`、`pm-interview-script`、`pm-job-stories`、`pm-monetization-strategy`、`pm-pre-mortem`、`pm-pricing-strategy`、`pm-strategy-red-team`、`pm-survey-design`、`pm-value-proposition`
- 注意: `pm-execution`、`pm-product-strategy`、`pm-market-research`、`pm-data-analytics`、`pm-product-discovery` の各 plugin から取り込み。

## aaron-he-zhu/aaron-marketing-skills の参照ファイル

- 出典: https://github.com/aaron-he-zhu/aaron-marketing-skills
- 取り込みコミット: `882733db81c8690f1d05c7a653e78fdad0af181e`
- ライセンス: Apache-2.0
- ライセンス本文: `LICENSES/aaron-marketing-skills.LICENSE`
- 置き場: `.claude/references/`。SEO の skill が読むファイルだけを写した。写していないファイルへのリンクは、同じコミットの GitHub の URL にした。
- 直した所: SKILL.md の参照先を置き場に合わせた。同梱していない台本の呼び出しと、入れていない skill へのリンクは外すか、このリポジトリの skill に差し替えた。取り込み直すと消えるので、もう一度直す。
- `seo-blog` も、読むファイルの場所をこのリポジトリの中に直した。

## 取り込まなかった skill

- `oc-pricing-strategy`、`oc-signup-flow-cro`、`oc-write-landing`（OpenClaudia）: SaaS・Next.js 前提で、このブログに合わない。
- WordPress / Xserver 向けの skill と、ライセンスのない drm-copy: このリポジトリは public で、Astro のサイトなので対象外。

合計 30 本。
