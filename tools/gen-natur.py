#!/usr/bin/env python3
"""TheCity [Nature] – leaf-cluster cards (alpha) and bark textures with FLUX.2 klein via local ComfyUI.

Usage:  python3 -I tools/gen-natur.py [name ...] [--post-only] [--seed name=123]
Raw images: data/tex-raw-natur/<name>.png; final: client/assets/tex/<name>.png|jpg (+ manifest.json entry).
Leaf cards are stored as near-greyscale RGBA PNGs (colour comes from per-instance season tint in props.ts).
One prompt at a time (shared machine), waits for >= 4 GB free memory.
"""
import importlib.util, json, sys, time, subprocess, zlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("gentex", ROOT / "tools" / "gen-textures.py")
gt = importlib.util.module_from_spec(spec); spec.loader.exec_module(gt)
RAW = ROOT / "data" / "tex-raw-natur"
OUT = ROOT / "client" / "assets" / "tex"

CARD = ("isolated on a plain pure white background, seen from above, flat even lighting, no shadow, "
        "hand-painted miniature diorama style, painterly, soft natural colours, high detail")
# name: (prompt, kind) kind: card | bark
ITEMS = {
    "leaves_broad":  ("a round dense bushy cluster of many small fresh green broad leaves on thin twigs, like a piece of a tree crown, filling most of the image", "card"),
    "leaves_needle": ("a flat spruce branch with dense short green needles, many small side twigs, fan shaped, filling most of the image", "card"),
    "leaves_willow": ("a bunch of long thin hanging willow twigs with many narrow slender green leaves, drooping downwards, filling most of the image", "card"),
    "leaves_birch":  ("a loose airy cluster of small light green triangular birch leaves on thin dark twigs, filling most of the image", "card"),
    "bark_birch":    ("white birch tree bark with black horizontal marks and dark knots", "bark"),
    "bark_pine":     ("reddish brown pine tree bark with large flaky plates and deep cracks", "bark"),
}


def wait_mem():
    while True:
        try:
            out = subprocess.run(["free", "-g"], capture_output=True, text=True).stdout.splitlines()[1].split()
            if int(out[6]) >= 4: return
        except Exception:
            return
        print("  waiting for memory …"); time.sleep(20)


def card_post(img):
    a = np.asarray(img.convert("RGB"), dtype=np.float32) / 255
    # white key: distance from white (max channel deficit), soft threshold
    d = 1 - a.min(2)
    sat = a.max(2) - a.min(2)
    alpha = np.clip((np.maximum(d, sat * 1.5) - 0.10) / 0.18, 0, 1)
    # remove speckle, tighten edges
    am = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.MinFilter(3))
    alpha = np.asarray(am, dtype=np.float32) / 255
    # un-premultiply against white
    rgb = np.where(alpha[..., None] > 0.05, (a - (1 - alpha[..., None])) / np.maximum(alpha[..., None], 0.05), a)
    rgb = np.clip(rgb, 0, 1)
    # near-greyscale value map: luminance normalised to mean 0.55, keep 25% of the colour variation (hue shifts)
    lum = (rgb * [0.3, 0.59, 0.11]).sum(2)
    m = alpha > 0.5
    mean = lum[m].mean() if m.any() else 0.5
    lum2 = np.clip((lum - mean) * 0.9 + 0.55, 0, 1)
    chroma = rgb - lum[..., None]
    out = np.clip(lum2[..., None] + chroma * 0.25, 0, 1)
    # bleed colour into transparent area (avoid dark fringes with mipmaps)
    # fill transparent texels with blurred leaf colour (push-pull), so filtering / solid cores never show grey
    w = (alpha > 0.3).astype(np.float32)
    acc, wacc = out * w[..., None], w.copy()
    fill = np.full_like(out, 0.45)
    for r in (2, 6, 16, 40):
        bo = np.asarray(Image.fromarray((np.clip(acc, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255
        bw = np.asarray(Image.fromarray((wacc * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255
        est = bo / np.maximum(bw[..., None], 1e-3)
        fill = np.where((bw[..., None] > 0.02) & (fill == 0.45), est * 0.85, fill)
    out = np.where(alpha[..., None] > 0.3, out, np.clip(fill, 0, 1))
    # resize colour and alpha separately (PIL's RGBA resize premultiplies and zeroes transparent colour)
    rgb_s = Image.fromarray((out * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)
    a_s = Image.fromarray((alpha * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)
    im = Image.merge("RGBA", (*rgb_s.split(), a_s))
    return im, float(alpha.mean())


def process(name, raw):
    prompt, kind = ITEMS[name]
    if kind == "card":
        im, cov = card_post(raw)
        im.save(OUT / f"{name}.png", optimize=True)
        print(f"  {name}.png coverage {cov:.2f}")
    else:
        a = np.asarray(raw.convert("RGB"), dtype=np.float32) / 255
        a = gt.make_seamless_cut(a)
        a = gt.flatten_lowfreq(a)
        a = gt.normalize(a, 0.62 if name == "bark_birch" else 0.33)
        Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(OUT / f"{name}.jpg", quality=88)
        print(f"  {name}.jpg")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    post_only = "--post-only" in sys.argv
    seeds = {}
    for i, a in enumerate(sys.argv):
        if a == "--seed": k, v = sys.argv[i + 1].split("="); seeds[k] = int(v)
    names = [a for a in args if a in ITEMS] or list(ITEMS)
    RAW.mkdir(parents=True, exist_ok=True)
    man_p = OUT / "manifest.json"
    for n in names:
        rp = RAW / f"{n}.png"
        prompt, kind = ITEMS[n]
        full = f"{prompt}, {CARD}" if kind == "card" else f"{prompt}, {gt.STYLE}"
        seed = seeds.get(n, zlib.crc32(n.encode()) % 2_000_000_000)
        if not post_only or not rp.exists():
            wait_mem()
            img = gt.generate(n, full, seed, 1024)
            img.save(rp)
        process(n, Image.open(rp))
        man = json.loads(man_p.read_text())
        man[n] = {"size": 512, "source_prompt": full, "seed": seed, "kind": kind, "by": "gen-natur.py"}
        man_p.write_text(json.dumps(man, indent=2))


if __name__ == "__main__":
    main()
