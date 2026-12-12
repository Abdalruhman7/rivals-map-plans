"""Clean the top-down captures: sharpen, tidy the jagged tile edges, add a soft rim, trim to content.
Reads source-maps/*.webp (originals, kept out of git), writes assets/maps/*.webp (RGBA)."""
import pathlib
from PIL import Image, ImageFilter, ImageChops

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "source-maps", ROOT / "assets/maps"
RIM = (34, 211, 238)  # same cyan as the app accent

def clean(path):
    im = Image.open(path).convert("RGB")
    lum = im.convert("L")
    mask = lum.point(lambda v: 255 if v > 9 else 0)
    mask = mask.filter(ImageFilter.MedianFilter(5))                       # drop stray specks
    mask = mask.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))  # close tiny notches
    alpha = mask.filter(ImageFilter.GaussianBlur(1.2))                    # soft, not stair-stepped, edge
    rgb = im.filter(ImageFilter.UnsharpMask(radius=1.6, percent=70, threshold=2))
    pad = max(24, im.width // 60)
    out = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0))
    rim_a = Image.new("L", out.size, 0); rim_a.paste(mask, (pad, pad))
    rim_a = rim_a.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(6)).point(lambda v: int(v * 0.45))
    out.paste(Image.new("RGBA", out.size, RIM + (255,)), (0, 0), rim_a)
    body = rgb.convert("RGBA"); body.putalpha(alpha)
    out.alpha_composite(body, (pad, pad))
    bbox = out.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    out = out.crop((bbox[0] - 4, bbox[1] - 4, bbox[2] + 4, bbox[3] + 4))
    out.save(OUT / path.name, "WEBP", quality=90, method=6)
    return out.size

for p in sorted(SRC.glob("*.webp")):
    print(p.name, clean(p))
