# Upstream attribution

Based on EmDash's official Cloudflare starter at release `emdash@1.3.1`:
https://github.com/emdash-cms/emdash/tree/12a179389f07821beb819a684e62627e6017ba8d/templates/starter-cloudflare

Copyright 2026 Cloudflare Inc. Distributed under the MIT license in `LICENSE`.

Local changes: pinned standalone npm dependencies, isolated Cloudflare resource
bindings, a Japanese trial entry page and basic styling, system fonts, disabled
image transforms, reproducible Worker minification, and trial documentation.

# Third-party notices

## tech-writing-pack

- 出典: hana652/tech-writing-pack — https://github.com/hana652/tech-writing-pack
- 取り込んだ版: commit `780f29a93e64b222f150956b04e5dd0d0eb821fe`（2026-10-08）
- ライセンス: Creative Commons Attribution 4.0 International（CC BY 4.0）。全文は `docs/tech-writing-pack/LICENSE`。
- 変更: なし。`docs/tech-writing-pack/` には上流のファイルを手を加えずに置いている。2026-10-31 に `vendor/tech-writing-pack/` から移した（中身は git の blob ID まで同じ）。移した理由は、執筆に使う環境の Read 禁止ルール `Read(./**/vendor/**)` でガイドが読めず、ガイドを読まずに公開前ゲートを判定していたため。

## no-ai-slop-ja（`.claude/skills/no-ai-slop-ja/`）

- 出典: 53able/no-ai-slop-ja — https://github.com/53able/no-ai-slop-ja
- 取り込んだ版: commit `1773df932be3a13d576bfe15cc116720e6788323`（`skills-lock.json` に記録）
- ライセンス: MIT。上流の skill フォルダに LICENSE が無いので、上流リポジトリの LICENSE を次に全文で残す。
- 変更: なし。

```text
MIT License

Copyright (c) 2026 Peter Yang
Copyright (c) 2026 53able contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## yomiyasu（`.claude/skills/yomiyasu/`）

- 出典: nanaism/yomiyasu — https://github.com/nanaism/yomiyasu
- 取り込んだ版: commit `3979c750b5e1fe9892bd47bb354f0fb51d534ff2`（`skills-lock.json` に記録）
- ライセンス: MIT。全文は `.claude/skills/yomiyasu/LICENSE`、Unicode のデータは `.claude/skills/yomiyasu/UNICODE-LICENSE.txt`。
- 変更: なし。

## rag-architect・fine-tuning-expert・ml-pipeline・mcp-developer（`.claude/skills/<名前>/`）

- 出典: Jeffallan/claude-skills — https://github.com/Jeffallan/claude-skills （`plugin/skills/<名前>`）
- 取り込んだ版: commit `111c923e6f2dd4ce293265af55662f1c36deb823`
- ライセンス: MIT。上流の skill フォルダに LICENSE が無いので、上流リポジトリの LICENSE を次に全文で残す。
- 変更: なし。

```text
MIT License

Copyright (c) 2025

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## process-debt-audit（`.claude/skills/process-debt-audit/`）

- 出典: solimancifuentes/skills — https://github.com/solimancifuentes/skills （`skills/process-debt-audit`）
- 取り込んだ版: commit `fb6c4af0edc5d7a4f80749c19b234e7092bdddf7`
- ライセンス: MIT。skill フォルダに LICENSE が付いている。次にも全文を残す。
- 変更: なし。

```text
MIT License

Copyright (c) 2026 Soliman Cifuentes

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## github-actions-efficiency・github-actions-hardening（`.claude/skills/<名前>/`）

- 出典: github/awesome-copilot — https://github.com/github/awesome-copilot （`skills/<名前>`）
- 取り込んだ版: commit `248b8a4c2574212218cf6b219c9d8c6eca1eefca`
- ライセンス: MIT。上流の skill フォルダに LICENSE が無いので、上流リポジトリの LICENSE を次に全文で残す。
- 変更: なし。

```text
MIT License

Copyright GitHub, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## marketingskills（`.claude/skills/<名前>/`）

- 出典: coreyhaines31/marketingskills — https://github.com/coreyhaines31/marketingskills （`skills/<名前>`）
- 取り込んだ版: ai-seo・content-strategy・copy-editing・copywriting・schema・seo-audit・site-architecture は commit `2bf95edb4ebd37198ab7fd18b99ba95c2145ec64`（`skills-lock.json` に記録）。emails・lead-magnets・cro・offers・launch・analytics・conversion-tracking・popups・marketing-psychology は commit `68882ca594fc09dccb6385118df4b06ded66a26e`（2026-12-05 に追加。`skills-lock.json` には入れていない）。
- ライセンス: MIT。上流の skill フォルダに LICENSE が無いので、上流リポジトリの LICENSE を次に全文で残す。
- 変更: なし。各 skill が参照する上流のパック直下の `tools/` は取り込んでいないので、そこへのリンクは切れている。別の skill への案内（cold-email、onboarding、marketing-ideas、pricing、ab-testing、ads、attribution、sales-enablement、sms、free-tools、signup など）も、その skill を取り込んでいないので切れている。

```text
MIT License

Copyright (c) 2025 Corey Haines

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## aaron-marketing-skills（`.claude/skills/<名前>/`）

- 出典: aaron-he-zhu/aaron-marketing-skills — https://github.com/aaron-he-zhu/aaron-marketing-skills （`seo-geo/survey/<名前>` と `seo-geo/tune/<名前>`）
- 取り込んだ版: commit `882733db81c8690f1d05c7a653e78fdad0af181e`（keyword-research・serp-analysis・content-gap-analysis・competitor-analysis・on-page-seo-checker・technical-seo-checker・content-quality-auditor・site-structure-optimizer。`skills-lock.json` に記録）
- ライセンス: Apache-2.0。上流の LICENSE の全文は `docs/third-party/aaron-marketing-skills-LICENSE`。上流に NOTICE ファイルは無い。
- 変更: なし。上流のパック直下の `references/`、`CONNECTORS.md`、`scripts/` は取り込んでいないので、そこへのリンクは切れている。

## Anthropic の公式 marketing プラグイン（`.claude/skills/email-sequence/`・`campaign-plan/`・`performance-report/`）

- 出典: anthropics/knowledge-work-plugins — https://github.com/anthropics/knowledge-work-plugins （`marketing/skills/<名前>`）
- 取り込んだ版: commit `93a4bd1e3f6d2fcdb8a826e036fe4a2c2fa006c6`（2026-12-05。`skills-lock.json` には入れていない）
- ライセンス: Apache-2.0。上流の `marketing/LICENSE` を、3 つの skill フォルダの `LICENSE` に置いた。上流に NOTICE ファイルは無い。
- 変更: なし（`LICENSE` を足しただけ）。`CONNECTORS.md` へのリンクは切れている。skill 内の `~~email marketing` などは、つないだ道具の種類を表す記号で、このリポジトリで接続するものではない。
