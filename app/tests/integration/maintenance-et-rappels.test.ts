import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/db";
import { seedDatabase } from "@/db/seed";
import {
  consulterMaintenance,
  consulterRappels,
  enregistrerApportSels,
  enregistrerDistributionAlimentation,
  enregistrerMesureEau,
  enregistrerReglageDistributeur,
  listerTypesTaches,
  planifierTache,
  realiserTache,
  upsertCibleEau,
} from "@/modules/taches";
import { listerJournal } from "@/modules/tracabilite";

type TestDb = ReturnType<typeof createTestDb>;

describe("Intégration — maintenance aquaponique, tâches récurrentes et rappels", () => {
  let ctx: TestDb;

  beforeEach(() => {
    ctx = createTestDb();
    seedDatabase(ctx.db);
  });

  afterEach(() => {
    ctx.close();
  });

  it("gère les tâches récurrentes saisonnières (sels minéraux), génère la prochaine échéance et remonte les rappels en retard", () => {
    const { db } = ctx;
    const types = listerTypesTaches(db);
    const typeSels =
      types.find((t) => t.nom.toLowerCase().includes("sel")) ?? types[0]!;

    // Tâche récurrente saisonnière en haute saison (mai → +14 jours)
    const tache = planifierTache(db, {
      typeId: typeSels.id,
      cible: "système",
      datePrevue: "2026-05-01",
      recurrente: true,
      frequence: "saisonnière (sels)",
    });

    // Avant réalisation, vue rappels au 2026-05-05 → en retard
    const rappelsAvant = consulterRappels(db, "2026-05-05");
    const rappelTrouve = rappelsAvant.find((r) => r.tache.id === tache.id);
    expect(rappelTrouve).toBeDefined();
    expect(rappelTrouve!.enRetard).toBe(true);

    // Réalisation → journalise et crée automatiquement la prochaine occurrence (+14 j)
    const res = realiserTache(db, tache.id, {
      dateRealisation: "2026-05-05",
      observations: "Apport K/Mg/Fe effectué",
    });
    expect(res.tache.statut).toBe("faite");
    expect(res.prochaineOccurrence).not.toBeNull();
    expect(res.prochaineOccurrence!.datePrevue).toBe("2026-05-19");
    expect(res.prochaineOccurrence!.statut).toBe("à faire");

    // En basse saison (novembre → +28 jours)
    const tacheHiver = planifierTache(db, {
      typeId: typeSels.id,
      cible: "système",
      datePrevue: "2026-11-10",
      recurrente: true,
      frequence: "saisonnière",
    });
    const resHiver = realiserTache(db, tacheHiver.id, {
      dateRealisation: "2026-11-10",
    });
    expect(resHiver.prochaineOccurrence!.datePrevue).toBe("2026-12-08");

    const journal = listerJournal(db, { typeOperation: "maintenance" });
    expect(journal.total).toBeGreaterThanOrEqual(2);
  });

  it("enregistre mesures d'eau (conformes & hors cibles), sels K/Mg/Fe, réglage & distribution et consolide l'historique", () => {
    const { db } = ctx;

    // Mise à jour d'une cible d'eau (F-TA-10)
    upsertCibleEau(db, {
      parametre: "pH",
      valeurMin: 6.5,
      valeurMax: 7.0,
      unite: null,
    });

    // Mesures d'eau (F-TA-08) : pH conforme, NO2 hors cible haut, KH hors cible bas
    const mPh = enregistrerMesureEau(db, {
      date: "2026-06-01",
      parametre: "pH",
      valeur: 6.8,
      typeTest: "goutte",
    });
    expect(mPh.conformite).toBe("conforme");

    const mNo2 = enregistrerMesureEau(db, {
      date: "2026-06-01",
      parametre: "NO2",
      valeur: 0.5,
      typeTest: "bandelette",
    });
    expect(mNo2.conformite).toBe("hors_cible_haut");

    const mKh = enregistrerMesureEau(db, {
      date: "2026-06-01",
      parametre: "KH",
      valeur: 40,
      typeTest: "goutte",
    });
    expect(mKh.conformite).toBe("hors_cible_bas");

    // Apport sels minéraux (F-TA-07)
    enregistrerApportSels(db, {
      date: "2026-06-01",
      quantiteK: 50,
      quantiteMg: 50,
      quantiteFe: 2,
    });

    // Réglage + distribution alimentation (F-TA-06, F-TA-05)
    const reglage = enregistrerReglageDistributeur(db, {
      date: "2026-06-01",
      valeur: 15,
    });
    const dist = enregistrerDistributionAlimentation(db, {
      date: "2026-06-02",
      quantiteChargee: 400,
      quantiteDistribuee: 15,
    });
    expect(dist.reglageId).toBe(reglage.id);

    // Consultation consolidée (F-TA-09)
    const synthese = consulterMaintenance(db);
    expect(synthese.mesuresEau.length).toBe(3);
    expect(synthese.apportsSels.length).toBe(1);
    expect(synthese.reglages.length).toBe(1);
    expect(synthese.distributions.length).toBe(1);
    expect(synthese.reglageCourant?.id).toBe(reglage.id);

    // Journalisation automatique des opérations de maintenance
    const journal = listerJournal(db, { limit: 100 });
    const types = new Set(journal.items.map((j) => j.typeOperation));
    expect(types.has("mesure d'eau")).toBe(true);
    expect(types.has("apport de sels minéraux")).toBe(true);
    expect(types.has("distribution d'alimentation")).toBe(true);
    expect(types.has("maintenance")).toBe(true);
  });
});
