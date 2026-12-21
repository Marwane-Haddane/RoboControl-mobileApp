"""Resize artwork for phone display while preserving full-size source files."""
from pathlib import Path
from PIL import Image
import shutil

root = Path(__file__).resolve().parent.parent
source = root / "artwork-originals"
public = root / "public/assets"
for folder in ("brand", "hexapod", "car"):
    for target in (public / folder).rglob("*.png"):
        relative = target.relative_to(public)
        original = source / relative
        if not original.exists():
            original.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(target, original)
        name = target.name
        if name == "workshop-hero.png":
            limit = (1440, 720)
        elif name == "background.png":
            limit = (853, 1844)
        elif name.startswith(("rig-upper", "rig-lower")):
            limit = (1000, 400)
        elif name in ("rig-chassis.png", "robot.png", "body-pad.png"):
            limit = (1000, 1000)
        elif name in ("corner-left.png", "corner-right.png", "thumb.png", "controller-center.png", "rig-servo.png"):
            limit = (320, 320)
        else:
            limit = (384, 384)
        with Image.open(original) as image:
            image.thumbnail(limit, Image.Resampling.LANCZOS)
            image.save(target, optimize=True)
print("Phone artwork prepared. Full-size sources are in artwork-originals.")
