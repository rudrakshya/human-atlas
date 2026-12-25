#!/usr/bin/env python3
"""Traces organs and trunk muscles from the Visible Human Female CT. It traces
more than the app uses: pipeline/sources/scan-female.mjs picks the parts that
were measured, looked at and found good enough, and checks them again.

Scan: BoneHub, "Visible-Human-3d-Models" (Alavi and Asseln, 2026), CC BY 4.0,
`CT/Image/02_Female.nii.gz`. Tracing: TotalSegmentator (Wasserthal and
colleagues, 2023), Apache 2.0, open tasks only (none that needs a licence number).

    uv venv --python 3.12 ENV && uv pip install --python ENV/bin/python \\
        TotalSegmentator==2.18.0 scikit-image fast-simplification
    export TOTALSEG_HOME_DIR=SOMEWHERE
    ENV/bin/python -I pipeline/trace-female.py crop   # scan -> trunk and head, in CT units
    ENV/bin/python -I pipeline/trace-female.py trace  # -> one label volume per task
    ENV/bin/python -I pipeline/trace-female.py mesh   # -> one STL per part, and parts.json

`-I` because the scan is a downloaded file. TotalSegmentator reports usage
unless told not to: `trace` refuses to run until `send_usage_stats` is false in
TOTALSEG_HOME_DIR/config.json (`crop` writes it so), and cuts the network off
as well. Its models must therefore be there already
(`totalseg_download_weights`, or its own first run).

Frame. The STLs are in scan millimetres, x to the body's left, y to its back,
z up from the feet: voxel number times voxel size, the frame of the BoneHub
STLs in data/raw/bonehub. The NIfTI header counts x and y the other way (RAS),
which is a half turn about z, so no part is mirrored.
"""
import argparse
import json
import os
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SCAN = ROOT / "data/raw/bonehub-ct/02_Female.nii.gz"
OUT = ROOT / "data/raw/trace"

# The file stores CT numbers plus 1024. Found from the scan itself: fat then
# peaks at -110 and liver reads 31, as they should; air outside is about -1005.
OFFSET = 1024
BOTTOM = 740  # mm above the soles: below the hip bones and the end of the iliopsoas

# Smallest first, so that trouble shows early.
TASKS = ["head_muscles", "headneck_muscles", "total", "abdominal_muscles"]
BIG = {"abdominal_muscles"}  # traced in three overlapping slabs, to fit in memory

# `autochthon` is the deep back muscle from the base of the neck to the pelvis; `abdominal_muscles`
# splits it into finer parts but only looks between T4 and L4, so those are cut off flat.
# From `total`, only what the female body lacks and what it can be checked against.
NEW = ["stomach", "esophagus", "thyroid_gland", "costal_cartilages", "autochthon_left", "autochthon_right"]
KNOWN = ["liver", "spleen", "kidney_left", "kidney_right", "duodenum", "trachea",
         "hip_left", "hip_right", "sacrum", "iliopsoas_left", "iliopsoas_right", "skull", "sternum",
         *(f"vertebrae_{v}" for v in [*(f"C{i}" for i in range(1, 8)), *(f"T{i}" for i in range(1, 13)), *(f"L{i}" for i in range(1, 6))])]


# Parts that come as more than one piece. The rib cartilages are separate things,
# and the thyroid's two lobes are joined by a strip too thin for the tracing to
# catch. The food pipe and the duodenum should each be one: the tracing broke
# them, so both ends are kept and the break is reported, never bridged.
SEVERAL = {"costal_cartilages", "thyroid_gland", "esophagus", "duodenum"}
LEAST_ML = 1.0


def crop(work):
    import nibabel as nib

    img = nib.load(SCAN)
    if nib.aff2axcodes(img.affine) != ("L", "P", "S"):
        sys.exit("The scan does not face the way this script expects.")
    raw = np.asarray(img.dataobj)
    body = raw[::4, ::4, BOTTOM::8] > 700
    lo, hi = [], []
    for ax in (0, 1):
        on = np.where(body.any(axis=tuple(a for a in range(3) if a != ax)))[0] * 4
        lo.append(max(0, on.min() - 12))
        hi.append(min(raw.shape[ax], on.max() + 16))
    cut = raw[lo[0]:hi[0], lo[1]:hi[1], BOTTOM:].astype(np.int16) - OFFSET
    affine = img.affine.copy()
    affine[:3, 3] = img.affine[:3, :3] @ [lo[0], lo[1], BOTTOM] + img.affine[:3, 3]
    work.mkdir(parents=True, exist_ok=True)
    nib.save(nib.Nifti1Image(cut, affine), work / "trunk.nii")
    print(f"trunk and head: {cut.shape} voxels of {img.header.get_zooms()} mm, starting at {lo + [BOTTOM]}")

    home = Path(os.environ["TOTALSEG_HOME_DIR"])
    home.mkdir(parents=True, exist_ok=True)
    at = home / "config.json"
    config = json.loads(at.read_text()) if at.exists() else {"totalseg_id": "off", "prediction_counter": 0}
    config.update(send_usage_stats=False, statistics_disclaimer_shown=True)
    at.write_text(json.dumps(config, indent=4))


