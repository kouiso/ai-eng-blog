---
title: "head のパイプの照合"
description: "検査スクリプトの試験用です。"
---

# 見出し

短い文です。確認します。

```bash
node src/main.ts "返金はいつ？" | head -n 1
```

```ts
export const answer = "返金はいつ？";
console.log(answer);
```

```text
返金はいつ？
```
