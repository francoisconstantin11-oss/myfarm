import path from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq } from "drizzle-orm";
import { applyMigrations, getDb, getSqlite, type AppDatabase } from "./index";
import {
  agencementVisuel,
  bac,
  campagne,
  consommableSemis,
  culture,
  emplacement,
  emplacementAdapte,
  fournisseur,
  historiqueEtatPlant,
  journalOperations,
  lotGraines,
  mesureEau,
  motifGaspillage,
  placementPlateau,
  plant,
  plateauSemis,
  tour,
  typeTache,
  valeurCibleEau,
  variete,
} from "./schema";
import { CULTURES_EMPLACEMENTS_SEED } from "./seed-data/cultures-emplacements";
import {
  AGENCEMENT_VISUEL_DEFAUT,
  CONSOMMABLES_DEFAUT,
  MOTIFS_GASPILLAGE_DEFAUT,
  TYPES_TACHES_DEFAUT,
  VALEURS_CIBLES_EAU_DEFAUT,
} from "./seed-data/entretien-defaults";

export interface SeedOptions {
  demo?: boolean;
  /** Année civile de la campagne créée par défaut (défaut : année en cours). */
  anneeCampagne?: number;
}

export interface SeedSummary {
  bacs: number;
  tours: number;
  godets: number;
  seaux: number;
  plateaux: number;
  alveoles: number;
  cultures: number;
  emplacementsAdaptes: number;
  ciblesEau: number;
  consommables: number;
  typesTaches: number;
  motifsGaspillage: number;
  agencement: number;
  demoApplique: boolean;
}

