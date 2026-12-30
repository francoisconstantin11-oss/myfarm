import re
import sys
import pathlib

import yaml

DEFAULT_BASE = pathlib.Path(__file__).resolve().parent.parent / "1-entité"
FILES = [
    "README.md",
    "01-cultures-semences.md",
    "02-emplacements.md",
    "03-plants.md",
    "04-recoltes.md",
    "05-taches.md",
    "06-planification.md",
    "07-tracabilite.md",
    "08-achat.md",
]

TYPE_VOCAB = {"texte", "texte libre", "entier", "decimal", "date", "datetime", "booléen"}
STATUTS = {"physique", "derive", "hors_v1", "structure"}
REL_RE = re.compile(r"^(1:1|1:N|N:1|N:M) — .+ \(via .+\)$")


def extract_yaml_blocks(text):
    return re.findall(r"```yaml\n(.*?)```", text, re.DOTALL)


def controlled_lists(text):
    m = re.search(r"^## Listes contrôlées\s*$(.*?)(?=^## |\Z)", text, re.DOTALL | re.MULTILINE)
    if not m:
        return set()
    return set(re.findall(r"^###\s+(.+?)\s*$", m.group(1), re.MULTILINE))


def is_valid_type(t):
    if t in TYPE_VOCAB:
        return True
    return t.startswith(("liste (", "référence (", "structure (", "liste de structures (")) and t.endswith(")")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    no_xref = "--no-xref" in sys.argv[1:]
    base = pathlib.Path(args[0]) if args else DEFAULT_BASE
    errors = []
    warnings = []
    entities = {}
    lists_by_file = {}
    structures_by_file = {}
    texts = {}

    for fname in FILES:
        path = base / fname
        if not path.exists():
            warnings.append(f"{fname}: fichier manquant")
            continue
        text = path.read_text(encoding="utf-8")
        texts[fname] = text
        lists_by_file[fname] = controlled_lists(text)

    for fname, text in texts.items():
        for block in extract_yaml_blocks(text):
            try:
                data = yaml.safe_load(block)
            except yaml.YAMLError as e:
                errors.append(f"{fname}: bloc YAML invalide: {e}")
                continue
            if not isinstance(data, dict) or len(data) != 1:
                errors.append(f"{fname}: un bloc YAML = une seule entité en clé de niveau 1")
                continue
            name, ent = next(iter(data.items()))
            if name in entities:
                errors.append(f"{fname}: entité '{name}' définie en double")
            entities[name] = fname
            if not isinstance(ent, dict):
                errors.append(f"{fname}/{name}: valeur non mappée")
                continue
            statut = ent.get("statut", "physique")
            if statut not in STATUTS:
                errors.append(f"{fname}/{name}: statut invalide '{statut}'")
            if statut == "structure":
                structures_by_file.setdefault(fname, set()).add(name)
            if not isinstance(ent.get("description"), str) or not ent["description"].strip():
                errors.append(f"{fname}/{name}: description manquante")
            champs = ent.get("champs")
            if not isinstance(champs, list) or not champs:
                errors.append(f"{fname}/{name}: champs manquants ou vides")
                champs = []
            for c in champs:
                if not isinstance(c, dict):
                    errors.append(f"{fname}/{name}: champ non mappé")
                    continue
                for key in ("nom", "type", "obligatoire", "description"):
                    if key not in c or not str(c[key]).strip():
                        errors.append(f"{fname}/{name}: champ sans '{key}'")
                t = str(c.get("type", ""))
                if not is_valid_type(t):
                    errors.append(f"{fname}/{name}: type inconnu '{t}' (champ {c.get('nom')})")
                ob = str(c.get("obligatoire", ""))
                if ob.strip() and not (ob == "oui" or ob == "non" or (ob.startswith("oui (si ") and ob.endswith(")"))):
                    errors.append(f"{fname}/{name}: obligatoire invalide '{ob}' (champ {c.get('nom')})")
            rels = ent.get("relations")
            if not isinstance(rels, list):
                errors.append(f"{fname}/{name}: relations manquantes (liste, vide si aucune)")
                rels = []
            for r in rels:
                if not isinstance(r, str) or not REL_RE.match(r):
                    errors.append(f"{fname}/{name}: relation mal formée: {r!r}")

    if not no_xref:
        readme_lists = lists_by_file.get("README.md", set())
        readme_structures = structures_by_file.get("README.md", set())
        for fname, text in texts.items():
            for block in extract_yaml_blocks(text):
                try:
                    data = yaml.safe_load(block)
                except yaml.YAMLError:
                    continue
                if not isinstance(data, dict) or len(data) != 1:
                    continue
                name, ent = next(iter(data.items()))
                if not isinstance(ent, dict):
                    continue
                for c in ent.get("champs", []) or []:
                    if not isinstance(c, dict):
                        continue
                    t = str(c.get("type", ""))
                    m = re.fullmatch(r"référence \((.+)\)", t)
                    if m and m.group(1) not in entities:
                        errors.append(f"{fname}/{name}: référence inconnue '{m.group(1)}' (champ {c.get('nom')})")
                    m = re.fullmatch(r"liste \((.+)\)", t)
                    if m and m.group(1) not in lists_by_file.get(fname, set()) and m.group(1) not in readme_lists:
                        errors.append(f"{fname}/{name}: liste contrôlée non documentée '{m.group(1)}'")
                    m = re.fullmatch(r"structure \((.+)\)", t)
                    if m and m.group(1) not in structures_by_file.get(fname, set()) and m.group(1) not in readme_structures:
                        errors.append(f"{fname}/{name}: structure non documentée '{m.group(1)}'")
                    m = re.fullmatch(r"liste de structures \((.+)\)", t)
                    if m and m.group(1) not in structures_by_file.get(fname, set()) and m.group(1) not in readme_structures:
                        errors.append(f"{fname}/{name}: structure non documentée '{m.group(1)}'")

    for w in warnings:
        print(f"AVERTISSEMENT: {w}")
    if errors:
        print("ECHEC — erreurs:")
        for e in errors:
            print(f"  - {e}")
        sys.exit(1)
    print(f"OK — {len(entities)} entités/structures vérifiées dans {len(texts)} fichiers.")


if __name__ == "__main__":
    main()
