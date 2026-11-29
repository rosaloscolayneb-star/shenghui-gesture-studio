#!/usr/bin/env python3
"""Install the bundled Shenghui skill into a DeepSeek Harness project."""

import argparse
from pathlib import Path
import shutil
import subprocess
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workspace", type=Path, nargs="?", default=Path.cwd())
    args = parser.parse_args()
    workspace = args.workspace.expanduser().resolve()
    if not workspace.is_dir():
        parser.error(f"工作区目录不存在：{workspace}")

    git_root = subprocess.run(
        ["git", "-C", str(workspace), "rev-parse", "--show-toplevel"],
        capture_output=True, text=True, check=False,
    )
    project = Path(git_root.stdout.strip()) if git_root.returncode == 0 else workspace
    name = "shenghui-gesture-studio"
    source = Path(__file__).resolve().parent / "skills" / name
    if not (source / "SKILL.md").is_file() or not (source / "assets/template/dist/index.html").is_file():
        parser.error("仓库缺少 Skill 或网页文件，请完整克隆仓库。")

    root = project / ".dsh" / "skills"
    destination = root / name
    if destination.exists() or destination.is_symlink():
        parser.error(f"该 Skill 已存在：{destination}。请选择另一个工作区，或先备份原 Skill。")

    root.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".shenghui-install-", dir=root) as staging:
        package = Path(staging) / name
        shutil.copytree(source, package)
        package.rename(destination)

    print(f"已安装 {name} 到 {destination}")
    print(f"在 DeepSeek Harness 打开此工作区并新建会话：{project}")


if __name__ == "__main__":
    main()
