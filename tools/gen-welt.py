#!/usr/bin/env python3
"""[World] Ground textures for the terrain (FLUX.2 klein via the local ComfyUI), reusing the pipeline of
tools/gen-textures.py (seamless post-processing, manifest). One image at a time; waits for >= 4 GB free RAM.

Usage: python3 -I tools/gen-welt.py field_soil field_stubble rock   [--seed name=123] [--stage DIR]
Raw images: data/tex-raw/<name>.png, final: client/assets/tex/<name>.jpg
"""
import importlib.util, json, random, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("gentex", ROOT / "tools" / "gen-textures.py")
gt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gt)

WELT = {
    "field_soil":    ("freshly ploughed dark brown farmland soil, crumbly clods of earth in soft parallel ridges and furrows running horizontally, organic irregular, a few small stones", 0.34, False),
    "field_stubble": ("harvested grain field seen from directly above, short pale golden straw stubble stalks and scattered loose straw on brown earth, uniform, random isotropic", 0.5, False),
    "rock":          ("rough weathered grey stone surface of a natural rock outcrop, irregular facets, soft cracks, patches of green moss and pale lichen, no tiles, no pattern", 0.45, False),
    "riverbed":      ("wet river bank with small rounded grey and brown pebbles mixed with dark sand and silt", 0.38, False),
}


def free_gb():
    out = subprocess.run(["free", "-g"], capture_output=True, text=True).stdout.splitlines()[1].split()
    return int(out[-1])


def main():
    args = sys.argv[1:]
    seeds, names, i = {}, [], 0
    while i < len(args):
        if args[i] == "--seed":
            k, v = args[i + 1].split("="); seeds[k] = int(v); i += 2; continue
        if args[i] == "--stage": i += 2; continue
        names.append(args[i]); i += 1
    gt.TEX.update(WELT)
    if "--stage" in sys.argv:  # write to a staging folder for review instead of the live assets
        gt.OUT = Path(sys.argv[sys.argv.index("--stage") + 1]); gt.OUT.mkdir(parents=True, exist_ok=True); gt.RAW = gt.OUT / "raw"
    man_path = gt.OUT / "manifest.json"
    for n in names or list(WELT):
        while free_gb() < 4:
            print("waiting for memory…", flush=True); time.sleep(20)
        prompt = f"{gt.TEX[n][0]}, {gt.STYLE}"
        seed = seeds.get(n, random.randint(1, 2**31))
        gt.RAW.mkdir(parents=True, exist_ok=True)
        gt.generate(n, prompt, seed, gt.SIZE).save(gt.RAW / f"{n}.png")
        gt.process(n)
        manifest = json.loads(man_path.read_text()) if man_path.exists() else {}
        manifest[n] = {"size": gt.SIZE, "source_prompt": prompt, "seed": seed}
        man_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
        print("done", n, flush=True)


if __name__ == "__main__":
    main()
