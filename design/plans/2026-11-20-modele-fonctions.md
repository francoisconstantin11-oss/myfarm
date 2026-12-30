# Plan d'implémentation — Modèle de fonctions (`design/2-fonction`)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Créer la liste détaillée des 52 fonctions de l'application dans `design/2-fonction/` (9 fichiers Markdown) + le script de vérification `design/tools/verify-fonctions.py`, selon le formalisme YAML validé dans la spec.

**Architecture:** Un fichier Markdown par domaine + un `README.md` de conventions. Chaque fonction est un bloc YAML (id en clé, nom, description, domaine, processus, entités avec rôles, statut, ia, règles), chaque fichier a une section *Fonctions* et une table *Résumé*. Un script Python (PyYAML) vérifie le formalisme, les références croisées (domaines, processus, entités) et la couverture.

**Tech Stack:** Markdown + YAML, Python 3.13 + PyYAML 6.0.3 (disponibilité vérifiée).

## Global Constraints

- **Spec (source de vérité du modèle)** : `design/specs/2026-11-20-modele-fonctions-design.md`.
- **Contexte métier** : `design/0-contexte/` (surtout `03-processus.md`, `02-domaines.md`, `01-terminologie.md`).
- **Modèle d'entités** : `design/1-entité/` (les noms d'entités manipulés par les fonctions doivent y exister).
- **Tout en français** (fonctions, descriptions, règles).
- **Script de vérification** : `design/tools/verify-fonctions.py` (créé en task 1, testé).
  - Lancer : `python design/tools/verify-fonctions.py` (dossier par défaut : `design/2-fonction`).
  - `--no-xref` : saute les vérifications croisées ET la couverture — à utiliser pour la vérification incrémentale tâche par tâche (les références vers des entités de fichiers non encore écrits sont normales en cours de route).
  - `--refs` : affiche les données de référence parsées (entités, processus, domaines) et quitte — pour contrôler le parsing.
  - Sans flag : vérification complète (schéma + xref + couverture) — à utiliser en task 11, quand les 9 fichiers existent.
  - Exit 0 = OK ; exit 1 = erreurs listées.
  - L'affichage des accents peut être altéré dans la console Windows : seul le code de sortie et le comptage font foi.
- **Schéma d'un bloc YAML de fonction** (obligatoire, une fonction par bloc, clé de niveau 1 = id) :

```yaml
F-<PRÉFIXE>-<NN>:
  nom: <nom lisible>
  description: <1-2 phrases métier>
  domaine: <nom du domaine>
  processus: [<processus>, ...]     # noms des processus ; [] si aucun
  entites:
    - entite: <Entité>
      roles: [<rôle>, ...]
  statut: v1 | hors_v1             # optionnel, défaut v1
  ia: oui | non                    # optionnel, défaut non
  regles: [<règle de gestion>, ...] # optionnel
```

- **Vocabulaire des rôles** : `création`, `lecture`, `écriture`, `suppression`.
- **Ids** : `F-<préfixe>-<NN>` ; préfixe par domaine (F-CS, F-EM, F-PL, F-RE, F-TA, F-PA, F-TR, F-AC) ; `NN` séquentiel par fichier (01, 02, …).
- **`domaine`** : nom exact d'un domaine (bloc `Domaines:` de `02-domaines.md`) ; cohérent avec le fichier.
- **`processus`** : noms exacts des processus (bloc `Processus:` de `03-processus.md`) ; `[]` si aucun.
- **`entite`** : nom exact d'une entité/structure de `1-entité`.
- **Structure d'un fichier de domaine** (obligatoire, dans cet ordre) :
  1. `# Domaine <N> — <Nom>` + 1 phrase de description (prise dans `02-domaines.md`)
  2. `## Fonctions` — un `### <id> — <nom>` + bloc YAML par fonction
  3. `## Résumé` — table `| Id | Fonction | Processus | Entités (rôles) | Statut |`
- **Pas de dépôt git** → pas de commits.
- **Pas de placeholder** : chaque fonction a une description non vide, au moins une entité, et ses rôles.

## File Structure

