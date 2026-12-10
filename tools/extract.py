#!/usr/bin/env python3
"""Copies Liftsmith's built-in data out of the iPhone app's Swift files into JSON for the web app.

Usage: python3 -I tools/extract.py <path to gym-tracker/Forge> src/data
Writes exercises.json, foods.json, recipes.json, fineli.json (the Fineli file stays CC BY 4.0, credit shown in the app).
"""
import json
import re
import sys
from pathlib import Path

src = Path(sys.argv[1])
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def read(name):
    return (src / name).read_text(encoding="utf-8")


def table(text):
    m = re.search(r'table\s*=\s*"""\n(.*?)\n\s*"""', text, re.S)
    if not m:
        raise SystemExit("no table found")
    return [line.strip() for line in m.group(1).split("\n") if line.strip()]


# ---------- exercises ----------
ex = read("ExerciseLibrary.swift")
groups_src = ex[ex.index("static let groups"):ex.index("static let timed")]
timed_src = ex[ex.index("static let timed"):ex.index("static var all")]
timed = set(re.findall(r'"([^"]+)"', timed_src))
exercises = []
seen = set()
for gm in re.finditer(r'\("([^"]+)",\s*\[(.*?)\]\)', groups_src, re.S):
    muscle = gm.group(1)
    for name in re.findall(r'"([^"]+)"', gm.group(2)):
        if name in seen:
            continue
        seen.add(name)
        exercises.append({"name": name, "muscle": muscle, "timed": muscle == "Cardio" or name in timed})
(out / "exercises.json").write_text(json.dumps(exercises, ensure_ascii=False, separators=(",", ":")))

# ---------- foods ----------
foods = []
for f in ["FoodLibrary.swift", "FoodLibraryMore.swift", "FoodLibraryMeat.swift", "FoodLibraryWorld.swift", "FoodLibraryTreats.swift"]:
    for line in table(read(f)):
        p = [x.strip() for x in line.split("|")]
        if len(p) != 8:
            continue
        try:
            foods.append([p[0], p[1], float(p[2]), float(p[3]), float(p[4]), float(p[5]), float(p[6]), p[7]])
        except ValueError:
            pass
(out / "foods.json").write_text(json.dumps(foods, ensure_ascii=False, separators=(",", ":")))

# ---------- recipes ----------
recipes = []
base = read("RecipeLibrary.swift")
base = base[base.index("private static let base"):]
for m in re.finditer(r'Item\(name:\s*"([^"]+)",\s*servings:\s*(\d+),\s*ingredients:\s*\[(.*?)\],\s*steps:\s*"((?:[^"\\]|\\.)*)"(?:,\s*tags:\s*"([^"]*)")?(?:,\s*minutes:\s*(\d+))?\)', base, re.S):
    ings = [[n, float(g)] for n, g in re.findall(r'\("([^"]+)",\s*([\d.]+)\)', m.group(3))]
    steps = m.group(4).encode().decode("unicode_escape") if "\\" in m.group(4) else m.group(4)
    recipes.append({"name": m.group(1), "servings": int(m.group(2)), "ingredients": ings, "steps": steps,
                    "tags": m.group(5) or "", "minutes": int(m.group(6) or 0)})
for f in ["RecipeLibraryMore.swift", "RecipeLibraryMeat.swift", "RecipeLibraryWorld.swift", "RecipeLibraryTreats.swift"]:
    for line in table(read(f)):
        p = [x.strip() for x in line.split("|")]
        if len(p) != 6:
            continue
        ings = []
        for part in p[4].split(";"):
            if "=" not in part:
                continue
            n, g = part.rsplit("=", 1)
            try:
                ings.append([n.strip(), float(g)])
            except ValueError:
                pass
        recipes.append({"name": p[0], "servings": int(p[1]), "tags": p[2], "minutes": int(p[3]),
                        "ingredients": ings, "steps": "\n".join(p[5].split(" / "))})
(out / "recipes.json").write_text(json.dumps(recipes, ensure_ascii=False, separators=(",", ":")))

# ---------- fineli ----------
fineli = []
for line in read("Resources/fineli.tsv").split("\n"):
    if not line or line.startswith("#"):
        continue
    p = line.split("\t")
    if len(p) < 11:
        continue
    # id, fi, en, kcal, protein, carbs, fat, portion grams, portion name, drink flag, units
    fineli.append([p[1], p[2], float(p[3]), float(p[4]), float(p[5]), float(p[6]), float(p[7]), p[8], int(p[9]), p[10]])
(out / "fineli.json").write_text(json.dumps(fineli, ensure_ascii=False, separators=(",", ":")))

food_names = {f[0] for f in foods}
missing = sorted({n for r in recipes for n, _ in r["ingredients"] if n not in food_names})
print(f"exercises {len(exercises)}, foods {len(foods)}, recipes {len(recipes)}, fineli {len(fineli)}")
if missing:
    print("recipe foods not in the food list:", missing[:20])

# ---------- muscle map artwork ----------
bs = read("BodyShapes.swift")
aspect = float(re.search(r"aspect: Double = ([\d.]+)", bs).group(1))
def parts(section):
    return [[None if m == "nil" else m.strip('"'), int(k), "#" + c[-6:].rjust(6, "0"), d]
            for m, k, c, d in re.findall(r'\((nil|"[^"]+"),\s*(\d),\s*0x([0-9A-Fa-f]+),\s*"([^"]+)"\)', section)]
front = parts(bs[bs.index("static let front"):bs.index("static let back")])
back = parts(bs[bs.index("static let back"):])
(out / "body.json").write_text(json.dumps({"aspect": aspect, "front": front, "back": back}, separators=(",", ":")))
print(f"body front {len(front)} back {len(back)}")

# ---------- search synonyms ----------
ss = read("SearchSynonyms.swift")
block = ss[ss.index("private static let groups"):]
block = block[:block.index("\n    ]") + 6]
groups = [re.findall(r'"([^"]+)"', g) for g in re.findall(r'\[([^\[\]]+)\]', block.split("=", 1)[1])]
groups = [g for g in groups if len(g) > 1]
(out / "synonyms.json").write_text(json.dumps(groups, ensure_ascii=False, separators=(",", ":")))
print(f"synonym groups {len(groups)}")
