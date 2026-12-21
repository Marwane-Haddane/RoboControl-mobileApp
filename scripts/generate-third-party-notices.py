import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
packages = json.loads((root / "package-lock.json").read_text(encoding="utf-8"))["packages"]
sections = ["RoboContol third-party software notices\n"]
for name, item in sorted(packages.items()):
    if not name or item.get("dev") or item.get("optional"):
        continue
    directory = root / name
    if not directory.is_dir():
        continue
    files = sorted(p for p in directory.iterdir() if p.is_file() and p.name.lower().startswith(("license", "licence", "notice", "copying", "ofl")))
    if not files and name == "node_modules/react-remove-scroll-bar":
        files = [root / "docs/licenses/react-remove-scroll-bar-LICENSE.txt"]
    if not files:
        raise RuntimeError(f"Missing license file for {name}")
    sections.append(f"\n{'=' * 60}\n{name} {item.get('version', '')}\n")
    for file in files:
        sections.append(f"\n{file.name}\n{file.read_text(encoding='utf-8', errors='replace')}\n")
for title, file in [
    ("whisper.cpp / ggml", "third_party/whisper.cpp/LICENSE"),
    ("Vosk", "docs/licenses/vosk-COPYING.txt"),
    ("JNA license terms", "docs/licenses/jna-LICENSE.txt"),
    ("JNA Apache License 2.0", "docs/licenses/jna-AL2.0.txt"),
]:
    sections.append(f"\n{'=' * 60}\n{title}\n\n{(root / file).read_text(encoding='utf-8', errors='replace')}\n")
sections.append("\nSpeech models downloaded on request\nWhisper Tiny and Base are distributed under MIT by the model provider. Vosk small English 0.15 and small French 0.22 are listed under Apache 2.0.\nhttps://huggingface.co/ggerganov/whisper.cpp\nhttps://alphacephei.com/vosk/models\n")
(root / "src/third-party-notices.txt").write_text("".join(sections), encoding="utf-8")