| Fichier | Responsabilité |
|---|---|
| `design/tools/verify-fonctions.py` | Script de vérification (schéma + xref + couverture) |
| `design/2-fonction/README.md` | Index des 8 domaines + conventions (schéma, ids, rôles, statuts) |
| `design/2-fonction/01-cultures-semences.md` | 10 fonctions F-CS-01…10 |
| `design/2-fonction/02-emplacements.md` | 4 fonctions F-EM-01…04 |
| `design/2-fonction/03-plants.md` | 10 fonctions F-PL-01…10 |
| `design/2-fonction/04-recoltes.md` | 5 fonctions F-RE-01…05 |
| `design/2-fonction/05-taches.md` | 9 fonctions F-TA-01…09 |
| `design/2-fonction/06-planification.md` | 7 fonctions F-PA-01…07 |
| `design/2-fonction/07-tracabilite.md` | 4 fonctions F-TR-01…04 |
| `design/2-fonction/08-achat.md` | 3 fonctions F-AC-01…03 |

Ordre d'exécution imposé : script (task 1) → README (task 2) → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → vérification finale (task 11).

---

### Task 1: verify-fonctions.py

**Files:**
- Create: `design/tools/verify-fonctions.py`

**Interfaces:**
- Consumes: `design/1-entité/*.md` (entités), `design/0-contexte/03-processus.md` (bloc `Processus:`), `design/0-contexte/02-domaines.md` (bloc `Domaines:`)
- Produces: le script de vérification utilisé par toutes les tâches suivantes

- [x] **Step 1: Écrire le script**

Contenu complet de `design/tools/verify-fonctions.py` :

```python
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
```

- [x] **Step 2: Vérifier le parsing des références**

Run: `python design/tools/verify-fonctions.py --refs`
Expected: 4 lignes — `Entites (39): [...]`, `Entites physiques (29): [...]`, `Processus (12): [...]`, `Domaines (8): [...]` (exit 0). Les 12 processus et 8 domaines doivent être listés.

- [x] **Step 3: Vérifier le comportement sans fichiers 2-fonction**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 9 avertissements « fichier manquant » + `OK — 0 fonctions verifiees dans 0 fichiers.` (exit 0)

---

### Task 2: README.md (conventions)

**Files:**
- Create: `design/2-fonction/README.md`

**Interfaces:**
- Consumes: rien (premier fichier de 2-fonction)
- Produces: les conventions utilisées par toutes les tâches suivantes

- [x] **Step 1: Écrire README.md**

Contenu :
- Titre `# Modèle de fonctions — Serre aquaponique`
- 1 phrase : « Documentation des fonctions de l'application, par domaine : 8 fichiers de domaine (`01` à `08`) + ce fichier de conventions. »
- `## Index` : table des 8 fichiers de domaine (fichier + domaine + préfixe id + nombre de fonctions)
- `## Conventions` :
  - Schéma du bloc YAML de fonction (copier depuis *Global Constraints* de ce plan) — **dans un bloc ```text** (pas ```yaml, pour ne pas être compté comme fonction)
  - Vocabulaire des rôles : `création`, `lecture`, `écriture`, `suppression`
  - Ids : `F-<préfixe>-<NN>`, préfixes par domaine
  - `statut` : `v1` (défaut) | `hors_v1`
  - `ia` : `oui` | `non` (défaut)
  - Structure d'un fichier de domaine (3 sections)
- `## Scripts` : table avec `design/tools/verify-fonctions.py` (rôle + lancement + flags `--no-xref`, `--refs`)

- [x] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 8 avertissements « fichier manquant » + `OK — 0 fonctions verifiees dans 1 fichiers.` (exit 0)

---

### Task 3: 01-cultures-semences.md

**Files:**
- Create: `design/2-fonction/01-cultures-semences.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-CS-01…10 (référencées par la couverture)

- [x] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 1 — Cultures & Semences` + « Référentiel des plantes cultivées et gestion du stock des consommables de semis (graines, Easyplug, plateaux). »

Fonctions (id — nom — description — processus — entités(rôles) — statut — ia — règles) :

1. **F-CS-01 — Gérer le référentiel des cultures**
   - description : Créer, modifier, consulter et supprimer les cultures (type de plante) et leur unité de récolte.
   - processus : `[]`
   - entités : Culture (C/L/E/S)
   - regles : L'unité de récolte (g / kg / pièce) est portée par la culture et est éditable.
2. **F-CS-02 — Gérer les emplacements adaptés par culture**
   - description : Définir, pour chaque culture, les types d'emplacement adaptés (godet, seau, zone de bac) avec un ordre de préférence.
   - processus : `[]`
   - entités : Emplacement adapté (C/L/E/S), Culture (L)
   - regles : La compatibilité culture ↔ type d'emplacement est définie par culture (toutes les variétés partagent les mêmes supports) ; pas d'alvéole (support de semis, pas de croissance).
