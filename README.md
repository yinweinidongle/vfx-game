# 霜界 · 归墟之门

一款在浏览器里游玩的单人仙侠动作 RPG。选择苍雷剑客、霜羽行者或太虚修士，穿过听雪林地，唤醒两道封印，挑战归墟之主。

**[在线游玩](https://yinweinidongle.github.io/vfx-game/game.html)** · [技能实验室](https://yinweinidongle.github.io/vfx-game/)

![法相天劫实机动图，蓝白法相从修士身后射出成束灵光，陨星落向敌群](docs/game/showcase/celestial-barrage.webp)

**R · 法相天劫**　法阵先齐射追踪灵光，陨星随后砸向敌群。

| Q · 寒霜贯星 | E · 苍雷断空 |
| --- | --- |
| ![冰箭划过遗迹，分裂追击并冻结敌人的实机动图](docs/game/showcase/frost-arrow.webp) | ![剑客挥出数道蓝紫月刃，剑气和雷光先后命中敌群的实机动图](docs/game/showcase/thunder-crescent.webp) |
| 冰箭沿弧线追敌，命中后分裂，冻住周围的敌人。 | 挥剑送出月牙形剑气，沿途追敌，在命中处引发雷爆。 |

## 山海秘境与战利品

在安全灯台打开「秘境」即可启程。每处秘境都有自己的机关和镇守。

| 镜潮渡 | 赤砂烬炉 |
| --- | --- |
| ![镜潮渡实战，鲸鳐在玩家脚下展开同心潮环](docs/game/showcase/realm-tide.webp) | ![赤砂烬炉实战，铜炉旁的蝎王向玩家展开扇形突刺预警](docs/game/showcase/realm-forge.webp) |
| 守住两处潮眼，引出镜海鲸鳐。外环先落，圆心随后涨潮。 | 击碎两枚供火炉心，逼出鼎脊蝎王。侧移穿过突刺之间的空隙。 |

| 星沉天阙 | 太初装备 |
| --- | --- |
| ![星沉天阙实战，金色星仪旁的两道攻击轨迹在玩家脚下交错](docs/game/showcase/realm-stars.webp) | ![林地里的太初装备玄鲸天刃掉落特写，青白光环围住悬空的长刀](docs/game/taichu-reveal.webp) |
| 依次点亮三星，迎战司夜星仪。第二轮星轨会转过四十五度。 | 角色达到 51 级后，击败敌人就有机会获得太初装备。穿齐五件，移动时会留下多重幻影。 |

**桌面操作**　`WASD` 移动 · `鼠标左键` 普攻 · `Q / E / R` 技能 · `K` 抹杀（100 级） · `空格` 闪避 · `F` 交互 · `I` 行囊。进度自动保存在当前浏览器。

<details>
<summary>本地运行</summary>

使用 Node.js 22.12 或更高版本，在项目目录执行以下命令，然后打开终端给出的本地地址下的 `/game.html`。

```sh
npm ci
npm run dev
```

</details>

[游戏素材与署名](docs/game/ASSETS.md)
