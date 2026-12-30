# Domaine 7 — Traçabilité & Amélioration continue

Domaine transversal : trace toutes les opérations et leurs résultats dans le temps, pour une analyse d'année en année.

## Fonctions

### F-TR-01 — Consulter le journal des opérations

```yaml
F-TR-01:
  nom: Consulter le journal des opérations
  description: Consulter le journal des opérations (chronologie des opérations et des notes libres datées).
  domaine: Traçabilité & Amélioration continue
  processus: []
  entites:
    - entite: Journal des opérations
      roles: [lecture]
```

### F-TR-02 — Ajouter une note libre datée

```yaml
F-TR-02:
  nom: Ajouter une note libre datée
  description: Ajouter une note / observation libre datée au journal des opérations (ex. « plants jaunissants dans la tour T3 »).
  domaine: Traçabilité & Amélioration continue
  processus: []
  entites:
    - entite: Journal des opérations
      roles: [création]
```

### F-TR-03 — Gérer les campagnes

```yaml
F-TR-03:
  nom: Gérer les campagnes
  description: Créer, modifier, consulter et supprimer les campagnes (bornes de dates libres, défaut année civile).
  domaine: Traçabilité & Amélioration continue
  processus: []
  entites:
    - entite: Campagne
      roles: [création, lecture, écriture, suppression]
  regles:
    - Chaque opération est rattachée à la campagne dont l'intervalle contient sa date.
```

### F-TR-04 — Calculer les indicateurs de campagne

```yaml
F-TR-04:
  nom: Calculer les indicateurs de campagne
  description: Calculer les indicateurs agrégés sur une campagne (rendement par variété, taux de gaspillage, taux de germination, taux d'occupation).
  domaine: Traçabilité & Amélioration continue
  processus: []
  entites:
    - entite: Indicateur
      roles: [création, lecture]
    - entite: Campagne
      roles: [lecture]
  statut: hors_v1
```

## Résumé

| Id | Fonction | Processus | Entités (rôles) | Statut |
|---|---|---|---|---|
| F-TR-01 | Consulter le journal des opérations | — | Journal des opérations (L) | v1 |
| F-TR-02 | Ajouter une note libre datée | — | Journal des opérations (C) | v1 |
| F-TR-03 | Gérer les campagnes | — | Campagne (C/L/E/S) | v1 |
| F-TR-04 | Calculer les indicateurs de campagne | — | Indicateur (C/L), Campagne (L) | hors v1 |
