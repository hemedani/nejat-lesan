"""Run the patrol review-map geometry assertions without a test framework.

`src/utils/review-map-geo.ts` is pure — its only imports are type-only — so
`tsc` compiles it to standalone JavaScript and the assertions in
`review-map-geo.test.mjs` run on that emit.

Usage:
  python3 .workbuddy-ai/tools/review-map-geo-test.py
"""

import pathlib
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path("/Users/syd/work/madani/nejat/lesan")
FRONT = ROOT / "front"
TOOLS = ROOT / ".workbuddy-ai" / "tools"

TSC = FRONT / "node_modules/.bin/tsc"
NODE = pathlib.Path(shutil.which("node") or "node")

MODULES = ("review-map-geo.js", "review-map-layers.js")
SOURCES = ("src/utils/review-map-geo.ts", "src/utils/review-map-layers.ts")

out = pathlib.Path(tempfile.mkdtemp(prefix="review-map-geo-"))
try:
    transpile = subprocess.run(
        [
            str(TSC),
            *SOURCES,
            "--outDir", str(out),
            "--target", "es2020",
            "--module", "esnext",
            "--moduleResolution", "bundler",
            "--skipLibCheck",
            "--noEmitOnError", "false",
        ],
        cwd=FRONT,
        check=False,
        capture_output=True,
        text=True,
    )

    emits = {}
    for name in MODULES:
        found = sorted(out.rglob(name))
        if not found:
            print(f"transpile produced no {name} — aborting", file=sys.stderr)
            print(transpile.stdout, end="", file=sys.stderr)
            print(transpile.stderr, end="", file=sys.stderr)
            sys.exit(1)
        emits[name] = found[0]

    keep = {out / name for name in MODULES}
    for name, path in emits.items():
        target = out / name
        if path.resolve() != target.resolve():
            target.parent.mkdir(parents=True, exist_ok=True)
            path.replace(target)
    for stray in list(out.rglob("*")):
        if stray.is_file() and stray.resolve() not in {p.resolve() for p in keep}:
            stray.unlink()

    shutil.copy(TOOLS / "review-map-geo.test.mjs", out / "test.mjs")

    result = subprocess.run(
        [str(NODE), "test.mjs"], cwd=out, capture_output=True, text=True
    )
    print(result.stdout, end="")
    if result.stderr:
        print(result.stderr, end="", file=sys.stderr)
    sys.exit(result.returncode)
finally:
    shutil.rmtree(out, ignore_errors=True)
