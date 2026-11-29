---
name: shenghui-gesture-studio
description: 从随包源码复刻「声绘」圣诞手势舞台，或在这份原版上修改页面。适用于复刻声绘、粒子树手势、合成器指距滑音和实景雪境。
---

# 声绘

把 `assets/template` 当作原版基线。它包含源码、构建好的页面和本地 MediaPipe 模型。先复制到用户指定的项目目录，基于副本修改，默认从现有界面开始。

## 创建和预览

在目标工作区运行以下命令，将脚本路径换成此 Skill 所在的位置。目标目录可省略，默认为当前目录下的 `shenghui-demo`。

```sh
python3 /path/to/shenghui-gesture-studio/scripts/create_demo.py ./shenghui-demo
python3 -m http.server 8765 --bind 127.0.0.1 --directory ./shenghui-demo/dist
```

打开 `http://127.0.0.1:8765/#studio`。端口占用时可改用空闲端口，并更新 URL。摄像头需要浏览器授权，使用本机回环地址或 HTTPS。进入舞台后可先用鼠标和键盘试用，再开启摄像头。

## 修改和验收

从 `index.template.html`、`style.css` 和对应 JS 修改。项目目录内运行 `python3 build.py` 更新 `dist/index.html`。发布静态站点时上传完整 `dist`，保留 `vendor/mediapipe`。

- 粒子树里张掌让星尘从树心散成全屏星云，握拳时逐层回聚。对准明信片后保持捏合，等进度环走完再打开。另可直接点击卡片。快速掠过卡片时应保持星云画面，重复打开同一张时发现数应保持一致。
- 在指距滑音里用双手指距调节柔光合成音的音量和连续音高，检查波形与读数是否贴合手指。也可按住舞台拖动。用拇指轻碰任一手中指敲底鼓、左手无名指敲军鼓、右手无名指拍手、任一手小指敲踩镲。碰一下触发一次，分开后可再敲，打鼓时该手的滑音参数会保持。也可点击鼓垫或按 A / S / D / F。
- 实景雪境里可以擦雾、握拳蓄雪、张掌发射。点舞台右上角的「雪球投铃」开启横向雪道，握拳或按住左右拖动球，朝铃铛移动再松开。检查球在雪道上旋转、真实碰撞、出界和三铃通关。键盘可按住空格或回车，用左右键滚球。

> 用 shenghui-gesture-studio 把声绘复刻到当前工作区的 shenghui-demo，启动本地预览。
