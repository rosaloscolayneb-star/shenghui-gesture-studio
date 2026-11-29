---
name: shenghui-gesture-studio
description: 从随包源码复刻「声绘」圣诞手势舞台，或在这份原版上修改页面。适用于复刻声绘、粒子树手势、do lai mi 五指音色和实景雪境。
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

- 粒子树验证张掌散开、握拳聚合，也可按舞台按钮试用。
- 手势音色验证 `do · lai · mi · sol · la`，用数字键 1–5 和五指分别检查连弹。
- 实景雪境验证擦雾、握拳蓄雪、张掌发射；鼠标可用移动擦雾和按住蓄雪、松手发射。

> 用 shenghui-gesture-studio 把声绘复刻到当前工作区的 shenghui-demo，启动本地预览。