3. **F-CS-03 — Gérer le référentiel des variétés**
   - description : Créer, modifier, consulter et supprimer les variétés et leurs caractéristiques agronomiques (périodes de semis/récolte, température et éclairage de germination, durée de germination).
   - processus : `[]`
   - entités : Variété (C/L/E/S), Culture (L)
   - regles : Les périodes de semis et de récolte sont des plages de mois, multiples, retour sur l'année possible.
4. **F-CS-04 — Gérer les associations symbiotiques**
   - description : Créer, modifier, consulter et supprimer les associations symbiotiques entre cultures (l'une repousse les nuisibles de l'autre).
   - processus : `[]`
   - entités : Association symbiotique (C/L/E/S), Culture (L)
   - regles : Une espèce peut apparaître dans plusieurs associations.
5. **F-CS-05 — Gérer le référentiel des fournisseurs**
   - description : Créer, modifier, consulter et supprimer les fournisseurs (graines, plants).
   - processus : `[]`
   - entités : Fournisseur (C/L/E/S)
6. **F-CS-06 — Importer des données de référence (IA)**
   - description : Coller une URL ou le texte d'une fiche fournisseur ; l'IA extrait les champs structurés (culture, variété, caractéristiques, associations, emplacements adaptés) ; l'utilisateur valide/corrige avant enregistrement.
   - processus : `[]`
   - entités : Culture (C/E), Variété (C/E), Association symbiotique (C/E), Emplacement adapté (C/E)
   - ia : oui
   - regles : L'utilisateur valide/corrige les champs extraits avant enregistrement.
7. **F-CS-07 — Gérer les lots de graines**
   - description : Créer, modifier, consulter et supprimer les lots de graines (variété, type de semence, origine, quantité initiale, unité) ; le stock restant et le taux de germination sont dérivés des semis.
   - processus : `[Achat (plants et graines) à réaliser, Production de graines]`
   - entités : Lot de graines (C/L/E/S), Variété (L), Fournisseur (L)
   - regles : Un lot d'origine achat est créé à partir d'un Achat à réaliser (chaque achat crée un nouveau lot) ; le stock restant et le taux de germination sont dérivés des événements de semis.
8. **F-CS-08 — Créer un lot de graines à partir de la production interne**
   - description : Créer un lot de graines à partir des graines récoltées sur un plant de production de graines (variété, quantité, date de récolte des graines).
   - processus : `[Production de graines]`
   - entités : Lot de graines (C), Plant (L)
   - regles : L'origine du lot est « production interne », rattachée au plant de production et à la date de récolte des graines.
9. **F-CS-09 — Gérer les consommables de semis**
   - description : Gérer le stock des consommables de semis (Easyplug, plateaux) avec seuil d'alerte ; le réapprovisionnement est signalé par un flag lorsque le stock passe sous le seuil.
   - processus : `[]`
   - entités : Consommable de semis (C/L/E/S)
   - regles : L'Easyplug est consommé au semis (compteur de stock) ; le plateau est réutilisable (libéré au repiquage) ; pour le type plateau, le stock est dérivé du nombre de plateaux disponibles.
10. **F-CS-10 — Consulter les stocks (graines, consommables)**
    - description : Consulter le stock des lots de graines (stock restant, taux de germination) et des consommables de semis (stock, seuil, réapprovisionnement).
    - processus : `[]`
    - entités : Lot de graines (L), Consommable de semis (L)

Résumé : table des 10 fonctions (toutes v1 ; F-CS-06 ia: oui).

- [x] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 7 avertissements + `OK — 10 fonctions verifiees dans 2 fichiers.` (exit 0)

---

### Task 4: 02-emplacements.md

**Files:**
- Create: `design/2-fonction/02-emplacements.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-EM-01…04

- [x] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 2 — Emplacements` + « Structure physique de la serre et occupation des emplacements. »

Fonctions :

1. **F-EM-01 — Gérer la structure physique (bacs, tours, plateaux)**
   - description : Créer, modifier, consulter et supprimer les bacs (B1…B3), les tours (T1…T12) et les plateaux de semis (P1…P8, extensibles, numéro persistant).
   - processus : `[]`
   - entités : Bac (C/L/E/S), Tour (C/L/E/S), Plateau de semis (C/L/E/S)
   - regles : Le numéro du plateau est persistant en cas de remplacement (le nouveau plateau reprend le même numéro).
