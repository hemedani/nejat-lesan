"""Run the patrol insurance-letter helper assertions without a test framework.

`src/utils/review-letter.ts` is pure — its only runtime import is
`@/utils/review-queue` (also pure) — so `tsc` compiles both to standalone
JavaScript and the assertions in `review-letter.test.mjs` run on that emit.

Usage:
  python3 .workbuddy-ai/tools/review-letter-test.py
"""

import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path("/Users/syd/work/madani/nejat/lesan")
FRONT = ROOT / "front"
TOOLS = ROOT / ".workbuddy-ai" / "tools"

TSC = FRONT / "node_modules/.bin/tsc"
NODE = pathlib.Path(shutil.which("node") or "node")

MODULES = ("review-letter.js", "review-queue.js")

out = pathlib.Path(tempfile.mkdtemp(prefix="review-letter-"))
try:
    transpile = subprocess.run(
        [
            str(TSC),
            "src/utils/review-letter.ts",
            "src/utils/review-queue.ts",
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

    letter = (out / "review-letter.js").read_text(encoding="utf-8")
    letter = re.sub(
        r'from "(?:@/utils/review-queue|\./review-queue)"',
        'from "./review-queue.js"',
        letter,
    )
    (out / "review-letter.js").write_text(letter, encoding="utf-8")

    shutil.copy(TOOLS / "review-letter.test.mjs", out / "test.mjs")

    result = subprocess.run(
        [str(NODE), "test.mjs"], cwd=out, capture_output=True, text=True
    )
    print(result.stdout, end="")
    if result.stderr:
        print(result.stderr, end="", file=sys.stderr)
    sys.exit(result.returncode)
finally:
    shutil.rmtree(out, ignore_errors=True)
