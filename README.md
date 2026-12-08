[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=makefun)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/2402881618/best-soccer-game-01/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=makefun)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/2402881618/best-soccer-game-01/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=makefun)

# Ember Cup — Foxes vs Herons

一场原创 2 分钟街机足球赛：Ember Foxes（橙）对 Azure Herons（蓝），5 对 5，有草皮、球门、看台、记分牌和倒计时，踢满 2 分钟就吹终场哨。

[在 make.fun 上查看本次赏金任务](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=makefun)

## 玩法

- 你控制金圈标记的那名 Fox 球员：WASD / 方向键移动，SHIFT 冲刺（耗体力，体力见左下角，跑空了会变慢），控球时按一下鼠标左键向点击方向传球，按空格或鼠标右键射门。
- 控球权一换，控制权就自动交给离球最近的队友；没球时去逼抢，抢断有冷却，体力越低越容易被断。
- 传球会自己找最顺的队友，射门会把球踢起来（带影子），门将对着来球扑救，扑到了会把球挡出来。
- 边线和底线有挡板，球不出界；底线出界（门框之外）算门球，由门将开出来。进球后全场欢呼、撒花，3 秒后失球一方重新开球。
- 2 分钟倒计时走完吹三次哨，终场屏给比分、射门数和控球率，按 R 或点一下再踢一场。P 暂停，M 静音。

## 技术

- 全部美术都是 Canvas 手绘，音效（开球哨、踢球声、扑救声、进球欢呼与号角）是 WebAudio 合成的，没有任何外部文件，离线可玩，零网络请求。
- 固定 1/60 秒步进模拟，`?seed=N` 固定比赛；`?shot=start|play|goal|end` 摆出四个截图场景（开球、比赛中、进球庆祝、终场），截图都是游戏自身代码的真实渲染。

## 本地试玩

```sh
node serve.ts
# 打开 http://localhost:8080
```

## 提交验证

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` 把 `game/` 与 `screenshots/` 拷到输出目录，并用 `vendor/makefun-game.ts` 的 `buildDossier` 写出 `dossier.json`。

`screenshots/` 里的 4 张图都是游戏自身代码在浏览器里的真实渲染（`?shot=start|play|goal|end`，种子 7），第一张是封面。
