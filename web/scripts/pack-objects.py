"""Packs the frames from render-objects.mjs: python pack-objects.py <frames dir> <res/raw dir> [size] [quality]"""
import glob, os, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
size, quality = int(sys.argv[3]) if len(sys.argv) > 3 else 400, int(sys.argv[4]) if len(sys.argv) > 4 else 72
# These sway back and forth, so playing the loop forwards then backwards hides the join.
SWAY = {"mail", "coin", "naira", "sand"}
total = 0
os.makedirs(out, exist_ok=True)
for kind in sorted(os.listdir(src)):
    if os.path.exists(f"{src}/{kind}/still-000.png"):
        path = f"{out}/object_{kind}.webp"
        Image.open(f"{src}/{kind}/still-000.png").convert("RGBA").save(path, quality=85, method=6)
        total += os.path.getsize(path)
        continue
    for phase in ("enter", "loop"):
        frames = [Image.open(f).convert("RGBA").resize((size, size), Image.LANCZOS) for f in sorted(glob.glob(f"{src}/{kind}/{phase}-*.png"))]
        if phase == "loop" and kind in SWAY:
            frames += frames[-2:0:-1]
        path = f"{out}/object_{kind}_{phase}.webp"
        # loop=0 repeats for ever; the entrance plays once.
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=1000 // 20, loop=0 if phase == "loop" else 1, quality=quality, method=4, allow_mixed=False)
        total += os.path.getsize(path)
        print(kind, phase, len(frames), f"{os.path.getsize(path) / 1024:.0f} KB")
print(f"total {total / 1024:.0f} KB")
