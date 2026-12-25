"""Run the review case-editing helper assertions without a test framework.

`plate.ts`, `review-upload.ts`, `review-edit.ts`, `review-export.ts` and the
shared `api-response.ts` are pure, so `tsc` compiles the ones that exist to
standalone JavaScript and the assertions in `review-edit.test.mjs` run on that
emit, like `review-center-test.py` and `reports-csv-test.py`.

Usage:
  python3 .workbuddy-ai/tools/review-edit-test.py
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

SOURCES = (
    "src/utils/plate.ts",
    "src/utils/review-upload.ts",
    "src/utils/review-edit.ts",
    "src/utils/review-export.ts",
    "src/utils/api-response.ts",
)

out = pathlib.Path(tempfile.mkdtemp(prefix="review-edit-"))
try:
    existing = [source for source in SOURCES if (FRONT / source).exists()]
    if not existing:
        print("no review-edit helper sources exist yet — aborting", file=sys.stderr)
        sys.exit(1)

    transpile = subprocess.run(
        [
            str(TSC),
            *existing,
            "--outDir", str(out),
            "--target", "es2020",
            "--module", "esnext",
            "--moduleResolution", "bundler",
            "--rewriteRelativeImportExtensions",
            "--skipLibCheck",
            "--noEmitOnError", "false",
        ],
        cwd=FRONT,
        check=False,
        capture_output=True,
        text=True,
    )

    # `rootDir` is inferred from the selected files, so emit can land in nested
    # directories. Flatten every emitted module to the temp root so the test's
    # relative imports resolve regardless of layout.
    moves = []
    for path in sorted(out.rglob("*.js")):
        target = out / path.name
        if path.resolve() != target.resolve():
            moves.append((path, target))
    for path, target in moves:
        path.replace(target)
    for stray in list(out.rglob("*")):
        if stray.is_file() and stray.parent != out:
            stray.unlink()
    for directory in sorted(
        (p for p in out.rglob("*") if p.is_dir()), reverse=True
    ):
        shutil.rmtree(directory, ignore_errors=True)

    if not any(out.glob("*.js")):
        print("transpile produced no helper modules — aborting", file=sys.stderr)
        print(transpile.stdout, end="", file=sys.stderr)
        print(transpile.stderr, end="", file=sys.stderr)
        sys.exit(1)

    shutil.copy(TOOLS / "review-edit.test.mjs", out / "test.mjs")

    result = subprocess.run(
        [str(NODE), "test.mjs"], cwd=out, capture_output=True, text=True
    )
    print(result.stdout, end="")
    if result.stderr:
        print(result.stderr, end="", file=sys.stderr)
    sys.exit(result.returncode)
finally:
    shutil.rmtree(out, ignore_errors=True)
