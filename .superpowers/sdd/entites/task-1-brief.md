### Task 1: README.md (conventions + structures partagées)

**Files:**
- Create: `design/1-entité/README.md`

**Interfaces:**
- Consumes: rien (premier fichier)
- Produces: les conventions utilisées par toutes les tâches suivantes ; les structures partagées `Plage de mois` et `Plage de dates` (référencées par les tâches 3 et 8)

- [ ] **Step 1: Écrire README.md**

Contenu :
- Titre `# Modèle d'entités — Serre aquaponique`
- `## Index` : table des 8 fichiers de domaine (fichier + entités qu'il contient)
- `## Conventions` : schéma du bloc YAML, vocabulaire des types, marquages `statut`, notation des relations, obligation conditionnelle, structure d'un fichier de domaine (copier depuis la section *Global Constraints* de ce plan)
- `## Structures partagées` : un `### <Structure>` + bloc YAML par structure :

```yaml
Plage de mois:
  statut: structure
  description: Plage de mois de l'année ; retour sur l'année possible (ex. oct.–mars).
  champs:
    - nom: debut_mois
      type: entier
      obligatoire: oui
      description: Mois de début (1-12).
    - nom: fin_mois
      type: entier
      obligatoire: oui
      description: Mois de fin (1-12) ; si fin < début, la plage retourne sur l'année.
  relations: []
```

```yaml
Plage de dates:
  statut: structure
  description: Plage de dates, bornes incluses.
  champs:
    - nom: date_debut
      type: date
      obligatoire: oui
      description: Date de début.
    - nom: date_fin
      type: date
      obligatoire: oui
      description: Date de fin.
  relations: []
```

- [ ] **Step 2: Vérifier**

Run: `python design/tools/verify-entites.py --no-xref`
Expected: 8 avertissements « fichier manquant » + `OK — 2 entités/structures vérifiées dans 1 fichiers.` (exit 0)

---

