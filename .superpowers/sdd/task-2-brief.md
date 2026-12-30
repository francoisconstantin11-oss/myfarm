### Task 2: README.md (conventions)

**Files:**
- Create: `design/2-fonction/README.md`

**Interfaces:**
- Consumes: rien (premier fichier de 2-fonction)
- Produces: les conventions utilisées par toutes les tâches suivantes

- [ ] **Step 1: Écrire README.md**

Contenu :
- Titre `# Modèle de fonctions — Serre aquaponique`
- 1 phrase : « Documentation des fonctions de l'application, par domaine : 8 fichiers de domaine (`01` à `08`) + ce fichier de conventions. »
- `## Index` : table des 8 fichiers de domaine (fichier + domaine + préfixe id + nombre de fonctions)
- `## Conventions` :
  - Schéma du bloc YAML de fonction (copier depuis *Global Constraints*) — **dans un bloc ```text** (pas ```yaml, pour ne pas être compté comme fonction par le script)
  - Vocabulaire des rôles : `création`, `lecture`, `écriture`, `suppression`
  - Ids : `F-<préfixe>-<NN>`, préfixes par domaine (F-CS, F-EM, F-PL, F-RE, F-TA, F-PA, F-TR, F-AC)
  - `statut` : `v1` (défaut) | `hors_v1`
  - `ia` : `oui` | `non` (défaut)
  - Structure d'un fichier de domaine (3 sections)
- `## Scripts` : table avec `design/tools/verify-fonctions.py` (rôle + lancement + flags `--no-xref`, `--refs`)

Contenu de la table `## Index` (à reproduire) :

| Fichier | Domaine | Préfixe id | Fonctions |
|---|---|---|---|
| `01-cultures-semences.md` | Cultures & Semences | `F-CS` | 10 |
| `02-emplacements.md` | Emplacements | `F-EM` | 4 |
| `03-plants.md` | Plants | `F-PL` | 10 |
| `04-recoltes.md` | Récoltes | `F-RE` | 5 |
| `05-taches.md` | Tâches | `F-TA` | 9 |
| `06-planification.md` | Planification | `F-PA` | 7 |
| `07-tracabilite.md` | Traçabilité & Amélioration continue | `F-TR` | 4 |
| `08-achat.md` | Achat | `F-AC` | 3 |

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-fonctions.py --no-xref`
Expected: 8 avertissements « fichier manquant » + `OK — 0 fonctions verifiees dans 1 fichiers.` (exit 0)
