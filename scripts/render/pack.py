"""Turns finished renders into the files the site serves: python pack.py ROOMS_DIR HOTEL_DIR"""
import glob, os, sys
from PIL import Image
out = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "design")); os.makedirs(out + "/hotel", exist_ok=True)
for f in sorted(glob.glob(sys.argv[1] + "/*.png")):
    kind, when, how = os.path.basename(f)[:-4].split("-"); turn = how == "pano"
    Image.open(f).convert("RGB").save(f"{out}/{kind}-{when}{'-360' if turn else ''}.webp", quality=78 if turn else 84, method=6)
if len(sys.argv) > 2:
    for f in sorted(glob.glob(sys.argv[2] + "/*.png")): Image.open(f).save(f"{out}/hotel/{os.path.basename(f)[:-4]}.webp", quality=80, method=6)
