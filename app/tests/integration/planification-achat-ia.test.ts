import { and, asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/db";
import { emplacement, fournisseur, plateauSemis, tour } from "@/db/schema";
import { seedDatabase } from "@/db/seed";
import { creerAchatARealiser, enregistrerAchatRealise } from "@/modules/achat";
import {
  analyserFicheFournisseur,
  confirmerImportReference,
} from "@/modules/cultures-semences";
import {
  ajusterAffectationsPlan,
  consulterSuccessionCultures,
  creerPlanOccupation,
  creerPlanSemis,
  obtenirPlanOccupation,
  suivreEcartsPlanifieReel,
  validerOuRejeterPlanOccupation,
} from "@/modules/planification";
import { calculerPlanOccupationIA } from "@/modules/planification/ai-occupation";
import { enregistrerAchatPlants } from "@/modules/plants";
import { MockAIProvider } from "@/shared/ai";
import { ConflictError } from "@/shared/errors";

type TestDb = ReturnType<typeof createTestDb>;

describe("Intégration — import IA, planification, achats et plan d'occupation IA", () => {
  let ctx: TestDb;

  beforeEach(() => {
    ctx = createTestDb();
    seedDatabase(ctx.db);
  });

  afterEach(() => {
    ctx.close();
  });

  it("enchaîne F-CS-06 → F-PA-01 → F-AC-01/02 → F-PA-02/03/08/04 → F-PA-06 & F-PA-11", async () => {
    const { db } = ctx;
    const mockProvider = new MockAIProvider();

    // 1. F-CS-06 : Import IA d'une fiche fournisseur (brouillon puis validation humaine)
    const { brouillon } = await analyserFicheFournisseur(
      {
        texte:
          "Laitue Batavia Reine des Glaces. Semis de mars à août, récolte de mai à octobre. Germination 15-20°C en 6 à 10 jours. Lumière recommandée. Convient très bien en tour (godet) et bac. Bonne association avec Basilic.",
      },
      mockProvider,
    );
    const importe = confirmerImportReference(db, brouillon);
    expect(importe.variete.id).toBeGreaterThan(0);

    // 2. F-PA-01 : Planifier un semis en plateau
    const p1 = db
      .select()
      .from(plateauSemis)
      .where(eq(plateauSemis.numero, "P1"))
      .get()!;
    const planSemisCree = creerPlanSemis(db, {
      varieteId: importe.variete.id,
      datePrevue: "2026-03-10",
      mode: "plateau",
      plateauCibleId: p1.id,
      quantite: 6,
      dateCibleGermination: "2026-03-18",
      dateCibleRecolte: "2026-05-01",
    });

    // 3. F-AC-01 / F-AC-02 : Créer besoin d'achat lié au plan de semis puis acheter → lot créé
    const fourn = db
      .insert(fournisseur)
      .values({ nom: "Ferme de Sainte Marthe" })
      .returning()
      .get();
    const achat = creerAchatARealiser(db, {
      type: "graine",
      varieteId: importe.variete.id,
      quantite: 200,
      unite: "graines",
      dateCible: "2026-03-01",
      origine: "planification",
      planSemisId: planSemisCree.id,
    });
    const achatDone = enregistrerAchatRealise(db, achat.id, {
      fournisseurId: fourn.id,
      dateAchat: "2026-03-02",
    });
    expect(achatDone.lotCree).toBeDefined();

    // 4. F-PA-02 : Créer un plan d'occupation avec instructions structurées + texte libre
    const t1 = db.select().from(tour).where(eq(tour.numero, "T1")).get()!;
    const godetsT1 = db
      .select()
      .from(emplacement)
      .where(and(eq(emplacement.tourId, t1.id), eq(emplacement.type, "godet")))
      .orderBy(asc(emplacement.position))
      .all();

    const planOcc = creerPlanOccupation(db, {
      dateCreation: "2026-03-01",
      instructionsTexte: "Regrouper les laitues sur T1",
      instructions: [
        {
          varieteId: importe.variete.id,
          emplacementImposeId: godetsT1[0]!.id,
          quantiteCible: 2,
          dateDebut: "2026-04-01",
          dateFin: "2026-06-15",
        },
      ],
    });
    expect(planOcc.statutValidation).toBe("en attente");

    // 5. F-PA-03 : Calcul du plan d'occupation via IA mockée (reste en attente)
    const calculIA = await calculerPlanOccupationIA(
      db,
      planOcc.id,
      mockProvider,
    );
    expect(calculIA.affectations.length).toBeGreaterThanOrEqual(1);
    const detailAvantValidation = obtenirPlanOccupation(db, planOcc.id);
    expect(detailAvantValidation.statutValidation).toBe("en attente");

    // 6. F-PA-08 : Ajustement manuel autorisé avant validation
    const premiereAff = detailAvantValidation.affectations[0]!;
    ajusterAffectationsPlan(db, planOcc.id, {
      action: "modifier",
      affectationId: premiereAff.id,
      dateFin: "2026-06-30",
    });

    // 7. F-PA-04 : Validation du plan
    const valide = validerOuRejeterPlanOccupation(db, planOcc.id, {
      statutValidation: "validé",
      dateValidation: "2026-03-05",
    });
    expect(valide.statutValidation).toBe("validé");
    expect(valide.dateValidation).toBe("2026-03-05");

    // 8. F-PA-08 bloqué après validation
    expect(() =>
      ajusterAffectationsPlan(db, planOcc.id, {
        action: "supprimer",
        affectationId: premiereAff.id,
      }),
    ).toThrow(ConflictError);

    // 9. Occupation réelle + F-PA-06 (successions) + F-PA-11 (écarts planifié/réel)
    enregistrerAchatPlants(db, {
      varieteId: importe.variete.id,
      fournisseurId: fourn.id,
      dateAchat: "2026-04-02",
      emplacementIds: [premiereAff.emplacementId],
    });

    const successions = consulterSuccessionCultures(db, {
      inclureVides: false,
    });
    expect(
      successions.some((s) => s.emplacement.id === premiereAff.emplacementId),
    ).toBe(true);

    const ecarts = suivreEcartsPlanifieReel(db, { planOccupationId: planOcc.id });
    expect(ecarts.ecartsSemis.length).toBeGreaterThanOrEqual(1);
    expect(ecarts.ecartsOccupation.length).toBeGreaterThanOrEqual(1);
  });
});
