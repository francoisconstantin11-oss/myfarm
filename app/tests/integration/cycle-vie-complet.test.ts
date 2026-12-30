import { and, asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/db";
import {
  consommableSemis,
  culture,
  emplacement,
  fournisseur,
  plant,
  plateauSemis,
  tour,
  variete,
} from "@/db/schema";
import { seedDatabase } from "@/db/seed";
import { creerAchatARealiser, enregistrerAchatRealise } from "@/modules/achat";
import {
  consulterStocks,
  creerLotProductionInterne,
} from "@/modules/cultures-semences";
import {
  changerEtatPlant,
  enregistrerGerminationGroupe,
  enregistrerGerminationPlant,
  enregistrerRepiquage,
  enregistrerSemisDirect,
  enregistrerSemisPlateau,
  scinderPlant,
  selectionnerProductionGraines,
} from "@/modules/plants";
import { enregistrerRecolte } from "@/modules/recoltes";
import { creerCampagne, listerJournal } from "@/modules/tracabilite";
import { CapacityError } from "@/shared/errors";

type TestDb = ReturnType<typeof createTestDb>;

/**
 * Scénarios d'intégration transverses (plusieurs domaines dans une même base
 * SQLite :memory: seedée avec la topologie MyFarm Passion).
 */
describe("Intégration — cycle de vie complet d'un plant", () => {
  let ctx: TestDb;

  beforeEach(() => {
    ctx = createTestDb();
    seedDatabase(ctx.db);
  });

  afterEach(() => {
    ctx.close();
  });

  function alveolesDuPlateau(numero: string) {
    const p = ctx.db
      .select()
      .from(plateauSemis)
      .where(eq(plateauSemis.numero, numero))
      .get();
    if (!p) throw new Error(`Plateau ${numero} absent du seed`);
    return ctx.db
      .select()
      .from(emplacement)
      .where(
        and(eq(emplacement.plateauId, p.id), eq(emplacement.type, "alvéole")),
      )
      .orderBy(asc(emplacement.position))
      .all();
  }

  function godetsDeLaTour(numero: string) {
    const t = ctx.db.select().from(tour).where(eq(tour.numero, numero)).get();
    if (!t) throw new Error(`Tour ${numero} absente du seed`);
    return ctx.db
      .select()
      .from(emplacement)
      .where(and(eq(emplacement.tourId, t.id), eq(emplacement.type, "godet")))
      .orderBy(asc(emplacement.position))
      .all();
  }

  function contexteVariete() {
    const laitue = ctx.db
      .select()
      .from(culture)
      .all()
      .find((c) => c.nom.toLowerCase().startsWith("laitue"));
    if (!laitue) throw new Error("Culture laitue absente du seed");
    const varLaitue = ctx.db
      .insert(variete)
      .values({ nom: "Batavia blonde", cultureId: laitue.id })
      .returning()
      .get();
    const fourn = ctx.db
      .insert(fournisseur)
      .values({ nom: "Graines Bio" })
      .returning()
      .get();
    return { varLaitue, fourn };
  }

  it("achat graines → semis plateau → germination → scission → repiquage → récoltes → production de graines → lot interne → arrachage", () => {
    const { db } = ctx;
    const { varLaitue, fourn } = contexteVariete();
    creerCampagne(db, {
      nom: "Campagne 2026",
      dateDebut: "2026-01-01",
      dateFin: "2026-12-31",
    });

    // F-AC-01 / F-AC-02 : achat de graines → nouveau lot
    const achat = creerAchatARealiser(db, {
      type: "graine",
      varieteId: varLaitue.id,
      quantite: 100,
      unite: "graines",
      dateCible: "2026-02-15",
      origine: "manuel",
    });
    const achatRealise = enregistrerAchatRealise(db, achat.id, {
      fournisseurId: fourn.id,
      dateAchat: "2026-02-20",
    });
    const lot = achatRealise.lotCree;
    expect(lot).toBeDefined();
    expect(achatRealise.achat.statut).toBe("acheté");

    // F-PL-01 : semis en plateau sur 4 alvéoles de P1 (2 graines / plug)
    const alveoles = alveolesDuPlateau("P1");
    expect(alveoles).toHaveLength(24);
    const easyplugAvant = db
      .select()
      .from(consommableSemis)
      .where(eq(consommableSemis.type, "easyplug"))
      .get()!.stock;

    const semis = enregistrerSemisPlateau(db, {
      varieteId: varLaitue.id,
      lotGrainesId: lot!.id,
      alveoleIds: alveoles.slice(0, 4).map((a) => a.id),
      nombreGrainesParPlug: 2,
      dateSemis: "2026-03-01",
    });
    expect(semis.plants).toHaveLength(4);
    expect(semis.plants.every((p) => p.etat === "semé")).toBe(true);

    // F-CS-10 : stocks dérivés (8 graines consommées, 4 Easyplug)
    const stocksApresSemis = consulterStocks(db);
    const lotVue = stocksApresSemis.lotsGraines.find((l) => l.id === lot!.id)!;
    expect(lotVue.stockRestant).toBe(92);
    const easyplugApres = stocksApresSemis.consommables.find(
      (c) => c.type === "easyplug",
    )!;
    expect(easyplugApres.stock).toBe(easyplugAvant - 4);
    const plateauVue = stocksApresSemis.consommables.find(
      (c) => c.type === "plateau",
    )!;
    expect(plateauVue.stock).toBe(7);

    // F-PL-03 : germination du premier plant
    const plantPrincipal = semis.plants[0]!;
    enregistrerGerminationPlant(db, plantPrincipal.id, { date: "2026-03-08" });

    // F-PL-04 : scission (germination multiple) vers une alvéole libre
    const scission = scinderPlant(db, plantPrincipal.id, {
      alveoleDestinationIds: [alveoles[4]!.id],
      date: "2026-03-09",
    });
    expect(scission.plantsCrees).toHaveLength(1);
    expect(scission.plantsCrees[0]!.etat).toBe("germé");

    // Germination des autres plants semés
    for (const p of semis.plants.slice(1)) {
      enregistrerGerminationPlant(db, p.id, { date: "2026-03-08" });
    }

    // F-PL-05 : repiquage vers les godets de T1 + contrôle capacité godet = 1
    const godets = godetsDeLaTour("T1");
    expect(godets).toHaveLength(9);
    const repiquage = enregistrerRepiquage(db, plantPrincipal.id, {
      emplacementDestinationId: godets[8]!.id,
      date: "2026-03-25",
    });
    expect(repiquage.plant.etat).toBe("en croissance");
    expect(repiquage.plateauLibere).toBe(false);

    expect(() =>
      enregistrerRepiquage(db, semis.plants[1]!.id, {
        emplacementDestinationId: godets[8]!.id,
        date: "2026-03-25",
      }),
    ).toThrow(CapacityError);

    // Repiquage de tous les plants restants → libération automatique du plateau
    const restants = [...semis.plants.slice(1), ...scission.plantsCrees];
    let dernierRepiquage = repiquage;
    restants.forEach((p, index) => {
      dernierRepiquage = enregistrerRepiquage(db, p.id, {
        emplacementDestinationId: godets[index]!.id,
        date: "2026-03-25",
      });
    });
    expect(dernierRepiquage.plateauLibere).toBe(true);
    expect(dernierRepiquage.statutPlateauOrigine).toBe("disponible");

    // F-PL-06 : passage manuel récoltable
    changerEtatPlant(db, plantPrincipal.id, {
      nouvelEtat: "récoltable",
      date: "2026-04-20",
    });

    // F-RE-01 : récolte successive (le plant reste récoltable)
    const recolte1 = enregistrerRecolte(db, {
      plantId: plantPrincipal.id,
      quantite: 120,
      type: "successive",
      date: "2026-04-22",
    });
    expect(recolte1.uniteRecolte).toBeDefined();
    const apresRecolte = db
      .select()
      .from(plant)
      .where(eq(plant.id, plantPrincipal.id))
      .get()!;
    expect(apresRecolte.etat).toBe("récoltable");

    // F-PL-07 : sélection pour la production de graines
    const selection = selectionnerProductionGraines(db, plantPrincipal.id, {
      date: "2026-05-01",
    });
    expect(selection.plant.etat).toBe("en production de graines");
    expect(selection.plant.productionGraines).toBe(true);

    // F-CS-08 : création d'un lot de graines issu de la production interne
    const lotInterne = creerLotProductionInterne(db, {
      plantId: plantPrincipal.id,
      quantiteInitiale: 3,
      unite: "grammes",
      dateRecolteGraines: "2026-07-10",
    });
    expect(lotInterne.origine).toBe("production interne");
    expect(lotInterne.plantProductionId).toBe(plantPrincipal.id);

    // F-RE-01 + F-PL-08 : récolte finale avec arrachage dans la même transaction
    changerEtatPlant(db, semis.plants[1]!.id, {
      nouvelEtat: "récoltable",
      date: "2026-04-25",
    });
    enregistrerRecolte(db, {
      plantId: semis.plants[1]!.id,
      quantite: 250,
      type: "unique",
      date: "2026-04-28",
      arracherApres: true,
    });
    const arrache = db
      .select()
      .from(plant)
      .where(eq(plant.id, semis.plants[1]!.id))
      .get()!;
    expect(arrache.etat).toBe("arraché");
    expect(arrache.dateArrachage).toBe("2026-04-28");

    // Le godet libéré peut accueillir un nouveau plant (capacité respectée)
    const plantLibre = scission.plantsCrees[0]!;
    expect(() =>
      enregistrerRepiquage(db, plantLibre.id, {
        emplacementDestinationId: godets[0]!.id,
        date: "2026-04-29",
      }),
    ).not.toThrow();

    // F-TR-01 / F-TR-03 : journalisation automatique rattachée à la campagne
    const journal = listerJournal(db, { limit: 500 });
    const types = new Set(journal.items.map((i) => i.typeOperation));
    for (const attendu of [
      "achat",
      "semis",
      "germination",
      "repiquage",
      "récolte",
      "production de graines",
      "arrachage",
    ]) {
      expect(types.has(attendu as never)).toBe(true);
    }
  });

  it("semis direct en zone de bac → germination immédiate en croissance → récolte finale sur groupe", () => {
    const { db } = ctx;
    const { varLaitue, fourn } = contexteVariete();

    const achat = creerAchatARealiser(db, {
      type: "graine",
      varieteId: varLaitue.id,
      quantite: 5,
      unite: "grammes",
      dateCible: "2026-03-01",
      origine: "manuel",
    });
    const { lotCree } = enregistrerAchatRealise(db, achat.id, {
      fournisseurId: fourn.id,
      dateAchat: "2026-03-02",
    });

    const seau = db
      .select()
      .from(emplacement)
      .where(eq(emplacement.type, "seau"))
      .get()!;

    const { groupe } = enregistrerSemisDirect(db, {
      varieteId: varLaitue.id,
      lotGrainesId: lotCree!.id,
      emplacementId: seau.id,
      nombreGraines: 30,
      dateSemis: "2026-03-05",
    });
    expect(groupe.etat).toBe("semé");

    const germ = enregistrerGerminationGroupe(db, groupe.id, {
      date: "2026-03-12",
    });
    expect(germ.groupe.etat).toBe("en croissance");

    const recolte = enregistrerRecolte(db, {
      groupeId: groupe.id,
      quantite: 400,
      type: "unique",
      date: "2026-04-30",
      arracherApres: true,
    });
    expect(recolte.recolte.groupeId).toBe(groupe.id);
  });

  it("achat de plants → création directe en croissance sur des godets (F-AC-02 → F-PL-09)", () => {
    const { db } = ctx;
    const { varLaitue, fourn } = contexteVariete();
    const godets = godetsDeLaTour("T2");

    const achat = creerAchatARealiser(db, {
      type: "plant",
      varieteId: varLaitue.id,
      quantite: 3,
      unite: "plants",
      dateCible: "2026-04-01",
      origine: "manuel",
    });
    const resultat = enregistrerAchatRealise(db, achat.id, {
      fournisseurId: fourn.id,
      dateAchat: "2026-04-02",
      emplacementIds: godets.slice(0, 3).map((g) => g.id),
    });

    expect(resultat.plantsCrees).toHaveLength(3);
    expect(resultat.plantsCrees!.every((p) => p.etat === "en croissance")).toBe(
      true,
    );
    expect(resultat.plantsCrees!.every((p) => p.origine === "achat")).toBe(true);
  });
});
