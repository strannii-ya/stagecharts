"""Assemble the installable offline kit from an explicit list of non-private files."""
import json
import pathlib
import subprocess
import sys
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
VERSION = json.loads((HERE.parent / "manifest.json").read_text(encoding="utf8"))["version"]
BUILD = HERE / "build"
NAME = "Stagecharts-Obsidian-" + VERSION
OUTPUT = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else BUILD
subprocess.run(["node", "build.cjs"], cwd=HERE, check=True)
OUTPUT.mkdir(parents=True, exist_ok=True)
bundle = OUTPUT / (NAME + ".zip")
files = {f"stagecharts/{file}": BUILD / "stagecharts" / file
         for file in ("manifest.json", "main.js", "styles.css")}
# Keep the guide's relative links intact, including the localized instructions.
for asset in ("LICENSE", "README.md", "obsidian/README.md", "docs/web-app.ru.md",
              "docs/community-listing.md", "docs/examples/Neon-Ferry.md",
              "docs/examples/Breakwater.md", "docs/examples/Harbor-Set.md",
              "docs/images/neon-ferry-text.png", "docs/images/neon-ferry-stage.png",
              "docs/images/neon-ferry-bars.png", "docs/images/neon-ferry-expanded.png",
              "docs/images/key-and-appearance.png"):
    files[asset] = HERE.parent / asset
for example in ("Пример 1.md", "Пример 2.md", "Сет-лист.md"):
    files["Примеры/" + example] = HERE / "examples" / example
with zipfile.ZipFile(bundle, "w") as archive:
    for label, src in files.items():
        entry = zipfile.ZipInfo(f"{NAME}/{label}", date_time=(2026, 12, 17, 0, 0, 0))
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, src.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(bundle, "r") as archive:
    assert archive.testzip() is None
    for label, src in files.items():
        assert archive.read(f"{NAME}/{label}") == src.read_bytes()
print(bundle)

# Keep the update package one level deep. Copy its contents into the existing
# plugin directory without replacing data.json or adding the example notes.
update = OUTPUT / ("stagecharts-" + VERSION + ".zip")
with zipfile.ZipFile(bundle, "r") as kit, zipfile.ZipFile(update, "w") as archive:
    for label in files:
        if label.startswith("stagecharts/"):
            entry = zipfile.ZipInfo(label, date_time=(2026, 12, 17, 0, 0, 0))
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, kit.read(f"{NAME}/{label}"), compress_type=zipfile.ZIP_DEFLATED)
print(update)