export function seedDatabase(
  database: AppDatabase,
  options: SeedOptions = {},
): SeedSummary {
  const { demo = false, anneeCampagne = new Date().getFullYear() } = options;

  database.transaction((tx) => {
    // 1. Structure physique : 3 bacs (B1..B3)
    const bacIdsByNumero = new Map<string, number>();
    for (let i = 1; i <= 3; i++) {
      const numero = `B${i}`;
      tx.insert(bac).values({ numero }).onConflictDoNothing().run();
      const row = tx
        .select()
        .from(bac)
        .where(eq(bac.numero, numero))
        .get()!;
      bacIdsByNumero.set(numero, row.id);
    }

    // 2. Structure physique : 12 tours (T1..T12) × 9 godets (1..9) + 12 seaux (S1..S12)
    const tourIdsByNumero = new Map<string, number>();
    for (let i = 1; i <= 12; i++) {
      const numero = `T${i}`;
      tx.insert(tour).values({ numero }).onConflictDoNothing().run();
      const tourRow = tx
        .select()
        .from(tour)
        .where(eq(tour.numero, numero))
        .get()!;
      tourIdsByNumero.set(numero, tourRow.id);

      // 9 godets (position 1..9)
      for (let pos = 1; pos <= 9; pos++) {
        const existingGodet = tx
          .select({ id: emplacement.id })
          .from(emplacement)
          .where(
            and(
              eq(emplacement.type, "godet"),
              eq(emplacement.tourId, tourRow.id),
              eq(emplacement.position, pos),
            ),
          )
          .get();

        if (!existingGodet) {
          tx.insert(emplacement)
            .values({
              type: "godet",
              tourId: tourRow.id,
              position: pos,
            })
            .run();
        }
      }

      // 1 seau (S1..S12)
      const existingSeau = tx
        .select({ id: emplacement.id })
        .from(emplacement)
        .where(
          and(
            eq(emplacement.type, "seau"),
            eq(emplacement.tourId, tourRow.id),
          ),
        )
        .get();

      if (!existingSeau) {
        tx.insert(emplacement)
          .values({
            type: "seau",
            tourId: tourRow.id,
            nom: `S${i}`,
          })
          .run();
      }
    }

    // 3. Structure physique : 8 plateaux (P1..P8) × 24 alvéoles (1..24)
    for (let i = 1; i <= 8; i++) {
      const numero = `P${i}`;
      tx.insert(plateauSemis).values({ numero }).onConflictDoNothing().run();
      const plateauRow = tx
        .select()
        .from(plateauSemis)
        .where(eq(plateauSemis.numero, numero))
        .get()!;

      for (let pos = 1; pos <= 24; pos++) {
        const existingAlveole = tx
          .select({ id: emplacement.id })
          .from(emplacement)
          .where(
            and(
              eq(emplacement.type, "alvéole"),
              eq(emplacement.plateauId, plateauRow.id),
              eq(emplacement.position, pos),
            ),
          )
          .get();

        if (!existingAlveole) {
          tx.insert(emplacement)
            .values({
              type: "alvéole",
              plateauId: plateauRow.id,
              position: pos,
            })
            .run();
        }
      }
    }

    // 4. Agencement visuel par défaut
    for (const item of AGENCEMENT_VISUEL_DEFAUT) {
      tx.insert(agencementVisuel)
        .values({
          typeElement: item.typeElement,
          codeElement: item.codeElement,
          tourId:
            item.typeElement === "tour"
              ? (tourIdsByNumero.get(item.codeElement) ?? null)
              : null,
          bacId:
            item.typeElement === "bac"
              ? (bacIdsByNumero.get(item.codeElement) ?? null)
              : null,
          x: item.x,
          y: item.y,
          largeur: item.largeur,
          hauteur: item.hauteur,
          orientation: item.orientation,
          label: item.label,
        })
        .onConflictDoNothing()
        .run();
    }

    // 5. Consommables de semis (Easyplug, Plateau)
    for (const conso of CONSOMMABLES_DEFAUT) {
      tx.insert(consommableSemis)
        .values({
          type: conso.type,
          stock: conso.stock,
          seuilAlerte: conso.seuilAlerte,
        })
        .onConflictDoNothing()
        .run();
    }

    // 6. Valeurs cibles d'eau (5 paramètres)
    for (const cible of VALEURS_CIBLES_EAU_DEFAUT) {
      tx.insert(valeurCibleEau)
        .values({
          parametre: cible.parametre,
          valeurMin: cible.valeurMin,
          valeurMax: cible.valeurMax,
          unite: cible.unite,
        })
        .onConflictDoNothing()
        .run();
    }

    // 7. 55 cultures + Emplacement adapté ordonnés
    for (const cultDef of CULTURES_EMPLACEMENTS_SEED) {
      tx.insert(culture)
        .values({
          nom: cultDef.nom,
          uniteRecolte: cultDef.uniteRecolte,
        })
        .onConflictDoNothing()
        .run();

      const cultRow = tx
        .select()
        .from(culture)
        .where(eq(culture.nom, cultDef.nom))
        .get()!;

      cultDef.supports.forEach((support, index) => {
        tx.insert(emplacementAdapte)
          .values({
            cultureId: cultRow.id,
            typeEmplacement: support,
            preference: index + 1,
          })
          .onConflictDoNothing()
          .run();
      });
    }

    // 8. Types de tâches par défaut
    for (const nom of TYPES_TACHES_DEFAUT) {
      tx.insert(typeTache).values({ nom }).onConflictDoNothing().run();
    }

    // 9. Motifs de gaspillage par défaut
    for (const nom of MOTIFS_GASPILLAGE_DEFAUT) {
      tx.insert(motifGaspillage).values({ nom }).onConflictDoNothing().run();
    }

    // 10. Campagne de l'année civile en cours
    const nomCampagne = String(anneeCampagne);
    tx.insert(campagne)
      .values({
        nom: nomCampagne,
        dateDebut: `${anneeCampagne}-01-01`,
        dateFin: `${anneeCampagne}-12-31`,
      })
      .onConflictDoNothing()
      .run();

    // 11. Mode --demo optionnel (idempotent)
    if (demo) {
      seedDemoData(tx, anneeCampagne);
    }
  });

  // Comptages de vérification
  const allEmplacements = database.select().from(emplacement).all();
  return {
    bacs: database.select().from(bac).all().length,
    tours: database.select().from(tour).all().length,
    godets: allEmplacements.filter((e) => e.type === "godet").length,
    seaux: allEmplacements.filter((e) => e.type === "seau").length,
    plateaux: database.select().from(plateauSemis).all().length,
    alveoles: allEmplacements.filter((e) => e.type === "alvéole").length,
    cultures: database.select().from(culture).all().length,
    emplacementsAdaptes: database.select().from(emplacementAdapte).all().length,
    ciblesEau: database.select().from(valeurCibleEau).all().length,
    consommables: database.select().from(consommableSemis).all().length,
    typesTaches: database.select().from(typeTache).all().length,
    motifsGaspillage: database.select().from(motifGaspillage).all().length,
    agencement: database.select().from(agencementVisuel).all().length,
    demoApplique: demo,
  };
}

