#!/usr/bin/env python3
"""Copy the original Shenghui demo into an empty project directory."""

import argparse
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory


def main():
    parser = argparse.ArgumentParser(description="创建「声绘」手势舞台项目")
    parser.add_argument("destination", nargs="?", type=Path, default=Path("shenghui-demo"))
    destination = parser.parse_args().destination.expanduser().resolve()
    template = Path(__file__).resolve().parents[1] / "assets" / "template"

    required = (
        "build.py",
        "dist/index.html",
        "dist/vendor/mediapipe/hand_landmarker.task",
        "dist/vendor/mediapipe/vision_bundle.mjs",
        "dist/vendor/mediapipe/wasm/vision_wasm_internal.wasm",
        "dist/vendor/mediapipe/wasm/vision_wasm_module_internal.wasm",
    )
    missing = [relative for relative in required if not (template / relative).is_file()]
    if missing:
        parser.exit(1, f"请补齐 Skill 模板文件 {', '.join(missing)}\n")
    if template == destination or template in destination.parents:
        parser.error("请将目标目录设在模板外。")
    if destination.exists() and (not destination.is_dir() or any(destination.iterdir())):
        parser.error(f"{destination} 已有内容。请选择新的目录或空目录。")

    try:
        destination.parent.mkdir(exist_ok=True, parents=True)
        with TemporaryDirectory(prefix=".shenghui-", dir=destination.parent) as temporary:
            staged = Path(temporary) / "demo"
            shutil.copytree(template, staged)
            staged.replace(destination)
    except OSError as error:
        parser.exit(1, f"复制「声绘」项目时出错，{error}\n")

    print(f"已创建「声绘」项目 {destination}")


if __name__ == "__main__":
    main()
