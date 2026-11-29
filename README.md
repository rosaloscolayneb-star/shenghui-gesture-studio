# 声绘 · 圣诞手势音乐

「声绘」是一个用摄像头手势演奏音乐、翻看明信片和打雪仗的网页。仓库包含网页源码、手势模型和 DeepSeek Harness 复刻 Skill。

**[打开线上试玩](https://rosaloscolayneb-star.github.io/shenghui-gesture-studio/#studio)** · [用 Codex 预览或改版](#用-codex-预览或改版) · [在 DeepSeek Harness 里复刻](#在-deepseek-harness-里复刻)

## 当前功能

进入圣诞舞台后选择一个模式。用手势时点击「开启摄像头」并授权。也可以用鼠标或键盘直接体验。

| 模式 | 摄像头玩法 | 鼠标或键盘 |
| --- | --- | --- |
| 粒子树 | 张掌让星尘从树心散成全屏星云，握拳柔和聚合，移动手掌旋转。对准卡面保持捏合，等进度环走完即可打开，共 9 张明信片。 | 点击舞台切换聚散，点击卡片或「查看明信片」翻阅。可切换圣诞树、爱心、星芒、花环、星云 5 种形态。 |
| 指距滑音 | 用柔光合成音演奏。左手拇指与食指的距离控制音量，右手控制连续音高，实时波形在两手之间。滑音时可用拇指轻点其他指尖叠加四种鼓声。 | 按住舞台拖动，左右调音量、上下调音高。点击鼓垫或按 `A/S/D/F` 触发底鼓、军鼓、拍手、踩镲。 |
| 实景雪境 | 食指擦雾、握拳蓄雪、张掌投出。开启「雪球投铃」后，握拳横移让雪球在雪道上滚动，朝铃铛推一下再张掌，依次撞响 3 只铃铛。可拍照保存带特效的 JPG。 | 移动指针擦雾，按住蓄雪、松开投出。投铃时按住左右拖动，松手撞铃。键盘可按住空格或回车，用左右键滚球，松手出球。 |

手势打鼓时，用任一手的拇指碰中指敲底鼓，左手碰无名指敲军鼓，右手碰无名指拍手，任一手碰小指敲踩镲。两指分开后可以再敲。触碰期间，这只手保持当前的音高或音量，另一只手可以继续滑音。

首页可以试听原创圣诞节拍。滑音音色由浏览器实时合成，可以录制网页里的演奏与伴奏，录完后下载音频。摄像头和麦克风输入均在浏览器本机处理。手势需要在 HTTPS 或本机回环地址打开，并允许摄像头访问。

## 用 Codex 预览或改版

1. 在仓库首页点击 **Code → Download ZIP**，解压到本机。
2. 在 ChatGPT 桌面版切到 Codex，打开解压后的仓库根目录并新建会话。若已安装 Codex CLI，也可以在该目录运行 `codex`。 [桌面版指南](https://learn.chatgpt.com/docs/app) · [CLI 指南](https://learn.chatgpt.com/docs/cli)
3. 把下面的提示词发给 Codex。

   > 请读取 `skills/shenghui-gesture-studio/SKILL.md`，然后在本机预览当前版本。用 Python 3 在 `127.0.0.1` 启动 HTTP 服务，站点目录为 `skills/shenghui-gesture-studio/assets/template/dist`。优先用 8765 端口，如已占用就换空闲端口。打开预览验证三个模式的入口，并返回带 `#studio` 的本机链接。

改版时可以再发「用 `skills/shenghui-gesture-studio/scripts/create_demo.py` 复制到 `shenghui-demo`，在这份副本上修改。运行 `build.py` 后预览 `shenghui-demo/dist`」。在支持摄像头的浏览器里点「开启摄像头」即可实测手势。

## 在 DeepSeek Harness 里复刻

1. 准备好 Python 3。在准备给 DeepSeek Harness 用的工作区运行这一行。

   ```sh
   shenghui_pkg=$(mktemp -d) && curl -fsSL https://codeload.github.com/rosaloscolayneb-star/shenghui-gesture-studio/tar.gz/refs/heads/main -o "$shenghui_pkg/shenghui.tar.gz" && tar -xzf "$shenghui_pkg/shenghui.tar.gz" --strip-components 1 -C "$shenghui_pkg" && python3 "$shenghui_pkg/install.py" .
   ```

2. 在 DeepSeek Harness 打开安装命令提示的工作区，新建会话。
3. 在输入框选中 `/shenghui-gesture-studio`，接着发送「将声绘原样复刻到 `shenghui-demo` 并启动本地预览。」
4. 打开会话返回的预览链接，点「进入圣诞舞台」或直接打开 `#studio`。想用手势时，点「开启摄像头」并授权。

安装位置是工作区的 `.dsh/skills/shenghui-gesture-studio`。在 Git 工作区的子目录运行时，安装命令会找到仓库根目录。使用相同工作区新开会话即可发现 Skill。 [DeepSeek Harness 技能发现规则](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/skills.zh.md)

## 手动预览和修改

运行 `python3 -m http.server 8765 --bind 127.0.0.1 --directory skills/shenghui-gesture-studio/assets/template/dist`，然后打开 `http://127.0.0.1:8765/#studio`。端口占用时可改成 8766 或其他空闲端口。

源码在 `skills/shenghui-gesture-studio/assets/template/`。在该目录修改源码后运行 `python3 build.py`，即可更新 `dist/index.html`。部署时保留整个 `dist/`，其中包含手势识别依赖。MediaPipe 的许可证和来源在 `dist/vendor/mediapipe/` 下。
