import re
import sys
import pathlib

import yaml

BASE = pathlib.Path(__file__).resolve().parent.parent
DEFAULT_BASE = BASE / "2-fonction"
ENTITES_BASE = BASE / "1-entité"
CONTEXTE_BASE = BASE / "0-contexte"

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

# filename -> (nom du domaine, préfixe d'id)
FILE_DOMAIN = {
    "01-cultures-semences.md": ("Cultures & Semences", "F-CS"),
    "02-emplacements.md": ("Emplacements", "F-EM"),
    "03-plants.md": ("Plants", "F-PL"),
    "04-recoltes.md": ("Récoltes", "F-RE"),
    "05-taches.md": ("Tâches", "F-TA"),
    "06-planification.md": ("Planification", "F-PA"),
    "07-tracabilite.md": ("Traçabilité & Amélioration continue", "F-TR"),
    "08-achat.md": ("Achat", "F-AC"),
}

ROLES = {"création", "lecture", "écriture", "suppression"}
STATUTS = {"v1", "hors_v1"}
IA_VALUES = {"oui", "non"}
ID_RE = re.compile(r"^F-(CS|EM|PL|RE|TA|PA|TR|AC)-\d{2}$")


def extract_yaml_blocks(text):
    return re.findall(r"```yaml\n(.*?)```", text, re.DOTALL)


def parse_index_block(text, key):
    for block in extract_yaml_blocks(text):
        try:
            data = yaml.safe_load(block)
        except yaml.YAMLError:
            continue
        if isinstance(data, dict) and key in data:
            items = data[key]
            if isinstance(items, list):
                return [str(it["nom"]) for it in items if isinstance(it, dict) and "nom" in it]
    return []


def load_entities():
    entities = set()
    for path in ENTITES_BASE.glob("*.md"):
        for block in extract_yaml_blocks(path.read_text(encoding="utf-8")):
            try:
                data = yaml.safe_load(block)
            except yaml.YAMLError:
                continue
            if isinstance(data, dict):
                entities.update(str(name) for name in data)
    return entities


def load_physical_entities():
    physical = set()
    for path in ENTITES_BASE.glob("*.md"):
        for block in extract_yaml_blocks(path.read_text(encoding="utf-8")):
            try:
                data = yaml.safe_load(block)
            except yaml.YAMLError:
                continue
            if not isinstance(data, dict):
                continue
            for name, ent in data.items():
                if isinstance(ent, dict) and ent.get("statut", "physique") == "physique":
                    physical.add(str(name))
    return physical


def load_processes():
    text = (CONTEXTE_BASE / "03-processus.md").read_text(encoding="utf-8")
    return parse_index_block(text, "Processus")


