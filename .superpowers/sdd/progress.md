# Progress — Modèle de fonctions (design/2-fonction)

Plan: design/plans/2026-11-20-modele-fonctions.md

Task 1: complete (verify-fonctions.py créé et testé : --refs 39 entités / 29 physiques / 12 processus / 8 domaines ; --no-xref exit 0, 9 avertissements fichier manquant)
Task 2: complete (2-fonction/README.md, review clean ; 1 minor cosmétique dans le rapport, pas de fix)
Task 3: complete (01-cultures-semences.md, 10 fonctions, review clean ; FIX bug verify-fonctions.py qui rejetait `processus: []` — fix minimal validé, rétroporté dans le plan)
Task 4: complete (02-emplacements.md, 4 fonctions, review clean sans réserve ; chaînes contenant `: ` quotées en double — à retenir pour les tâches suivantes)
Task 5: complete (03-plants.md, 10 fonctions, review clean ; 1 minor capitalisation « Taux », acceptable)
Task 6: complete (04-recoltes.md, 5 fonctions, review clean sans réserve ; F-RE-05 hors_v1 correct)
Task 7: complete (05-taches.md, 9 fonctions, review clean sans réserve)
Task 8: complete (06-planification.md, 7 fonctions, review clean ; F-PA-03 ia:oui correct ; 1 minor console non bloquant)
Task 9: complete (07-tracabilite.md, 4 fonctions, review clean sans réserve ; F-TR-04 hors_v1 correct)
Task 10: complete (08-achat.md, 3 fonctions, review clean sans réserve ; règle F-AC-02 quotée)
Task 11: complete (vérification finale : `python design/tools/verify-fonctions.py` → OK 52 fonctions / 9 fichiers, exit 0, aucun avertissement/xref/couverture ; couverture spec vérifiée : 52 blocs = 10+4+10+5+9+7+4+3, marquages hors_v1=F-RE-05/F-TR-04 + ia:oui=F-CS-06/F-PA-03, 3 sections + table résumé complètes sur les 8 fichiers, 8 décisions respectées)
