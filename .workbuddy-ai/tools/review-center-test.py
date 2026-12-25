"""Run the patrol review-center helper assertions without a test framework.

`src/utils/review-queue.ts` and `src/utils/review-case.ts` are pure — their only
imports are `import type` — so `tsc` compiles them to standalone JavaScript and
the assertions in `review-center.test.mjs` run on that emit, exactly as
`reports-csv-test.py` does.

Usage:
  python3 .workbuddy-ai/tools/review-center-test.py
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

MODULES = ("review-queue.js", "review-case.js")

out = pathlib.Path(tempfile.mkdtemp(prefix="review-center-"))
try:
    transpile = subprocess.run(
        [
            str(TSC),
            "src/utils/review-queue.ts",
            "src/utils/review-case.ts",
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

    # `rootDir` is inferred, so the emit can land in a nested directory depending
    # on which files the transpile pulled in; find the emits rather than assuming
    # paths.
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

    shutil.copy(TOOLS / "review-center.test.mjs", out / "test.mjs")

    result = subprocess.run(
        [str(NODE), "test.mjs"], cwd=out, capture_output=True, text=True
    )
    print(result.stdout, end="")
    if result.stderr:
        print(result.stderr, end="", file=sys.stderr)
    sys.exit(result.returncode)
finally:
    shutil.rmtree(out, ignore_errors=True)