2. **F-EM-02 — Gérer les emplacements (godets, seaux, alvéoles, zones)**
   - description : Gérer les emplacements (godet, seau, alvéole, zone de bac) ; découpage dynamique des bacs en zones (nom + ordre).
   - processus : `[]`
   - entités : Emplacement (C/L/E/S), Bac (L), Tour (L), Plateau de semis (L)
   - regles : Capacité maximale : godet = 1, autres illimitées ; la zone de bac est définie par un nom et un ordre (pas de géométrie).
3. **F-EM-03 — Gérer le placement des plateaux**
   - description : Enregistrer le placement d'un plateau de semis (lieu : serre / maison, exposition : noir / lumière) ; suggéré par l'application (éclairage de germination de la variété + stade de pousse), validé par l'utilisateur.
   - processus : `[Semis, Germination]`
   - entités : Placement du plateau (C/E), Plateau de semis (L), Variété (L)
   - regles : Un plateau a un historique de placements ; le plus récent est le placement courant.
4. **F-EM-04 — Consulter l'occupation des emplacements**
   - description : Consulter l'occupation de chaque emplacement (plants et groupes de plants présents).
   - processus : `[]`
   - entités : Emplacement (L), Plant (L), Groupe de plants (L)

Résumé : table des 4 fonctions (toutes v1).

- [x] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 6 avertissements + `OK — 14 fonctions verifiees dans 3 fichiers.` (exit 0)

---

### Task 5: 03-plants.md

**Files:**
- Create: `design/2-fonction/03-plants.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-PL-01…10

- [x] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 3 — Plants` + « Cycle de vie d'un plant, de sa création (semis ou achat) à son arrachage. »

Fonctions :

1. **F-PL-01 — Enregistrer un semis en plateau**
   - description : Saisir un semis en plateau (variété, lot, plateau, alvéoles/plugs, nombre de graines par plug) ; crée un plant par plug à l'état semé, consomme les graines et les Easyplug.
   - processus : `[Semis]`
   - entités : Plant (C), Lot de graines (E), Consommable de semis (E), Emplacement (E), Plateau de semis (L), Placement du plateau (C), Variété (L)
   - regles : Un plant est créé par plug, à l'état semé (suivi individuel) ; le plateau n'est pas consommé (libéré au repiquage) ; le placement initial du plateau est suggéré par l'application (éclairage de germination) et validé par l'utilisateur ; définir la date cible de germination.
2. **F-PL-02 — Enregistrer un semis direct**
   - description : Saisir un semis direct en zone de bac ou en seau (variété, lot, emplacement, nombre de graines approximatif) ; crée un groupe de plants à l'état semé.
   - processus : `[Semis]`
   - entités : Groupe de plants (C), Lot de graines (E), Emplacement (E), Variété (L)
   - regles : Le groupe de plants est créé à l'état semé (suivi par groupe, pas individuel) ; consommer les graines du lot (quantité approximative) ; définir la date cible de germination.
3. **F-PL-03 — Enregistrer la germination**
   - description : Enregistrer la levée (date de germination) d'un plant ou d'un groupe de plants ; mettre à jour l'état (semé → germé) ; calculer le taux de germination du lot.
   - processus : `[Germination]`
   - entités : Plant (E), Groupe de plants (E), Lot de graines (E)
   - regles : Le plant reste à l'état germé sur le plateau jusqu'à la présence de 4 feuilles ; pour un semis direct, le groupe passe à germé puis en croissance (immédiatement, pas de repiquage) ; taux de germination du lot : levées / semées (indicatif pour un semis direct).
4. **F-PL-04 — Scinder un plant (germination multiple)**
   - description : En cas de germination multiple dans un même plug, scinder le plant en plusieurs plants et repiquer les plants supplémentaires vers d'autres plugs.
   - processus : `[Germination]`
   - entités : Plant (C/E), Emplacement (E)
   - regles : Chaque plant scindé est rattaché à un plug/alvéole.
5. **F-PL-05 — Enregistrer un repiquage**
   - description : Transférer un plant du plateau vers l'emplacement cible (planifié si disponible, sinon un emplacement disponible) ; enregistrer le mouvement, libérer l'alvéole, occuper l'emplacement cible, mettre à jour l'état (germé → en croissance).
   - processus : `[Repiquage]`
   - entités : Plant (E), Mouvement (C), Emplacement (E), Plateau de semis (E)
   - regles : L'emplacement cible est planifié (déterminé lors de la planification) ; s'il est indisponible, choisir un emplacement disponible ; lorsque tous les plants d'un plateau sont transférés, libérer le plateau (disponible pour réutilisation).
