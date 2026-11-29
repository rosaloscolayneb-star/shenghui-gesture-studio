# 声绘 · 圣诞手势音乐

这是 Codex 制作的「声绘」网页及 DeepSeek Harness 复刻 Skill。舞台包含节拍粒子树、四指弹奏、指距滑音和摄像头雪境。Skill 携带相同的网页源码、生成后的静态站点和手势模型，首次运行就能复刻现有版本。

[打开线上「声绘」](https://shenghui-studio-demo.k-zeus.chatgpt.site/#studio)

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
