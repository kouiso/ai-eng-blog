---
title: "証跡照合の試験"
description: "検査スクリプトの試験用です。"
---

# 見出し

短い文です。確認します。

```bash
mkdir demo
cd demo
npm install
node src/main.ts "返金はいつ？"
npx tool eval \
  --flag "値"
npm run build
npm start
node src/main.ts "返金はいつ？" | head -n 1
```

```ts
export const answer = "返金はいつ？";
console.log(answer);
```

```text
返金はいつ？
```
