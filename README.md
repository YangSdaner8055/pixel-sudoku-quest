# 像素数独：地牢远征 (Pixel Sudoku Quest)

> 填对一格，挥出一剑。用推理击败地牢里的怪物！

一款把数独变成地牢冒险的 8-bit 像素风网页游戏。**纯前端、零依赖**，直接用浏览器打开 `index.html` 即可开玩，也可以部署到 GitHub Pages 在线分享。

## 玩法特色

- **⚔ 战斗化数独**：填对数字 = 挥剑攻击，连续正确触发 `COMBO` 加倍得分；填错扣 1 点生命并中断连击，生命归零则挑战失败。
- **♥ 生命与星级**：每关按"是否满血"、"是否用提示"评定 1–3 星，星星与进度自动存档。
- **◈ 金币经济**：填满行/列/宫掉落金币，通关还有额外奖励，金币可在背包消费。
- **背包道具**：提示（20）、冻结时间（30）、炸弹清除错误（40）、笔记模式与撤销（免费）。
- **️ 地牢关卡地图**：4×4 新手村 → 6×6 试炼之森 → 9×9 三层地牢 → 魔王之城（10 分钟限时决战），逐层解锁。
- **★ 成就系统**：8 个成就，记录你的高光时刻（连击大师、速通者、弑魔者等）。
- **8-bit 视听**：内联 SVG 像素怪物、CRT 扫描线、硬边阴影，音效由 Web Audio 实时合成，**无任何外部音频/图片资源**。

## 操作

| 操作 | 方式 |
|------|------|
| 选格 | 鼠标点击 / 方向键 |
| 填数 | 点击数字键盘 / 键盘 `1`–`9` |
| 笔记 | 点击笔记道具或按 `N` 切换，再填数即标记候选 |
| 擦除 | `退格` / `0` / 擦除按钮 |
| 撤销 | 背包中的撤销道具 |

## 本地运行

```bash
# 方式一：直接打开
双击 index.html

# 方式二：本地服务器（推荐）
python -m http.server 8000
# 浏览器访问 http://localhost:8000
```

## 部署到 GitHub Pages

1. 仓库页面 → **Settings** → **Pages**
2. Source 选择 `Deploy from a branch` → 分支 `main`、目录 `/ (root)` → Save
3. 稍等片刻即可通过 `https://<用户名>.github.io/pixel-sudoku-quest/` 访问

> 像素字体使用 Google Fonts 的 Press Start 2P，离线时自动回退到等宽字体，不影响游玩。

## 项目结构

```
pixel-sudoku-quest/
├── index.html       # 页面结构与像素 SVG 精灵
├── style.css        # 8-bit 像素风格样式
├── README.md
└── js/
    ├── sudoku.js    # 数独引擎：回溯生成 / 唯一解挖空 / 校验
    ├── audio.js     # Web Audio 8-bit 音效合成
    └── game.js      # 游戏主逻辑：战斗、道具、关卡、成就、存档
```

## 数独引擎

`js/sudoku.js` 同时支持浏览器与 Node.js：

```js
const SudokuCore = require('./js/sudoku.js');
const game = SudokuCore.generate('hard');  // village/trial/easy/medium/hard/expert
console.log(game.puzzle, game.solution);
```

生成算法：回溯法生成完整解 → 随机挖空 → 每次挖空后校验唯一解，保证每局都是**唯一解**的有效数独。

## License

MIT
