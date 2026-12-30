import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDbHandle } from "@/db";
import {
  bac,
  culture,
  emplacement,
  groupePlants,
  lotGraines,
  plant,
  tour,
  variete,
} from "@/db/schema";
import {
  annulerTache,
  calculerProchaineEcheance,
  consulterMaintenance,
  consulterRappels,
  creerTypeTache,
  enregistrerApportSels,
  enregistrerDistributionAlimentation,
  enregistrerMesureEau,
  enregistrerReglageDistributeur,
  evaluerConformiteMesure,
  listerApportsSels,
  listerCiblesEau,
  listerDistributionsAlimentation,
  listerMesuresEau,
  listerReglagesDistributeur,
  listerTaches,
  listerTypesTaches,
  modifierTache,
  modifierTypeTache,
  obtenirReglageCourant,
  obtenirTache,
  planifierTache,
  realiserTache,
  supprimerCibleEau,
  supprimerTache,
  supprimerTypeTache,
  upsertCibleEau,
} from "@/modules/taches";
import { listerJournal } from "@/modules/tracabilite";
import {
  ConflictError,
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";

/**
 * Helper pour insérer un plant et un groupe de plants minimaux en base de test
 * afin de tester les tâches ciblant `plant` et `groupe`.
 */
function creerPlantEtGroupeTest(handle: TestDbHandle): {
  plantId: number;
  groupeId: number;
} {
  const cult = handle.db
    .insert(culture)
    .values({ nom: "Laitue test", uniteRecolte: "g" })
    .returning()
    .get();
  const varRow = handle.db
    .insert(variete)
    .values({ nom: "Batavia test", cultureId: cult.id })
    .returning()
    .get();
  const lot = handle.db
    .insert(lotGraines)
    .values({
      varieteId: varRow.id,
      typeSemence: "fertile",
      origine: "achat",
      quantiteInitiale: 100,
      unite: "graines",
    })
    .returning()
    .get();
  const tourRow = handle.db
    .insert(tour)
    .values({ numero: "T1" })
    .returning()
    .get();
  const godet = handle.db
    .insert(emplacement)
    .values({ type: "godet", tourId: tourRow.id, position: 1 })
    .returning()
    .get();
  const bacRow = handle.db
    .insert(bac)
    .values({ numero: "B1" })
    .returning()
    .get();
  const zone = handle.db
    .insert(emplacement)
    .values({ type: "zone de bac", bacId: bacRow.id, nom: "Zone 1", ordre: 1 })
    .returning()
    .get();

  const plantRow = handle.db
    .insert(plant)
    .values({
      varieteId: varRow.id,
      origine: "semis",
      lotGrainesId: lot.id,
      dateSemis: "2026-03-01",
      nombreGraines: 2,
      emplacementId: godet.id,
      etat: "en croissance",
    })
    .returning()
    .get();

  const groupeRow = handle.db
    .insert(groupePlants)
    .values({
      varieteId: varRow.id,
      emplacementId: zone.id,
      lotGrainesId: lot.id,
      nombreGraines: 20,
      dateSemis: "2026-03-05",
      etat: "en croissance",
    })
    .returning()
    .get();

  return { plantId: plantRow.id, groupeId: groupeRow.id };
}

describe("Domaine 5 — Tâches & Maintenance Aquaponique (F-TA-01..10)", () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  // ==========================================================================
  // Fonctions pures : recurrence.ts
  // ==========================================================================

  describe("Fonctions pures — calculerProchaineEcheance & evaluerConformiteMesure", () => {
    it("applique la règle saisonnière sels minéraux (mars–octobre = +14 j, novembre–février = +28 j)", () => {
      // Haute saison : mars (3) à octobre (10) → +14 jours
      expect(calculerProchaineEcheance("2026-03-01", "saisonnière")).toBe(
        "2026-03-15",
      );
      expect(
        calculerProchaineEcheance(
          "2026-06-10",
          "saisonnière : 2 sem. mars–oct., 4 sem. oct.–mars",
        ),
      ).toBe("2026-06-24");
      expect(calculerProchaineEcheance("2026-10-20", "sels minéraux")).toBe(
        "2026-11-03",
      );

      // Basse saison : novembre (11), décembre (12), janvier (1), février (2) → +28 jours
      expect(calculerProchaineEcheance("2026-11-01", "saisonnière")).toBe(
        "2026-11-29",
      );
      expect(calculerProchaineEcheance("2026-12-15", "saisonnière")).toBe(
        "2027-01-12",
      );
      expect(calculerProchaineEcheance("2026-01-10", "sels")).toBe(
        "2026-02-07",
      );
      expect(calculerProchaineEcheance("2026-02-15", "saisonnière")).toBe(
        "2026-03-15",
      );
    });

    it("gère les motifs courants français, les motifs numériques et le défaut +7 j", () => {
      expect(calculerProchaineEcheance("2026-04-10", "quotidien")).toBe(
        "2026-04-11",
      );
      expect(calculerProchaineEcheance("2026-04-10", "Tous les jours")).toBe(
        "2026-04-11",
      );
      expect(calculerProchaineEcheance("2026-04-10", "régulièrement")).toBe(
        "2026-04-13",
      );
      expect(
        calculerProchaineEcheance("2026-04-10", "toutes les semaines"),
      ).toBe("2026-04-17");
      expect(calculerProchaineEcheance("2026-04-10", "hebdomadaire")).toBe(
        "2026-04-17",
      );
      expect(
        calculerProchaineEcheance("2026-04-10", "toutes les 2 semaines"),
      ).toBe("2026-04-24");
      expect(calculerProchaineEcheance("2026-04-10", "bimensuel")).toBe(
        "2026-04-24",
      );
      expect(
        calculerProchaineEcheance("2026-04-10", "toutes les 3 semaines"),
      ).toBe("2026-05-01");
      expect(calculerProchaineEcheance("2026-04-10", "tous les 5 jours")).toBe(
        "2026-04-15",
      );
      expect(calculerProchaineEcheance("2026-04-10", "tous les mois")).toBe(
        "2026-05-10",
      );
      expect(calculerProchaineEcheance("2026-01-31", "mensuel")).toBe(
        "2026-02-28",
      );
      expect(calculerProchaineEcheance("2026-04-10", "tous les 3 mois")).toBe(
        "2026-07-10",
      );
      expect(calculerProchaineEcheance("2026-04-10", "tous les ans")).toBe(
        "2027-04-10",
      );
      expect(calculerProchaineEcheance("2024-02-29", "annuel")).toBe(
        "2025-02-28",
      );
      // Texte libre non standard → défaut +7 j
      expect(
        calculerProchaineEcheance("2026-04-10", "selon météo et chaleur"),
      ).toBe("2026-04-17");
    });

    it("rejette une date de référence invalide", () => {
      expect(() =>
        calculerProchaineEcheance("2026-02-30", "hebdomadaire"),
      ).toThrow(ValidationError);
      expect(() =>
        calculerProchaineEcheance("10/04/2026", "hebdomadaire"),
      ).toThrow(ValidationError);
    });

    it("évalue la conformité des mesures d'eau sur toutes les configurations de bornes", () => {
      // NO3 : 25–100
      expect(
        evaluerConformiteMesure(24.9, { valeurMin: 25, valeurMax: 100 }),
      ).toBe("hors_cible_bas");
      expect(
        evaluerConformiteMesure(25, { valeurMin: 25, valeurMax: 100 }),
      ).toBe("conforme");
      expect(
        evaluerConformiteMesure(100, { valeurMin: 25, valeurMax: 100 }),
      ).toBe("conforme");
      expect(
        evaluerConformiteMesure(100.1, { valeurMin: 25, valeurMax: 100 }),
      ).toBe("hors_cible_haut");

      // Température : < 30 (pas de borne basse)
      expect(
        evaluerConformiteMesure(12, { valeurMin: null, valeurMax: 30 }),
      ).toBe("conforme");
      expect(
        evaluerConformiteMesure(31.5, { valeurMin: null, valeurMax: 30 }),
      ).toBe("hors_cible_haut");

      // KH : > 60 (pas de borne haute)
      expect(
        evaluerConformiteMesure(45, { valeurMin: 60, valeurMax: null }),
      ).toBe("hors_cible_bas");
      expect(
        evaluerConformiteMesure(110, { valeurMin: 60, valeurMax: null }),
      ).toBe("conforme");

      // NO2 : = 0
      expect(evaluerConformiteMesure(0, { valeurMin: 0, valeurMax: 0 })).toBe(
        "conforme",
      );
      expect(evaluerConformiteMesure(0.5, { valeurMin: 0, valeurMax: 0 })).toBe(
        "hors_cible_haut",
      );
    });
  });

  // ==========================================================================
  // F-TA-01 — CRUD Type de tâche
  // ==========================================================================

  describe("F-TA-01 — CRUD Type de tâche", () => {
    it("crée, liste, modifie et supprime un type de tâche en gérant unicité et FK", () => {
      const t1 = creerTypeTache(handle.db, { nom: "Purge filtre" });
      const t2 = creerTypeTache(handle.db, { nom: "Apport sels" });
      expect(listerTypesTaches(handle.db).map((t) => t.nom)).toEqual([
        "Apport sels",
        "Purge filtre",
      ]);

      // Unicité -> ConflictError
      expect(() =>
        creerTypeTache(handle.db, { nom: "Purge filtre" }),
      ).toThrow(ConflictError);

      // Modification
      const mod = modifierTypeTache(handle.db, t1.id, {
        nom: "Purge vannes & filtre",
      });
      expect(mod.nom).toBe("Purge vannes & filtre");

      // Référencé par une tâche -> suppression bloquée (ConflictError)
      planifierTache(handle.db, {
        typeId: t2.id,
        cible: "système",
        datePrevue: "2026-04-15",
      });
      expect(() => supprimerTypeTache(handle.db, t2.id)).toThrow(ConflictError);

      // Non référencé -> suppression réussie
      const sup = supprimerTypeTache(handle.db, t1.id);
      expect(sup.id).toBe(t1.id);
      expect(() => supprimerTypeTache(handle.db, 9999)).toThrow(NotFoundError);
    });
  });

  // ==========================================================================
  // F-TA-02, F-TA-03, F-TA-04 — Planification, Réalisation/Annulation & Rappels
  // ==========================================================================

  describe("F-TA-02, F-TA-03 & F-TA-04 — Tâches, récurrence automatique et rappels", () => {
    it("valide la cohérence cible/récurrence et supporte les 3 cibles (système, plant, groupe)", () => {
      const type = creerTypeTache(handle.db, { nom: "Taille / entretien" });
      const { plantId, groupeId } = creerPlantEtGroupeTest(handle);

      // Rejets de cohérence
      expect(() =>
        planifierTache(handle.db, {
          typeId: type.id,
          cible: "plant",
          datePrevue: "2026-04-10",
        }),
      ).toThrow();
      expect(() =>
        planifierTache(handle.db, {
          typeId: type.id,
          cible: "groupe",
          ciblePlantId: plantId,
          datePrevue: "2026-04-10",
        }),
      ).toThrow();
      expect(() =>
        planifierTache(handle.db, {
          typeId: type.id,
          cible: "système",
          ciblePlantId: plantId,
          datePrevue: "2026-04-10",
        }),
      ).toThrow();
      expect(() =>
        planifierTache(handle.db, {
          typeId: type.id,
          cible: "système",
          datePrevue: "2026-04-10",
          recurrente: true,
        }),
      ).toThrow();

      // Cible inexistante -> NotFoundError
      expect(() =>
        planifierTache(handle.db, {
          typeId: type.id,
          cible: "plant",
          ciblePlantId: 9999,
          datePrevue: "2026-04-10",
        }),
      ).toThrow(NotFoundError);

      // Créations valides sur les 3 cibles
      const tSys = planifierTache(handle.db, {
        typeId: type.id,
        cible: "système",
        datePrevue: "2026-04-10",
      });
      const tPlant = planifierTache(handle.db, {
        typeId: type.id,
        cible: "plant",
        ciblePlantId: plantId,
        datePrevue: "2026-04-11",
        observations: "Retirer feuilles basses",
      });
      const tGroupe = planifierTache(handle.db, {
        typeId: type.id,
        cible: "groupe",
        cibleGroupeId: groupeId,
        datePrevue: "2026-04-12",
        recurrente: true,
        frequence: "toutes les semaines",
      });

      expect(tSys.statut).toBe("à faire");
      expect(tSys.prochaineEcheance).toBeNull();
      expect(tPlant.ciblePlantId).toBe(plantId);
      expect(tGroupe.cibleGroupeId).toBe(groupeId);
      expect(tGroupe.prochaineEcheance).toBe("2026-04-19");

      // Modification d'une tâche à faire
      const mod = modifierTache(handle.db, tSys.id, {
        datePrevue: "2026-04-14",
        observations: "Décalée",
      });
      expect(mod.datePrevue).toBe("2026-04-14");
      expect(mod.observations).toBe("Décalée");

      // Filtres
      expect(listerTaches(handle.db, { cible: "groupe" })).toHaveLength(1);
      expect(listerTaches(handle.db, { recurrente: true })).toHaveLength(1);

      // Suppression
      supprimerTache(handle.db, tPlant.id);
      expect(() => obtenirTache(handle.db, tPlant.id)).toThrow(NotFoundError);
    });

    it("réalise une tâche récurrente en transaction unique : crée l'occurrence suivante et journalise", () => {
      const typeSels = creerTypeTache(handle.db, {
        nom: "Apport de sels minéraux",
      });

      const tacheAvril = planifierTache(handle.db, {
        typeId: typeSels.id,
        cible: "système",
        datePrevue: "2026-04-10",
        recurrente: true,
        frequence: "saisonnière : 2 sem. mars–oct., 4 sem. oct.–mars",
      });

      // Réalisation le 12 avril (haute saison -> +14 j = 26 avril)
      const res = realiserTache(handle.db, tacheAvril.id, {
        dateRealisation: "2026-04-12",
        observations: "50g K, 50g Mg, 2g Fe versés",
      });

      expect(res.tache.statut).toBe("faite");
      expect(res.tache.dateRealisation).toBe("2026-04-12");
      expect(res.tache.observations).toBe("50g K, 50g Mg, 2g Fe versés");
      expect(res.prochaineOccurrence).not.toBeNull();
      expect(res.prochaineOccurrence?.statut).toBe("à faire");
      expect(res.prochaineOccurrence?.datePrevue).toBe("2026-04-26");
      expect(res.prochaineOccurrence?.recurrente).toBe(true);
      expect(res.prochaineOccurrence?.frequence).toBe(tacheAvril.frequence);

      // Impossible de re-réaliser ou annuler une tâche déjà faite
      expect(() =>
        realiserTache(handle.db, tacheAvril.id, {
          dateRealisation: "2026-04-13",
        }),
      ).toThrow(InvalidTransitionError);
      expect(() => annulerTache(handle.db, tacheAvril.id)).toThrow(
        InvalidTransitionError,
      );

      // Vérification du journal
      const journal = listerJournal(handle.db, {
        typeOperation: "maintenance",
      });
      expect(journal.total).toBe(1);
      expect(journal.items[0]?.id).toBe(res.journalId);
      expect(journal.items[0]?.date).toBe("2026-04-12");
      expect(journal.items[0]?.operationSource).toBe(`tache:${tacheAvril.id}`);
      expect(journal.items[0]?.resultat).toContain("2026-04-26");

      // Réalisation d'une tâche saisonnière en novembre (basse saison -> +28 j)
      const tacheNov = planifierTache(handle.db, {
        typeId: typeSels.id,
        cible: "système",
        datePrevue: "2026-11-05",
        recurrente: true,
        frequence: "saisonnière",
      });
      const resNov = realiserTache(handle.db, tacheNov.id, {
        dateRealisation: "2026-11-05",
      });
      expect(resNov.prochaineOccurrence?.datePrevue).toBe("2026-12-03");

      // Annulation d'une tâche récurrente : ne crée pas d'occurrence suivante mais journalise
      const nbAvant = listerTaches(handle.db).length;
      const annulee = annulerTache(handle.db, resNov.prochaineOccurrence!.id, {
        date: "2026-12-01",
        observations: "Bassin en hivernage",
      });
      expect(annulee.tache.statut).toBe("annulée");
      expect(listerTaches(handle.db).length).toBe(nbAvant);
      expect(
        listerJournal(handle.db, { typeOperation: "maintenance" }).total,
      ).toBe(3);
    });

    it("F-TA-04 : retourne les rappels du jour et en retard avec enRetard exact", () => {
      const type = creerTypeTache(handle.db, { nom: "Test eau" });

      const enRetard = planifierTache(handle.db, {
        typeId: type.id,
        cible: "système",
        datePrevue: "2026-04-08",
      });
      const duJour = planifierTache(handle.db, {
        typeId: type.id,
        cible: "système",
        datePrevue: "2026-04-10",
      });
      const aVenirProche = planifierTache(handle.db, {
        typeId: type.id,
        cible: "système",
        datePrevue: "2026-04-12",
      });
      const lointaine = planifierTache(handle.db, {
        typeId: type.id,
        cible: "système",
        datePrevue: "2026-04-25",
      });
      const dejaFaite = planifierTache(handle.db, {
        typeId: type.id,
        cible: "système",
        datePrevue: "2026-04-07",
      });
      realiserTache(handle.db, dejaFaite.id, {
        dateRealisation: "2026-04-07",
      });

      // Rappels stricts au 2026-04-10
      const rappels = consulterRappels(handle.db, "2026-04-10");
      expect(rappels).toHaveLength(2);
      expect(rappels[0]?.tache.id).toBe(enRetard.id);
      expect(rappels[0]?.echeance).toBe("2026-04-08");
      expect(rappels[0]?.enRetard).toBe(true);

      expect(rappels[1]?.tache.id).toBe(duJour.id);
      expect(rappels[1]?.echeance).toBe("2026-04-10");
      expect(rappels[1]?.enRetard).toBe(false);

      // Avec fenêtre à venir de +3 jours (inclut 2026-04-12, exclut 2026-04-25)
      const rappelsEtendus = consulterRappels(handle.db, "2026-04-10", {
        inclureAVenirJours: 3,
      });
      expect(rappelsEtendus.map((r) => r.tache.id)).toEqual([
        enRetard.id,
        duJour.id,
        aVenirProche.id,
      ]);
      expect(rappelsEtendus[2]?.enRetard).toBe(false);
      expect(rappelsEtendus.some((r) => r.tache.id === lointaine.id)).toBe(
        false,
      );
    });
  });

  // ==========================================================================
  // F-TA-05..10 — Maintenance aquaponique
  // ==========================================================================

  describe("F-TA-05..10 — Alimentation, réglages, sels minéraux, mesures d'eau & cibles", () => {
    it("enregistre réglages, distributions (auto-liées au réglage courant), sels et journalise automatiquement", () => {
      // Distribution sans aucun réglage existant -> reglageId = null
      const d0 = enregistrerDistributionAlimentation(handle.db, {
        date: "2026-03-01",
        quantiteChargee: 250,
      });
      expect(d0.reglageId).toBeNull();
      expect(d0.reglage).toBeNull();

      // F-TA-06 : deux réglages successifs
      const r1 = enregistrerReglageDistributeur(handle.db, {
        date: "2026-03-10",
        valeur: 15,
      });
      const r2 = enregistrerReglageDistributeur(handle.db, {
        date: "2026-04-01",
        valeur: 25,
      });
      expect(obtenirReglageCourant(handle.db)?.id).toBe(r2.id);
      expect(listerReglagesDistributeur(handle.db)).toHaveLength(2);

      // F-TA-05 : distribution liée automatiquement au réglage courant (r2)
      const d1 = enregistrerDistributionAlimentation(handle.db, {
        date: "2026-04-05",
        quantiteChargee: 500,
        quantiteDistribuee: 480,
      });
      expect(d1.reglageId).toBe(r2.id);
      expect(d1.reglage?.valeur).toBe(25);

      // F-TA-05 : distribution avec reglageId explicite (r1)
      const d2 = enregistrerDistributionAlimentation(handle.db, {
        date: "2026-03-15",
        quantiteChargee: 300,
        reglageId: r1.id,
      });
      expect(d2.reglageId).toBe(r1.id);

      // F-TA-05 : reglageId inexistant -> NotFoundError
      expect(() =>
        enregistrerDistributionAlimentation(handle.db, {
          date: "2026-04-06",
          quantiteChargee: 100,
          reglageId: 9999,
        }),
      ).toThrow(NotFoundError);

      // F-TA-07 : apport de sels minéraux
      const apport = enregistrerApportSels(handle.db, {
        date: "2026-04-10",
        quantiteK: 50,
        quantiteMg: 50,
        quantiteFe: 2,
      });
      expect(apport.quantiteK).toBe(50);
      expect(apport.quantiteFe).toBe(2);
      expect(listerApportsSels(handle.db)).toHaveLength(1);
      expect(listerDistributionsAlimentation(handle.db)).toHaveLength(3);

      // Vérification de la journalisation automatique
      expect(
        listerJournal(handle.db, {
          typeOperation: "distribution d'alimentation",
        }).total,
      ).toBe(3);
      expect(
        listerJournal(handle.db, { typeOperation: "maintenance" }).total,
      ).toBe(2);
      expect(
        listerJournal(handle.db, { typeOperation: "apport de sels minéraux" })
          .total,
      ).toBe(1);
    });

    it("F-TA-08, F-TA-09 & F-TA-10 : CRUD cibles d'eau, mesures d'eau avec conformité et vue consolidée", () => {
      // F-TA-10 : upsert des cibles
      const cPh = upsertCibleEau(handle.db, {
        parametre: "pH",
        valeurMin: 6.5,
        valeurMax: 7.0,
        unite: "pH",
      });
      upsertCibleEau(handle.db, {
        parametre: "NO3",
        valeurMin: 25,
        valeurMax: 100,
        unite: "mg/L",
      });
      upsertCibleEau(handle.db, {
        parametre: "température",
        valeurMin: null,
        valeurMax: 30,
        unite: "°C",
      });
      upsertCibleEau(handle.db, {
        parametre: "KH",
        valeurMin: 60,
        valeurMax: null,
        unite: "mg/L",
      });
      upsertCibleEau(handle.db, {
        parametre: "NO2",
        valeurMin: 0,
        valeurMax: 0,
        unite: "mg/L",
      });

      expect(listerCiblesEau(handle.db)).toHaveLength(5);

      // Mise à jour par upsert sur même paramètre
      const cPhMod = upsertCibleEau(handle.db, {
        parametre: "pH",
        valeurMin: 6.6,
        valeurMax: 7.2,
      });
      expect(cPhMod.id).toBe(cPh.id);
      expect(cPhMod.valeurMin).toBe(6.6);
      expect(cPhMod.unite).toBe("pH"); // unité préservée

      // Validation bornes min > max rejetée
      expect(() =>
        upsertCibleEau(handle.db, {
          parametre: "NO3",
          valeurMin: 120,
          valeurMax: 50,
        }),
      ).toThrow();

      // F-TA-08 : enregistrement des mesures d'eau
      const mPhOk = enregistrerMesureEau(handle.db, {
        date: "2026-04-01",
        parametre: "pH",
        valeur: 6.8,
        typeTest: "numérique",
      });
      expect(mPhOk.conformite).toBe("conforme");
      expect(mPhOk.horsCible).toBe(false);

      const mPhHaut = enregistrerMesureEau(handle.db, {
        date: "2026-04-10",
        parametre: "pH",
        valeur: 7.6,
        typeTest: "goutte",
      });
      expect(mPhHaut.conformite).toBe("hors_cible_haut");
      expect(mPhHaut.horsCible).toBe(true);

      const mKhBas = enregistrerMesureEau(handle.db, {
        date: "2026-04-10",
        parametre: "KH",
        valeur: 40,
        typeTest: "bandelette",
      });
      expect(mKhBas.conformite).toBe("hors_cible_bas");
      expect(mKhBas.horsCible).toBe(true);

      const mNo2Ok = enregistrerMesureEau(handle.db, {
        date: "2026-04-10",
        parametre: "NO2",
        valeur: 0,
        typeTest: "bandelette",
      });
      expect(mNo2Ok.conformite).toBe("conforme");

      // Journalisation automatique des 4 mesures d'eau
      const journalEau = listerJournal(handle.db, {
        typeOperation: "mesure d'eau",
      });
      expect(journalEau.total).toBe(4);
      expect(journalEau.items.some((j) => j.resultat?.includes("hors_cible_haut"))).toBe(
        true,
      );

      // F-TA-09 : consultation consolidée
      enregistrerReglageDistributeur(handle.db, {
        date: "2026-04-02",
        valeur: 20,
      });
      enregistrerDistributionAlimentation(handle.db, {
        date: "2026-04-09",
        quantiteChargee: 400,
      });
      enregistrerApportSels(handle.db, {
        date: "2026-04-08",
        quantiteK: 50,
        quantiteMg: 50,
        quantiteFe: 2,
      });

      const synthese = consulterMaintenance(handle.db);
      expect(synthese.mesuresEau).toHaveLength(4);
      expect(synthese.ciblesEau).toHaveLength(5);
      expect(synthese.distributions).toHaveLength(1);
      expect(synthese.reglages).toHaveLength(1);
      expect(synthese.reglageCourant?.valeur).toBe(20);
      expect(synthese.apportsSels).toHaveLength(1);

      // Dernier relevé par paramètre
      expect(synthese.derniersRelevesParParametre.pH?.id).toBe(mPhHaut.id);
      expect(synthese.derniersRelevesParParametre.pH?.conformite).toBe(
        "hors_cible_haut",
      );
      expect(synthese.derniersRelevesParParametre.KH?.id).toBe(mKhBas.id);
      expect(synthese.derniersRelevesParParametre.NO2?.id).toBe(mNo2Ok.id);
      expect(synthese.derniersRelevesParParametre.NO3).toBeNull();
      expect(synthese.derniersRelevesParParametre.température).toBeNull();

      // Filtre par paramètre
      expect(
        listerMesuresEau(handle.db, { parametre: "pH" }).map((m) => m.valeur),
      ).toEqual([7.6, 6.8]);

      // Suppression d'une cible -> les mesures ultérieures ont conformite = null
      supprimerCibleEau(handle.db, "NO2");
      expect(listerCiblesEau(handle.db)).toHaveLength(4);
      const mNo2SansCible = enregistrerMesureEau(handle.db, {
        date: "2026-04-11",
        parametre: "NO2",
        valeur: 0,
        typeTest: "bandelette",
      });
      expect(mNo2SansCible.cible).toBeNull();
      expect(mNo2SansCible.conformite).toBeNull();
      expect(mNo2SansCible.horsCible).toBe(false);
    });
  });
});