def trace(work, tasks, device):
    from totalsegmentator.config import get_config_key

    if get_config_key("send_usage_stats") is not False:
        sys.exit("Usage reporting is on. Run `crop` first, with TOTALSEG_HOME_DIR set.")
    for key in ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy"):
        os.environ[key] = "http://127.0.0.1:9"  # nobody listens there
    os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
    from totalsegmentator.python_api import totalsegmentator

    (OUT / "labels").mkdir(parents=True, exist_ok=True)
    for task in tasks:
        out = OUT / "labels" / f"{task}.nii.gz"
        if out.exists():
            print(f"{task}: already traced")
            continue
        for dev in dict.fromkeys([device, "cpu"]):
            print(f"{task}: on {dev}", flush=True)
            try:
                totalsegmentator(work / "trunk.nii", out, ml=True, task=task, device=dev,
                                 force_split=task in BIG, nr_thr_resamp=2, nr_thr_saving=2)
                break
            except RuntimeError as err:
                print(f"{task}: failed on {dev}: {err}", flush=True)
                if dev == "cpu":
                    raise


def surface(mask, zoom, start, several=False):
    """One label as a smooth closed surface in scan millimetres, and what was dropped.
    Keeps the largest piece, or with `several` every piece of at least LEAST_ML."""
    from scipy import ndimage as nd
    from skimage import measure

    pieces, count = nd.label(mask, np.ones((3, 3, 3)))
    sizes = np.bincount(pieces.ravel())[1:]
    ml = float(np.prod(zoom)) / 1000
    kept = sizes * ml >= LEAST_ML if several else np.zeros(count, bool)
    kept[sizes.argmax()] = True
    keep = np.concatenate([[False], kept])[pieces]
    # Blurring the yes/no volume by about one voxel takes the stairs off without
    # moving a flat face. Thin sheets would vanish, so the level follows the volume:
    # the surface is put where it encloses as much as the traced voxels do.
    soft = nd.gaussian_filter(np.pad(keep, 4).astype(np.float32), [1.0 / z for z in zoom])
    level = float(np.partition(soft.ravel(), -int(keep.sum()))[-int(keep.sum())])
    level = min(max(level, 0.25), 0.5)
    v, f, _, _ = measure.marching_cubes(soft, level, spacing=tuple(zoom))
    v += (np.asarray(start) - 4) * zoom
    # Triangles must face outwards: a closed surface wound that way has a positive volume.
    if np.einsum("ij,ij->", v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])) < 0:
        f = f[:, ::-1]
    return v, f, {
        "pieces": int(count),
        "pieces_kept": int(kept.sum()),
        "volume_ml": round(float(sizes.sum()) * ml, 1),
        "dropped_ml": round(float(sizes[~kept].sum()) * ml, 2),
        "dropped_share": round(float(sizes[~kept].sum()) / float(sizes.sum()), 4),
        "largest_pieces_ml": [round(float(s) * ml, 2) for s in np.sort(sizes)[::-1][:5]],
    }


def write_stl(path, v, f):
    tri = v[f].astype(np.float32)
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    rec = np.zeros(len(tri), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])
    rec["n"], rec["v"] = n, tri
    with open(path, "wb") as out:
        out.write(b"traced from the Visible Human Female CT".ljust(80))
        out.write(np.uint32(len(tri)).tobytes())
        out.write(rec.tobytes())


def mesh():
    import fast_simplification
    import nibabel as nib
    from scipy import ndimage as nd
    from totalsegmentator.map_to_binary import class_map

    report = {}
    for task in TASKS:
        at = OUT / "labels" / f"{task}.nii.gz"
        if not at.exists():
            print(f"{task}: not traced")
            continue
        img = nib.load(at)
        labels = np.asarray(img.dataobj).astype(np.uint8)
        zoom = np.abs(np.diag(img.affine)[:3])
        # Back from the header's RAS to counting from the scan's first voxel.
        start = np.round(np.abs(img.affine[:3, 3]) / zoom).astype(int)
        boxes = nd.find_objects(labels, max_label=max(class_map[task]))
        (OUT / task).mkdir(exist_ok=True)
        for old in (OUT / task).glob("*.stl"):
            old.unlink()
        for number, name in class_map[task].items():
            if task == "total" and name not in NEW + KNOWN:
                continue
            box = boxes[number - 1]
            if box is None:
                report[f"{task}/{name}"] = {"pieces": 0, "volume_ml": 0}
                print(f"{task}/{name}: nothing found")
                continue
            v, f, info = surface(labels[box] == number, zoom, start + [s.start for s in box], name in SEVERAL)
            if len(f) > 60000:
                v, f = fast_simplification.simplify(v.astype(np.float32), f, target_count=60000)
            # The scan's edge cuts a part off flat; say so rather than let it pass for a whole one.
            info["touches_edge"] = [f"{'xyz'[a]}{'-+'[e]}" for a in range(3) for e in (0, 1)
                                    if (box[a].start == 0 if e == 0 else box[a].stop == labels.shape[a])]
            info["triangles"] = len(f)
            write_stl(OUT / task / f"{name}.stl", v, f)
            report[f"{task}/{name}"] = info
            print(f"{task}/{name}: {info['volume_ml']} ml, {info['pieces']} pieces, {info['pieces_kept']} kept, {info['dropped_share']:.1%} dropped", flush=True)
    (OUT / "parts.json").write_text(json.dumps(report, indent=1))


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("step", choices=["crop", "trace", "mesh"])
    args.add_argument("--work", type=Path, default=OUT / "work", help="where the cropped scan goes (700 MB)")
    args.add_argument("--task", nargs="+", choices=TASKS, default=TASKS)
    args.add_argument("--device", default="mps")
    got = args.parse_args()
    if got.step == "crop":
        crop(got.work)
    elif got.step == "trace":
        trace(got.work, got.task, got.device)
    else:
        mesh()