type TxType = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

function seedDemoData(tx: TxType, annee: number): void {
  const dateRef = `${annee}-04-10`;
  const nowIso = `${annee}-04-10T09:00:00.000Z`;

  // Fournisseurs démo
  const fournisseursDemo = [
    "La Ferme de Sainte Marthe",
    "Association Kokopelli",
  ];
  const fournisseurIds = new Map<string, number>();
  for (const nom of fournisseursDemo) {
    tx.insert(fournisseur).values({ nom }).onConflictDoNothing().run();
    const row = tx
      .select()
      .from(fournisseur)
      .where(eq(fournisseur.nom, nom))
      .get()!;
    fournisseurIds.set(nom, row.id);
  }

  // Variétés démo rattachées aux cultures de référence
  const varietesDemo = [
    {
      cultureNom:
        "Laitues (batavia, feuille de chêne, iceberg, lollo, romaine, sucrine…)",
      nom: "Laitue Batavia",
      periodeSemis: [{ debut_mois: 2, fin_mois: 9 }],
      periodeRecolte: [{ debut_mois: 4, fin_mois: 11 }],
      temperatureGerminationMin: 12,
      temperatureGerminationMax: 20,
      eclairageGermination: true,
      dureeGerminationMin: 5,
      dureeGerminationMax: 10,
    },
    {
      cultureNom: "Basilic",
      nom: "Basilic Grand Vert",
      periodeSemis: [{ debut_mois: 3, fin_mois: 7 }],
      periodeRecolte: [{ debut_mois: 5, fin_mois: 10 }],
      temperatureGerminationMin: 18,
      temperatureGerminationMax: 25,
      eclairageGermination: true,
      dureeGerminationMin: 7,
      dureeGerminationMax: 14,
    },
    {
      cultureNom: "Tomate cerise",
      nom: "Tomate Cerise Sweet 100",
      periodeSemis: [{ debut_mois: 2, fin_mois: 4 }],
      periodeRecolte: [{ debut_mois: 6, fin_mois: 10 }],
      temperatureGerminationMin: 20,
      temperatureGerminationMax: 26,
      eclairageGermination: false,
      dureeGerminationMin: 6,
      dureeGerminationMax: 12,
    },
    {
      cultureNom: "Roquette",
      nom: "Roquette 18 jours",
      periodeSemis: [{ debut_mois: 3, fin_mois: 10 }],
      periodeRecolte: [{ debut_mois: 4, fin_mois: 11 }],
      temperatureGerminationMin: 12,
      temperatureGerminationMax: 22,
      eclairageGermination: true,
      dureeGerminationMin: 4,
      dureeGerminationMax: 8,
    },
    {
      cultureNom: "Fraise",
      nom: "Fraisier Charlotte",
      periodeSemis: [{ debut_mois: 2, fin_mois: 5 }],
      periodeRecolte: [{ debut_mois: 5, fin_mois: 10 }],
      temperatureGerminationMin: 16,
      temperatureGerminationMax: 22,
      eclairageGermination: true,
      dureeGerminationMin: 14,
      dureeGerminationMax: 28,
    },
  ];

  const varieteIds = new Map<string, number>();
  for (const v of varietesDemo) {
    const cultRow = tx
      .select()
      .from(culture)
      .where(eq(culture.nom, v.cultureNom))
      .get();
    if (!cultRow) continue;

    tx.insert(variete)
      .values({
        nom: v.nom,
        cultureId: cultRow.id,
        periodeSemis: v.periodeSemis,
        periodeRecolte: v.periodeRecolte,
        temperatureGerminationMin: v.temperatureGerminationMin,
        temperatureGerminationMax: v.temperatureGerminationMax,
        eclairageGermination: v.eclairageGermination,
        dureeGerminationMin: v.dureeGerminationMin,
        dureeGerminationMax: v.dureeGerminationMax,
      })
      .onConflictDoNothing()
      .run();

    const vRow = tx
      .select()
      .from(variete)
      .where(and(eq(variete.cultureId, cultRow.id), eq(variete.nom, v.nom)))
      .get()!;
    varieteIds.set(v.nom, vRow.id);
  }

  // Lots de graines démo (idempotent sur reference_fournisseur)
  const smId = fournisseurIds.get("La Ferme de Sainte Marthe")!;
  const kokoId = fournisseurIds.get("Association Kokopelli")!;

  const ensureLot = (
    varieteNom: string,
    ref: string,
    fId: number,
    quantite: number,
    typeSemence: "fertile" | "hybride F1" = "fertile",
  ): number | null => {
    const vId = varieteIds.get(varieteNom);
    if (!vId) return null;
    const existing = tx
      .select()
      .from(lotGraines)
      .where(
        and(
          eq(lotGraines.varieteId, vId),
          eq(lotGraines.referenceFournisseur, ref),
        ),
      )
      .get();
    if (existing) return existing.id;

    const inserted = tx
      .insert(lotGraines)
      .values({
        varieteId: vId,
        typeSemence,
        origine: "achat",
        fournisseurId: fId,
        referenceFournisseur: ref,
        dateAchat: `${annee}-02-15`,
        quantiteInitiale: quantite,
        unite: "graines",
      })
      .returning({ id: lotGraines.id })
      .get();
    return inserted.id;
  };

  const lotBataviaId = ensureLot("Laitue Batavia", "DEMO-BAT-01", smId, 200);
  const lotBasilicId = ensureLot("Basilic Grand Vert", "DEMO-BAS-01", kokoId, 300);
  const lotTomateId = ensureLot(
    "Tomate Cerise Sweet 100",
    "DEMO-TOM-01",
    smId,
    50,
    "hybride F1",
  );

  // Zones par défaut sur Bac B1 en mode démo
  const b1 = tx.select().from(bac).where(eq(bac.numero, "B1")).get();
  if (b1) {
    const existingZones = tx
      .select()
      .from(emplacement)
      .where(and(eq(emplacement.type, "zone de bac"), eq(emplacement.bacId, b1.id)))
      .all();
    if (existingZones.length === 0) {
      tx.insert(emplacement)
        .values([
          { type: "zone de bac", bacId: b1.id, nom: "Zone Ouest", ordre: 1 },
          { type: "zone de bac", bacId: b1.id, nom: "Zone Est", ordre: 2 },
        ])
        .run();
    }
  }

  // Quelques plants démo si aucun plant n'existe encore
  const existingPlants = tx.select({ id: plant.id }).from(plant).all();
  if (existingPlants.length === 0 && lotBataviaId && lotBasilicId && lotTomateId) {
    const t1 = tx.select().from(tour).where(eq(tour.numero, "T1")).get()!;
    const t1G1 = tx
      .select()
      .from(emplacement)
      .where(
        and(
          eq(emplacement.type, "godet"),
          eq(emplacement.tourId, t1.id),
          eq(emplacement.position, 1),
        ),
      )
      .get()!;
    const t1G2 = tx
      .select()
      .from(emplacement)
      .where(
        and(
          eq(emplacement.type, "godet"),
          eq(emplacement.tourId, t1.id),
          eq(emplacement.position, 2),
        ),
      )
      .get()!;
    const t1Seau = tx
      .select()
      .from(emplacement)
      .where(and(eq(emplacement.type, "seau"), eq(emplacement.tourId, t1.id)))
      .get()!;

    const p1 = tx.select().from(plateauSemis).where(eq(plateauSemis.numero, "P1")).get()!;
    const p1A1 = tx
      .select()
      .from(emplacement)
      .where(
        and(
          eq(emplacement.type, "alvéole"),
          eq(emplacement.plateauId, p1.id),
          eq(emplacement.position, 1),
        ),
      )
      .get()!;

    const plantBatavia = tx
      .insert(plant)
      .values({
        varieteId: varieteIds.get("Laitue Batavia")!,
        origine: "semis",
        lotGrainesId: lotBataviaId,
        dateSemis: `${annee}-03-01`,
        nombreGraines: 2,
        emplacementId: t1G1.id,
        etat: "récoltable",
        productionGraines: false,
        dateCibleRecolte: `${annee}-04-15`,
      })
      .returning({ id: plant.id })
      .get();

    tx.insert(historiqueEtatPlant)
      .values([
        { plantId: plantBatavia.id, etat: "semé", date: `${annee}-03-01`, ordre: 1 },
        { plantId: plantBatavia.id, etat: "germé", date: `${annee}-03-07`, ordre: 2 },
        { plantId: plantBatavia.id, etat: "en croissance", date: `${annee}-03-20`, ordre: 3 },
        { plantId: plantBatavia.id, etat: "récoltable", date: `${annee}-04-08`, ordre: 4 },
      ])
      .run();

    const plantBasilic = tx
      .insert(plant)
      .values({
        varieteId: varieteIds.get("Basilic Grand Vert")!,
        origine: "semis",
        lotGrainesId: lotBasilicId,
        dateSemis: `${annee}-03-15`,
        nombreGraines: 3,
        emplacementId: t1G2.id,
        etat: "en croissance",
        productionGraines: false,
      })
      .returning({ id: plant.id })
      .get();

    tx.insert(historiqueEtatPlant)
      .values([
        { plantId: plantBasilic.id, etat: "semé", date: `${annee}-03-15`, ordre: 1 },
        { plantId: plantBasilic.id, etat: "germé", date: `${annee}-03-24`, ordre: 2 },
        { plantId: plantBasilic.id, etat: "en croissance", date: `${annee}-04-05`, ordre: 3 },
      ])
      .run();

    const plantTomate = tx
      .insert(plant)
      .values({
        varieteId: varieteIds.get("Tomate Cerise Sweet 100")!,
        origine: "semis",
        lotGrainesId: lotTomateId,
        dateSemis: `${annee}-03-05`,
        nombreGraines: 1,
        emplacementId: t1Seau.id,
        etat: "en croissance",
        productionGraines: false,
      })
      .returning({ id: plant.id })
      .get();

    tx.insert(historiqueEtatPlant)
      .values([
        { plantId: plantTomate.id, etat: "semé", date: `${annee}-03-05`, ordre: 1 },
        { plantId: plantTomate.id, etat: "germé", date: `${annee}-03-12`, ordre: 2 },
        { plantId: plantTomate.id, etat: "en croissance", date: `${annee}-04-02`, ordre: 3 },
      ])
      .run();

    const plantSemis = tx
      .insert(plant)
      .values({
        varieteId: varieteIds.get("Basilic Grand Vert")!,
        origine: "semis",
        lotGrainesId: lotBasilicId,
        dateSemis: dateRef,
        nombreGraines: 2,
        emplacementId: p1A1.id,
        etat: "semé",
        productionGraines: false,
        dateCibleGermination: `${annee}-04-18`,
      })
      .returning({ id: plant.id })
      .get();

    tx.insert(historiqueEtatPlant)
      .values([
        { plantId: plantSemis.id, etat: "semé", date: dateRef, ordre: 1 },
      ])
      .run();

    tx.insert(placementPlateau)
      .values({
        plateauId: p1.id,
        date: dateRef,
        lieu: "maison",
        exposition: "lumière",
        statut: "suggéré",
        createdAt: nowIso,
      })
      .run();
  }

  // Mesures d'eau démo (1 relevé par paramètre si vide)
  const existingMesures = tx.select({ id: mesureEau.id }).from(mesureEau).all();
  if (existingMesures.length === 0) {
    tx.insert(mesureEau)
      .values([
        { date: dateRef, parametre: "pH", valeur: 6.8, typeTest: "numérique" },
        { date: dateRef, parametre: "NO3", valeur: 50, typeTest: "bandelette" },
        { date: dateRef, parametre: "température", valeur: 21.5, typeTest: "numérique" },
        { date: dateRef, parametre: "KH", valeur: 80, typeTest: "goutte" },
        { date: dateRef, parametre: "NO2", valeur: 0, typeTest: "bandelette" },
      ])
      .run();
  }

  // Note libre démo dans le journal des opérations
  const existingNote = tx
    .select({ id: journalOperations.id })
    .from(journalOperations)
    .where(eq(journalOperations.typeOperation, "note libre"))
    .get();
  if (!existingNote) {
    tx.insert(journalOperations)
      .values({
        date: dateRef,
        typeOperation: "note libre",
        details:
          "Mise en route de printemps de la serre MyFarm Passion : eau claire, poissons actifs, premiers semis lancés sur P1.",
        resultat: "Système nominal",
        operationSource: null,
        createdAt: nowIso,
      })
      .run();
  }
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return (
    path.resolve(fileURLToPath(import.meta.url)).toLowerCase() ===
    path.resolve(entry).toLowerCase()
  );
}

if (isDirectRun()) {
  const demo = process.argv.includes("--demo");
  const sqlite = getSqlite();
  applyMigrations(sqlite);
  const database = getDb();
  const summary = seedDatabase(database, { demo });
  console.log("Seed MyFarm Passion terminé :", JSON.stringify(summary, null, 2));
  sqlite.close();
}