6. **F-PL-06 — Mettre à jour l'état d'un plant / groupe**
   - description : Mettre à jour l'état d'un plant ou d'un groupe de plants (transition manuelle, ex. en croissance → récoltable).
   - processus : `[Croissance]`
   - entités : Plant (E), Groupe de plants (E)
   - regles : Le passage à l'état récoltable est manuel (décision de l'utilisateur) ; l'historique des transitions datées est conservé.
7. **F-PL-07 — Sélectionner un plant pour la production de graines**
   - description : Sélectionner un plant (en croissance ou récoltable) pour la production de graines ; le plant passe à l'état en production de graines et prolonge l'occupation de son emplacement.
   - processus : `[Production de graines]`
   - entités : Plant (E)
   - regles : Modélisé par un flag sur le plant (production_graines).
8. **F-PL-08 — Enregistrer l'arrachage**
   - description : Retirer un plant (ou un groupe de plants) de son emplacement après la dernière récolte ; libérer l'emplacement, mettre à jour l'état (arraché).
   - processus : `[Arrachage]`
   - entités : Plant (E), Groupe de plants (E), Emplacement (E)
   - regles : L'arrachage clôt le cycle du plant (fin de vie).
9. **F-PL-09 — Enregistrer l'achat de plants (création des plants)**
   - description : Enregistrer l'achat de plants déjà développés (fournisseur, référence, variété, date, quantité) ; créer les plants à l'état en croissance, choisir l'emplacement de chaque plant, occuper les emplacements.
   - processus : `[Achat de plants]`
   - entités : Plant (C), Emplacement (E), Fournisseur (L)
   - regles : Un plant acheté démarre directement à l'état en croissance (sans passer par semé ni germé).
10. **F-PL-10 — Consulter les plants et groupes**
    - description : Consulter la liste des plants et groupes de plants (état, emplacement, historique).
    - processus : `[]`
    - entités : Plant (L), Groupe de plants (L), Emplacement (L)

Résumé : table des 10 fonctions (toutes v1).

- [x] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 5 avertissements + `OK — 24 fonctions verifiees dans 4 fichiers.` (exit 0)

---

### Task 6: 04-recoltes.md

**Files:**
- Create: `design/2-fonction/04-recoltes.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-RE-01…05

- [x] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 4 — Récoltes` + « Prélèvements sur les plants et suivi post-récolte. »

Fonctions :