def load_domains():
    text = (CONTEXTE_BASE / "02-domaines.md").read_text(encoding="utf-8")
    return parse_index_block(text, "Domaines")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    flags = [a for a in sys.argv[1:] if a.startswith("--")]
    no_xref = "--no-xref" in flags
    show_refs = "--refs" in flags
    base = pathlib.Path(args[0]) if args else DEFAULT_BASE

    entities = load_entities()
    physical_entities = load_physical_entities()
    processes = load_processes()
    domains = load_domains()

    if show_refs:
        print(f"Entites ({len(entities)}): {sorted(entities)}")
        print(f"Entites physiques ({len(physical_entities)}): {sorted(physical_entities)}")
        print(f"Processus ({len(processes)}): {processes}")
        print(f"Domaines ({len(domains)}): {domains}")
        return

    errors = []
    warnings = []
    texts = {}
    for fname in FILES:
        path = base / fname
        if not path.exists():
            warnings.append(f"{fname}: fichier manquant")
            continue
        texts[fname] = path.read_text(encoding="utf-8")

    seen_ids = {}
    covered_processes = set()
    covered_entities = set()

    for fname, text in texts.items():
        for block in extract_yaml_blocks(text):
            try:
                data = yaml.safe_load(block)
            except yaml.YAMLError as e:
                errors.append(f"{fname}: bloc YAML invalide: {e}")
                continue
            if not isinstance(data, dict) or len(data) != 1:
                errors.append(f"{fname}: un bloc YAML = une seule fonction en cle de niveau 1")
                continue
            fid, fn = next(iter(data.items()))
            fid = str(fid)
            if not ID_RE.match(fid):
                errors.append(f"{fname}: id invalide '{fid}' (attendu F-<PREFIXE>-<NN>)")
            if fid in seen_ids:
                errors.append(f"{fname}: id '{fid}' defini en double (deja dans {seen_ids[fid]})")
            seen_ids[fid] = fname
            if not isinstance(fn, dict):
                errors.append(f"{fname}/{fid}: valeur non mappee")
                continue
            for key in ("nom", "description", "domaine", "processus", "entites"):
                if key not in fn or fn[key] is None:
                    errors.append(f"{fname}/{fid}: champ '{key}' manquant ou vide")
                elif key != "processus" and fn[key] in ("", []):
                    errors.append(f"{fname}/{fid}: champ '{key}' manquant ou vide")
            if not isinstance(fn.get("description"), str) or not fn["description"].strip():
                errors.append(f"{fname}/{fid}: description manquante")
            if fn.get("statut", "v1") not in STATUTS:
                errors.append(f"{fname}/{fid}: statut invalide '{fn.get('statut')}'")
            if fn.get("ia", "non") not in IA_VALUES:
                errors.append(f"{fname}/{fid}: ia invalide '{fn.get('ia')}'")
            if "regles" in fn and not isinstance(fn["regles"], list):
                errors.append(f"{fname}/{fid}: regles doit etre une liste")
            proc = fn.get("processus")
            if not isinstance(proc, list):
                errors.append(f"{fname}/{fid}: processus doit etre une liste")
                proc = []
            ents = fn.get("entites")
            if not isinstance(ents, list) or not ents:
                errors.append(f"{fname}/{fid}: entites manquantes ou vides")
                ents = []
            for e in ents:
                if not isinstance(e, dict):
                    errors.append(f"{fname}/{fid}: entite non mappee")
                    continue
                if "entite" not in e or not str(e["entite"]).strip():
                    errors.append(f"{fname}/{fid}: entite sans 'entite'")
                roles = e.get("roles")
                if not isinstance(roles, list) or not roles:
                    errors.append(f"{fname}/{fid}: entite sans 'roles' (liste non vide)")
                else:
                    for r in roles:
                        if r not in ROLES:
                            errors.append(f"{fname}/{fid}: role inconnu '{r}' (entite {e.get('entite')})")

            if not no_xref:
                dom = str(fn.get("domaine", ""))
                if dom not in domains:
                    errors.append(f"{fname}/{fid}: domaine inconnu '{dom}'")
                expected_dom, expected_prefix = FILE_DOMAIN.get(fname, (None, None))
                if expected_dom and dom != expected_dom:
                    errors.append(f"{fname}/{fid}: domaine '{dom}' incoherent avec le fichier (attendu '{expected_dom}')")
                if expected_prefix and not fid.startswith(expected_prefix + "-"):
                    errors.append(f"{fname}/{fid}: prefixe d'id incoherent avec le fichier (attendu {expected_prefix})")
                for p in proc:
                    if p not in processes:
                        errors.append(f"{fname}/{fid}: processus inconnu '{p}'")
                    else:
                        covered_processes.add(p)
                for e in ents:
                    if isinstance(e, dict):
                        en = str(e.get("entite", ""))
                        if en not in entities:
                            errors.append(f"{fname}/{fid}: entite inconnue '{en}'")
                        else:
                            covered_entities.add(en)

    if not no_xref:
        for p in sorted(processes):
            if p not in covered_processes:
                errors.append(f"couverture: processus '{p}' non couvert par aucune fonction")
        for en in sorted(physical_entities):
            if en not in covered_entities:
                errors.append(f"couverture: entite physique '{en}' non manipulee par aucune fonction")

    for w in warnings:
        print(f"AVERTISSEMENT: {w}")
    if errors:
        print("ECHEC — erreurs:")
        for e in errors:
            print(f"  - {e}")
        sys.exit(1)
    print(f"OK — {len(seen_ids)} fonctions verifiees dans {len(texts)} fichiers.")


if __name__ == "__main__":
    main()
