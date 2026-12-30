import re
import sys
import pathlib

plan_path = pathlib.Path(r"C:\llm\proto-method\design\plans\2026-11-20-modele-entites.md")
sdd = pathlib.Path(r"C:\llm\proto-method\.superpowers\sdd")
sdd.mkdir(parents=True, exist_ok=True)

text = plan_path.read_text(encoding="utf-8")
lines = text.splitlines(keepends=True)

# Global constraints: from "## Global Constraints" to next "## " heading
gc_start = None
gc_end = None
for i, line in enumerate(lines):
    if line.startswith("## Global Constraints"):
        gc_start = i
    elif gc_start is not None and i > gc_start and line.startswith("## "):
        gc_end = i
        break
(sdd / "global-constraints.md").write_text("".join(lines[gc_start:gc_end]), encoding="utf-8")

# Task sections
for n in range(1, 11):
    infence = False
    intask = False
    result = []
    for line in lines:
        if line.startswith("```"):
            infence = not infence
        if not infence and re.match(r"^#+\s+Task\s+\d+", line):
            intask = bool(re.match(rf"^#+\s+Task\s+{n}([^0-9]|$)", line))
        if intask:
            result.append(line)
    if not result:
        print(f"task {n} not found")
        sys.exit(1)
    out = sdd / f"task-{n}-brief.md"
    out.write_text("".join(result), encoding="utf-8")
    print(f"wrote {out.name}: {len(result)} lines")

(sdd / "progress.md").write_text(
    "# Progress — Modèle d'entités (design/1-entité)\n\nPlan: design/plans/2026-11-20-modele-entites.md\n\n",
    encoding="utf-8",
)
print("wrote progress.md")