1. **F-RE-01 — Enregistrer une récolte**
   - description : Enregistrer une récolte sur un plant ou un groupe de plants (date, quantité dans l'unité de récolte de la culture, type unique / successive).
   - processus : `[Récolte]`
   - entités : Récolte (C), Plant (L), Groupe de plants (L)
   - regles : Récolte successive : le plant reste en place et reste récoltable ; récolte finale : procéder à l'arrachage.
2. **F-RE-02 — Enregistrer un gaspillage**
   - description : Enregistrer une quantité perdue/jetée (date, variété, quantité, motif, plant le cas échéant).
   - processus : `[Post-récolte]`
   - entités : Gaspillage (C), Motif de gaspillage (L), Variété (L), Plant (L)
3. **F-RE-03 — Gérer les motifs de gaspillage**
   - description : Créer, modifier, consulter et supprimer les motifs de gaspillage (liste contrôlée éditable).
   - processus : `[]`
   - entités : Motif de gaspillage (C/L/E/S)
4. **F-RE-04 — Consulter les récoltes et gaspillages**
   - description : Consulter les récoltes et les gaspillages enregistrés.
   - processus : `[]`
   - entités : Récolte (L), Gaspillage (L)
5. **F-RE-05 — Calculer les rendements par variété**
   - description : Calculer les rendements par variété (agrégat des quantités récoltées).
   - processus : `[Post-récolte]`
   - entités : Rendement (C/L), Récolte (L), Variété (L)
   - statut : hors_v1

Résumé : table des 5 fonctions (4 v1 + F-RE-05 hors v1).

- [x] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 4 avertissements + `OK — 29 fonctions verifiees dans 5 fichiers.` (exit 0)

---

### Task 7: 05-taches.md

**Files:**
- Create: `design/2-fonction/05-taches.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-TA-01…09

- [x] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 5 — Tâches` + « Actions à réaliser sur les plants et sur le système, avec rappels. »

Fonctions :

1. **F-TA-01 — Gérer les types de tâches**
   - description : Créer, modifier, consulter et supprimer les types de tâches (liste contrôlée éditable).
   - processus : `[]`
   - entités : Type de tâche (C/L/E/S)
2. **F-TA-02 — Planifier une tâche**
   - description : Planifier une tâche (type, cible : plant / groupe / système, date prévue) ; les tâches récurrentes portent une fréquence libre.
   - processus : `[Maintenance du système]`
   - entités : Tâche (C), Type de tâche (L), Plant (L), Groupe de plants (L)
   - regles : La fréquence est libre par tâche (ex. régulièrement, toutes les 2 semaines, saisonnière).
3. **F-TA-03 — Réaliser / annuler une tâche**
   - description : Marquer une tâche comme faite (avec date de réalisation et observations) ou annulée.
   - processus : `[Maintenance du système]`
   - entités : Tâche (E)
4. **F-TA-04 — Consulter les rappels (du jour / en retard)**
   - description : Consulter la vue des rappels (tâches du jour / en retard), dérivée de l'échéance des tâches.
   - processus : `[]`
   - entités : Rappel (L), Tâche (L)
   - regles : In-app uniquement (pas de notification externe).
5. **F-TA-05 — Enregistrer une distribution d'alimentation**
   - description : Enregistrer une distribution de granulés d'alimentation (date, quantité chargée, quantité distribuée effective, valeur paramétrée en vigueur).
   - processus : `[Maintenance du système]`
   - entités : Distribution d'alimentation (C), Réglage (L)
6. **F-TA-06 — Enregistrer un réglage du distributeur**
   - description : Enregistrer un nouveau réglage du distributeur automatique (date, valeur paramétrée) ; historique des réglages.
   - processus : `[Maintenance du système]`
   - entités : Réglage (C)
7. **F-TA-07 — Enregistrer un apport de sels minéraux**
   - description : Enregistrer un apport de sels minéraux (K, Mg, Fe) au bassin (date, quantité réelle versée par sel).
   - processus : `[Maintenance du système]`
   - entités : Apport de sels minéraux (C)
   - regles : La liste des sels est fixe (K, Mg, Fe) ; les quantités sont ajustables à chaque apport ; fréquence saisonnière (2 sem. mars–oct., 4 sem. oct.–mars).
8. **F-TA-08 — Enregistrer une mesure d'eau**
   - description : Enregistrer une mesure d'un paramètre d'eau du bassin (date, paramètre : NO3 / pH / température / KH / NO2, valeur, type de test).
   - processus : `[Maintenance du système]`
   - entités : Mesure d'eau (C)
   - regles : Un enregistrement par paramètre ; les fréquences de mesure peuvent différer par paramètre.
9. **F-TA-09 — Consulter les mesures d'eau et l'alimentation**
   - description : Consulter les mesures d'eau, les distributions d'alimentation et les réglages du distributeur.
   - processus : `[]`
   - entités : Mesure d'eau (L), Distribution d'alimentation (L), Réglage (L)

Résumé : table des 9 fonctions (toutes v1).

- [x] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 3 avertissements + `OK — 38 fonctions verifiees dans 6 fichiers.` (exit 0)

---

### Task 8: 06-planification.md

**Files:**
- Create: `design/2-fonction/06-planification.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-PA-01…07

- [x] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 6 — Planification` + « Anticipation des semis et des récoltes pour optimiser l'utilisation des emplacements. »

Fonctions :

1. **F-PA-01 — Planifier un semis**
   - description : Planifier un semis (variété, date prévue, mode plateau / direct, cible, quantité, dates cibles de germination/récolte).
   - processus : `[Planification]`
   - entités : Plan de semis (C/E), Variété (L), Plateau de semis (L), Emplacement (L)
   - regles : Mode plateau → plateau_cible ; mode direct → emplacement_cible (zone de bac ou seau).
2. **F-PA-02 — Saisir les instructions d'occupation**
   - description : Saisir les instructions de l'utilisateur pour le plan d'occupation : champs structurés (contraintes par variété — emplacement imposé, quantité cible, période) et texte libre (orientations générales).
   - processus : `[Planification]`
   - entités : Plan d'occupation (C/E), Instruction d'occupation (C), Variété (L), Emplacement (L)
3. **F-PA-03 — Calculer le plan d'occupation (IA)**
   - description : Calculer le plan d'occupation via l'IA (affectations emplacement / variété / période) : succession des cultures, éviter les emplacements vides, regrouper les plants d'une même variété, associer des espèces en symbiose, en tenant compte des emplacements adaptés à chaque culture et des instructions de l'utilisateur.
   - processus : `[Planification]`
   - entités : Plan d'occupation (E), Affectation (C), Emplacement (L), Variété (L), Association symbiotique (L), Emplacement adapté (L)
   - ia : oui
4. **F-PA-04 — Valider / rejeter le plan d'occupation**
   - description : Valider ou rejeter le plan d'occupation calculé par l'IA (avec date de validation).
   - processus : `[Planification]`
   - entités : Plan d'occupation (E)
   - regles : Statut de validation : en attente → validé ou rejeté (avec date_validation).
5. **F-PA-05 — Consulter le calendrier de semis**
   - description : Consulter le calendrier des semis planifiés.
   - processus : `[]`
   - entités : Plan de semis (L)
6. **F-PA-06 — Consulter la succession des cultures**
   - description : Consulter la succession des cultures dans chaque emplacement (dérivée de l'historique d'occupation).
   - processus : `[]`
   - entités : Succession de cultures (L), Emplacement (L)
7. **F-PA-07 — Mettre à jour le statut d'un plan de semis**
   - description : Mettre à jour le statut d'un plan de semis (planifié → réalisé / annulé).
   - processus : `[Planification, Semis]`
   - entités : Plan de semis (E)

Résumé : table des 7 fonctions (toutes v1 ; F-PA-03 ia: oui).

- [x] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 2 avertissements + `OK — 45 fonctions verifiees dans 7 fichiers.` (exit 0)

---

### Task 9: 07-tracabilite.md

**Files:**
- Create: `design/2-fonction/07-tracabilite.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-TR-01…04

- [x] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 7 — Traçabilité & Amélioration continue` + « Domaine transversal : trace toutes les opérations et leurs résultats dans le temps, pour une analyse d'année en année. »

Fonctions :

1. **F-TR-01 — Consulter le journal des opérations**
   - description : Consulter le journal des opérations (chronologie des opérations et des notes libres datées).
   - processus : `[]`
   - entités : Journal des opérations (L)
2. **F-TR-02 — Ajouter une note libre datée**
   - description : Ajouter une note / observation libre datée au journal des opérations (ex. « plants jaunissants dans la tour T3 »).
   - processus : `[]`
   - entités : Journal des opérations (C)
3. **F-TR-03 — Gérer les campagnes**
   - description : Créer, modifier, consulter et supprimer les campagnes (bornes de dates libres, défaut année civile).
   - processus : `[]`
   - entités : Campagne (C/L/E/S)
   - regles : Chaque opération est rattachée à la campagne dont l'intervalle contient sa date.
4. **F-TR-04 — Calculer les indicateurs de campagne**
   - description : Calculer les indicateurs agrégés sur une campagne (rendement par variété, taux de gaspillage, taux de germination, taux d'occupation).
   - processus : `[]`
   - entités : Indicateur (C/L), Campagne (L)
   - statut : hors_v1

Résumé : table des 4 fonctions (3 v1 + F-TR-04 hors v1).

- [x] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 1 avertissement + `OK — 49 fonctions verifiees dans 8 fichiers.` (exit 0)

---

### Task 10: 08-achat.md

**Files:**
- Create: `design/2-fonction/08-achat.md`

**Interfaces:**
- Consumes: conventions du README (task 2)
- Produces: F-AC-01…03

- [x] **Step 1: Écrire le fichier**

Entêtes : `# Domaine 8 — Achat` + « Suivi des achats de plants et de graines à réaliser, dérivés de la planification ou saisis manuellement. »

Fonctions :

1. **F-AC-01 — Créer un achat à réaliser**
   - description : Créer un achat à réaliser (type plant / graine, variété, quantité, unité, date cible, origine planification / manuel).
   - processus : `[Achat (plants et graines) à réaliser]`
   - entités : Achat à réaliser (C), Plan de semis (L), Variété (L)
   - regles : Origine planification → rattaché à un plan de semis.
2. **F-AC-02 — Enregistrer l'achat (statut → acheté)**
   - description : Enregistrer l'achat effectif (fournisseur, référence, date d'achat) ; statut → acheté ; si graine, créer un lot de graines ; si plant, créer les plants.
   - processus : `[Achat (plants et graines) à réaliser]`
   - entités : Achat à réaliser (E), Fournisseur (L), Lot de graines (C)
   - regles : Si type = graine : créer un nouveau Lot de graines (un lot par achat) ; si type = plant : déclencher F-PL-09 (création des plants).
3. **F-AC-03 — Consulter les achats à réaliser**
   - description : Consulter les achats à réaliser (statut à acheter / acheté).
   - processus : `[]`
   - entités : Achat à réaliser (L)

Résumé : table des 3 fonctions (toutes v1).

- [x] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: `OK — 52 fonctions verifiees dans 9 fichiers.` (exit 0, aucun avertissement)

---

### Task 11: Vérification finale et couverture spec

**Files:**
- Modify: aucun (contrôle uniquement)

**Interfaces:**
- Consumes: les 9 fichiers des tâches 2-10 + le script (task 1)
- Produces: confirmation que le livrable est complet et conforme

- [x] **Step 1: Vérification formelle complète**

Run: `python design/tools/verify-fonctions.py`
Expected: `OK — 52 fonctions verifiees dans 9 fichiers.` (exit 0, aucun avertissement, aucune erreur de xref ni de couverture)

- [x] **Step 2: Contrôle de couverture spec**

Vérifier manuellement, en croisant `design/specs/2026-11-20-modele-fonctions-design.md` :
1. Les 52 blocs YAML correspondent à l'inventaire de la spec (section 5) : 10 (01) + 4 (02) + 10 (03) + 5 (04) + 9 (05) + 7 (06) + 4 (07) + 3 (08).
2. Chaque marquage `statut` correspond à la spec : hors v1 = F-RE-05, F-TR-04 ; ia: oui = F-CS-06, F-PA-03.
3. Chaque fichier de domaine a ses 3 sections (`## Fonctions`, `## Résumé`) et sa table de résumé complète.
4. Les 8 décisions validées de la spec (section 2) sont respectées (granularité opération utilisateur, un fichier par domaine, vues incluses, script complet, blocs YAML de parsing).

- [x] **Step 3: Corriger les écarts éventuels**

Pour chaque écart trouvé : corriger le fichier concerné, relancer `python design/tools/verify-fonctions.py` (exit 0 attendu).

---

### Task 12: Corrections de complétude (relecture contexte / processus / entités)

**Contexte** : après livraison des 52 fonctions, une relecture de complétude a identifié des écarts entre le modèle de fonctions et le contexte / les processus / les entités. 11 décisions validées avec l'utilisateur.

**Fichiers modifiés :**
- `design/1-entité/05-taches.md` (nouvelle entité)
- `design/2-fonction/01-cultures-semences.md`, `02-emplacements.md`, `03-plants.md`, `04-recoltes.md`, `05-taches.md`, `06-planification.md`, `08-achat.md`
- `design/specs/2026-11-20-modele-fonctions-design.md` (inventaire 52 → 57)
- `design/2-fonction/README.md` (index)

**Corrections apportées :**

1. **5 nouvelles fonctions** :
   - F-PA-08 Ajuster le plan d'occupation (P11-4)
   - F-PA-09 Consulter le plan d'occupation (rôle lecture manquant)
   - F-PA-10 Prolonger l'occupation (production de graines) (P8-2)
   - F-PA-11 Suivre les écarts planifié/réel (P11-6)
   - F-TA-10 Gérer les valeurs cibles des paramètres d'eau (calendrier d'entretien)
2. **1 nouvelle entité** : `Valeur cible de paramètre d'eau` (1-entité/05-taches.md).
3. **Rôles lecture** : Mouvement (→ F-PL-10), Placement du plateau (→ F-EM-04), Apport de sels minéraux (→ F-TA-09).
4. **Journal des opérations (écriture)** sur les 19 fonctions opérationnelles : F-PL-01…09, F-RE-01/02, F-AC-01/02, F-TA-03/05/06/07/08, F-CS-08.
5. **F-TA-04** : `processus` → `[Maintenance du système]`.

**Décisions « laisser tel quel »** (pas de changement) : P5-1 (observations de développement), P9 (rendements/analyse restent hors_v1), quantités indicatives des sels.

- [x] **Vérification** : `python design/tools/verify-fonctions.py` → `OK — 57 fonctions verifiees dans 9 fichiers.` (exit 0).
