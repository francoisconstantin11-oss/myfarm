import { and, asc, desc, eq, ne } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  affectationOccupation,
  agencementVisuel,
  apportSelsMineraux,
  bac,
  culture,
  distributionAlimentation,
  emplacement,
  groupePlants,
  mesureEau,
  placementPlateau,
  planOccupation,
  plant,
  plateauSemis,
  reglageDistributeur,
  tour,
  valeurCibleEau,
  variete,
} from "@/db/schema";
import {
  PARAMETRES_EAU,
  type EtatPlant,
  type Exposition,
  type Lieu,
  type OriginePlant,
  type ParametreEau,
  type StatutPlacement,
  type StatutPlateau,
  type TypeElementAgencement,
  type TypeEmplacement,
  type TypeTestEau,
  type UniteRecolte,
} from "@/db/schema/00-enums";
import { NotFoundError } from "@/shared/errors";
import {
  filtrerEmplacementsSchema,
  type FiltrerEmplacementsInput,
} from "./schemas";

export type AppTransaction = Parameters<
  Parameters<AppDatabase["transaction"]>[0]
>[0];
export type DbOrTx = AppDatabase | AppTransaction;

export const MOIS_SAISON_FROIDE_DEFAUT: readonly number[] = [11, 12, 1, 2];
export const SEUIL_TEMPERATURE_MAISON_DEFAUT = 18;

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function compareNumeroNaturel(a: string, b: string): number {
  return a.localeCompare(b, "fr", { numeric: true, sensitivity: "base" });
}

// ============================================================================
// Statut dérivé du plateau
// ============================================================================

export function deriverStatutPlateau(nbPlantsActifs: number): StatutPlateau {
  return nbPlantsActifs > 0 ? "occupé" : "disponible";
}

export function calculerStatutPlateau(
  dbOrTx: DbOrTx,
  plateauId: number,
): StatutPlateau {
  const existingPlateau = dbOrTx
    .select({ id: plateauSemis.id })
    .from(plateauSemis)
    .where(eq(plateauSemis.id, plateauId))
    .get();

  if (!existingPlateau) {
    throw new NotFoundError(`Plateau de semis #${plateauId} introuvable.`);
  }

  const activePlants = dbOrTx
    .select({ id: plant.id })
    .from(plant)
    .innerJoin(emplacement, eq(plant.emplacementId, emplacement.id))
    .where(
      and(
        eq(emplacement.plateauId, plateauId),
        eq(emplacement.type, "alvéole"),
        ne(plant.etat, "arraché"),
      ),
    )
    .all();

  return deriverStatutPlateau(activePlants.length);
}

// ============================================================================
// F-EM-03 — Moteur de suggestion de placement de plateau (pur + DB)
// ============================================================================

export interface SuggestionPlacementPlantInput {
  etat: EtatPlant;
  varieteNom?: string;
  eclairageGermination: boolean | null;
  temperatureGerminationMin: number | null;
}

export interface SuggestionPlacementOptions {
  /** Date ISO AAAA-MM-JJ utilisée pour détecter la saison froide (défaut : aujourd'hui). */
  dateReference?: string;
  /** Seuil de température de germination min (°C) au-delà duquel "maison" est suggéré (défaut : 18). */
  seuilTemperatureMaison?: number;
  /** Mois (1..12) considérés comme saison froide en serre non chauffée (défaut : [11, 12, 1, 2]). */
  moisSaisonFroide?: readonly number[];
  /** Override explicite du statut saison froide. */
  saisonFroide?: boolean;
}

export interface SuggestionPlacementResult {
  lieu: Lieu;
  exposition: Exposition;
  motif: string;
  nbPlantsActifs: number;
  nbPlantsGermes: number;
  eclairageRequis: boolean;
  temperatureMinMax: number | null;
  saisonFroide: boolean;
}

export function calculerSuggestionPlacementPlateau(
  plantsDuPlateau: readonly SuggestionPlacementPlantInput[],
  options: SuggestionPlacementOptions = {},
): SuggestionPlacementResult {
  const seuilTemp =
    options.seuilTemperatureMaison ?? SEUIL_TEMPERATURE_MAISON_DEFAUT;
  const moisFroids = options.moisSaisonFroide ?? MOIS_SAISON_FROIDE_DEFAUT;
  const dateRef = options.dateReference ?? todayIso();
  const moisCourant = Number(dateRef.slice(5, 7));
  const isSaisonFroide =
    options.saisonFroide !== undefined
      ? options.saisonFroide
      : moisFroids.includes(moisCourant);

  const actifs = plantsDuPlateau.filter((p) => p.etat !== "arraché");
  const nbPlantsGermes = actifs.filter((p) => p.etat !== "semé").length;
  const eclairageRequis = actifs.some((p) => p.eclairageGermination === true);

  let temperatureMinMax: number | null = null;
  for (const p of actifs) {
    if (p.temperatureGerminationMin !== null) {
      if (
        temperatureMinMax === null ||
        p.temperatureGerminationMin > temperatureMinMax
      ) {
        temperatureMinMax = p.temperatureGerminationMin;
      }
    }
  }

  let exposition: Exposition;
  let motifExposition: string;
  if (nbPlantsGermes > 0) {
    exposition = "lumière";
    motifExposition =
      "Au moins un plant est germé : exposition à la lumière requise pour les premières feuilles.";
  } else if (eclairageRequis) {
    exposition = "lumière";
    motifExposition =
      "Au moins une variété semée demande de la lumière pour germer.";
  } else if (actifs.length === 0) {
    exposition = "noir";
    motifExposition = "Plateau vide : exposition au noir par défaut.";
  } else {
    exposition = "noir";
    motifExposition =
      "Plants au stade semé sans besoin d'éclairage de germination : exposition au noir.";
  }

  let lieu: Lieu;
  let motifLieu: string;
  if (temperatureMinMax !== null && temperatureMinMax > seuilTemp) {
    lieu = "maison";
    motifLieu = `Température minimale de germination (${temperatureMinMax} °C) > ${seuilTemp} °C : placement en maison conseillé.`;
  } else if (isSaisonFroide) {
    lieu = "maison";
    motifLieu =
      "Saison froide en serre non chauffée : placement en maison conseillé.";
  } else {
    lieu = "serre";
    motifLieu = "Température et saison compatibles avec la serre.";
  }

  return {
    lieu,
    exposition,
    motif: `${motifExposition} ${motifLieu}`,
    nbPlantsActifs: actifs.length,
    nbPlantsGermes,
    eclairageRequis,
    temperatureMinMax,
    saisonFroide: isSaisonFroide,
  };
}

export function suggererPlacementPlateau(
  dbOrTx: DbOrTx,
  plateauId: number,
  options: SuggestionPlacementOptions = {},
): SuggestionPlacementResult {
  const existingPlateau = dbOrTx
    .select({ id: plateauSemis.id })
    .from(plateauSemis)
    .where(eq(plateauSemis.id, plateauId))
    .get();

  if (!existingPlateau) {
    throw new NotFoundError(`Plateau de semis #${plateauId} introuvable.`);
  }

  const rows = dbOrTx
    .select({
      etat: plant.etat,
      varieteNom: variete.nom,
      eclairageGermination: variete.eclairageGermination,
      temperatureGerminationMin: variete.temperatureGerminationMin,
    })
    .from(plant)
    .innerJoin(emplacement, eq(plant.emplacementId, emplacement.id))
    .innerJoin(variete, eq(plant.varieteId, variete.id))
    .where(
      and(
        eq(emplacement.plateauId, plateauId),
        eq(emplacement.type, "alvéole"),
        ne(plant.etat, "arraché"),
      ),
    )
    .all();

  return calculerSuggestionPlacementPlateau(rows, options);
}

// ============================================================================
// F-EM-01 / F-EM-02 — Consultations Structure, Emplacements, Plateaux
// ============================================================================

export interface StructureSummary {
  bacs: Array<{
    id: number;
    numero: string;
    nbZones: number;
  }>;
  tours: Array<{
    id: number;
    numero: string;
    nbGodets: number;
    hasSeau: boolean;
  }>;
  plateaux: Array<{
    id: number;
    numero: string;
    statut: StatutPlateau;
    nbAlveoles: number;
    nbAlveolesOccupees: number;
  }>;
}

export function listerStructure(dbOrTx: DbOrTx): StructureSummary {
  const bacsRows = dbOrTx
    .select()
    .from(bac)
    .all()
    .sort((a, b) => compareNumeroNaturel(a.numero, b.numero));

  const toursRows = dbOrTx
    .select()
    .from(tour)
    .all()
    .sort((a, b) => compareNumeroNaturel(a.numero, b.numero));

  const plateauxRows = dbOrTx
    .select()
    .from(plateauSemis)
    .all()
    .sort((a, b) => compareNumeroNaturel(a.numero, b.numero));

  const emplacementsRows = dbOrTx.select().from(emplacement).all();
  const activePlants = dbOrTx
    .select({ emplacementId: plant.emplacementId })
    .from(plant)
    .where(ne(plant.etat, "arraché"))
    .all();

  const activeCountByEmp = new Map<number, number>();
  for (const p of activePlants) {
    activeCountByEmp.set(
      p.emplacementId,
      (activeCountByEmp.get(p.emplacementId) ?? 0) + 1,
    );
  }

  return {
    bacs: bacsRows.map((b) => ({
      id: b.id,
      numero: b.numero,
      nbZones: emplacementsRows.filter(
        (e) => e.type === "zone de bac" && e.bacId === b.id,
      ).length,
    })),
    tours: toursRows.map((t) => ({
      id: t.id,
      numero: t.numero,
      nbGodets: emplacementsRows.filter(
        (e) => e.type === "godet" && e.tourId === t.id,
      ).length,
      hasSeau: emplacementsRows.some(
        (e) => e.type === "seau" && e.tourId === t.id,
      ),
    })),
    plateaux: plateauxRows.map((p) => {
      const alveoles = emplacementsRows.filter(
        (e) => e.type === "alvéole" && e.plateauId === p.id,
      );
      let nbPlantsActifsPlateau = 0;
      let nbAlveolesOccupees = 0;
      for (const a of alveoles) {
        const count = activeCountByEmp.get(a.id) ?? 0;
        if (count > 0) {
          nbAlveolesOccupees += 1;
          nbPlantsActifsPlateau += count;
        }
      }
      return {
        id: p.id,
        numero: p.numero,
        statut: deriverStatutPlateau(nbPlantsActifsPlateau),
        nbAlveoles: alveoles.length,
        nbAlveolesOccupees,
      };
    }),
  };
}

export interface EmplacementListeItem {
  id: number;
  type: TypeEmplacement;
  tourId: number | null;
  tourNumero: string | null;
  bacId: number | null;
  bacNumero: string | null;
  plateauId: number | null;
  plateauNumero: string | null;
  position: number | null;
  nom: string | null;
  ordre: number | null;
  nbPlantsActifs: number;
  nbGroupesActifs: number;
}

export function listerEmplacements(
  dbOrTx: DbOrTx,
  filtresInput?: FiltrerEmplacementsInput,
): EmplacementListeItem[] {
  const filtres = filtresInput
    ? filtrerEmplacementsSchema.parse(filtresInput)
    : {};

  const conditions = [];
  if (filtres.type) conditions.push(eq(emplacement.type, filtres.type));
  if (filtres.tourId) conditions.push(eq(emplacement.tourId, filtres.tourId));
  if (filtres.bacId) conditions.push(eq(emplacement.bacId, filtres.bacId));
  if (filtres.plateauId) {
    conditions.push(eq(emplacement.plateauId, filtres.plateauId));
  }

  const rows =
    conditions.length > 0
      ? dbOrTx
          .select()
          .from(emplacement)
          .where(and(...conditions))
          .orderBy(
            asc(emplacement.type),
            asc(emplacement.ordre),
            asc(emplacement.position),
            asc(emplacement.id),
          )
          .all()
      : dbOrTx
          .select()
          .from(emplacement)
          .orderBy(
            asc(emplacement.type),
            asc(emplacement.ordre),
            asc(emplacement.position),
            asc(emplacement.id),
          )
          .all();

  const toursMap = new Map(
    dbOrTx
      .select()
      .from(tour)
      .all()
      .map((t) => [t.id, t.numero]),
  );
  const bacsMap = new Map(
    dbOrTx
      .select()
      .from(bac)
      .all()
      .map((b) => [b.id, b.numero]),
  );
  const plateauxMap = new Map(
    dbOrTx
      .select()
      .from(plateauSemis)
      .all()
      .map((p) => [p.id, p.numero]),
  );

  const plantsActifs = dbOrTx
    .select({ emplacementId: plant.emplacementId })
    .from(plant)
    .where(ne(plant.etat, "arraché"))
    .all();
  const groupesActifs = dbOrTx
    .select({ emplacementId: groupePlants.emplacementId })
    .from(groupePlants)
    .where(ne(groupePlants.etat, "arraché"))
    .all();

  const plantCountByEmp = new Map<number, number>();
  for (const p of plantsActifs) {
    plantCountByEmp.set(
      p.emplacementId,
      (plantCountByEmp.get(p.emplacementId) ?? 0) + 1,
    );
  }
  const groupeCountByEmp = new Map<number, number>();
  for (const g of groupesActifs) {
    groupeCountByEmp.set(
      g.emplacementId,
      (groupeCountByEmp.get(g.emplacementId) ?? 0) + 1,
    );
  }

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    tourId: row.tourId,
    tourNumero: row.tourId ? (toursMap.get(row.tourId) ?? null) : null,
    bacId: row.bacId,
    bacNumero: row.bacId ? (bacsMap.get(row.bacId) ?? null) : null,
    plateauId: row.plateauId,
    plateauNumero: row.plateauId
      ? (plateauxMap.get(row.plateauId) ?? null)
      : null,
    position: row.position,
    nom: row.nom,
    ordre: row.ordre,
    nbPlantsActifs: plantCountByEmp.get(row.id) ?? 0,
    nbGroupesActifs: groupeCountByEmp.get(row.id) ?? 0,
  }));
}

// ============================================================================
// F-EM-03 / F-EM-04 — Types enrichis pour l'occupation consolidée
// ============================================================================

export interface PlantActifVue {
  id: number;
  emplacementId: number;
  etat: EtatPlant;
  origine: OriginePlant;
  dateSemis: string | null;
  dateAchat: string | null;
  nombreGraines: number | null;
  productionGraines: boolean;
  dateCibleGermination: string | null;
  dateCibleRecolte: string | null;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
  eclairageGermination: boolean | null;
  temperatureGerminationMin: number | null;
}

export interface GroupeActifVue {
  id: number;
  emplacementId: number;
  etat: EtatPlant;
  dateSemis: string;
  nombreGraines: number;
  dateCibleGermination: string | null;
  dateCibleRecolte: string | null;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
}

export interface AffectationPlanValideVue {
  id: number;
  planOccupationId: number;
  emplacementId: number;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  dateDebut: string;
  dateFin: string;
  justification: string | null;
}

export interface PlacementPlateauVue {
  id: number;
  plateauId: number;
  date: string;
  lieu: Lieu;
  exposition: Exposition;
  statut: StatutPlacement;
  createdAt: string;
}

export interface GodetOccupationVue {
  id: number;
  type: "godet";
  tourId: number;
  position: number;
  plantActif: PlantActifVue | null;
  plantsActifs: PlantActifVue[];
  affectationPlanValide: AffectationPlanValideVue | null;
  affectationsPlanValide: AffectationPlanValideVue[];
}

export interface SeauOccupationVue {
  id: number;
  type: "seau";
  tourId: number;
  nom: string | null;
  plantsActifs: PlantActifVue[];
  groupesActifs: GroupeActifVue[];
  affectationPlanValide: AffectationPlanValideVue | null;
  affectationsPlanValide: AffectationPlanValideVue[];
}

export interface TourOccupationVue {
  id: number;
  numero: string;
  /** 9 godets ordonnés du haut vers le bas (9 → 1) */
  godets: GodetOccupationVue[];
  seau: SeauOccupationVue | null;
  nbGodetsOccupes: number;
  nbGodetsTotal: number;
}

export interface ZoneBacOccupationVue {
  id: number;
  type: "zone de bac";
  bacId: number;
  nom: string;
  ordre: number;
  plantsActifs: PlantActifVue[];
  groupesActifs: GroupeActifVue[];
  nbOccupants: number;
  affectationPlanValide: AffectationPlanValideVue | null;
  affectationsPlanValide: AffectationPlanValideVue[];
}

export interface BacOccupationVue {
  id: number;
  numero: string;
  zones: ZoneBacOccupationVue[];
}

export interface AlveoleOccupationVue {
  id: number;
  type: "alvéole";
  plateauId: number;
  position: number;
  plantActif: PlantActifVue | null;
  plantsActifs: PlantActifVue[];
}

export interface PlateauOccupationVue {
  id: number;
  numero: string;
  statut: StatutPlateau;
  nbAlveolesOccupees: number;
  nbAlveolesTotal: number;
  placementCourant: PlacementPlateauVue | null;
  historiquePlacements: PlacementPlateauVue[];
  suggestionPlacement: SuggestionPlacementResult;
  alveoles: AlveoleOccupationVue[];
}

export interface MesureParametreBassinVue {
  parametre: ParametreEau;
  derniereMesure: {
    id: number;
    date: string;
    valeur: number;
    typeTest: TypeTestEau;
  } | null;
  cible: {
    valeurMin: number | null;
    valeurMax: number | null;
    unite: string | null;
  } | null;
  conforme: boolean | null;
}

export interface BassinOccupationVue {
  mesures: MesureParametreBassinVue[];
  conformeGlobal: boolean | null;
  dernierApportSels: {
    id: number;
    date: string;
    quantiteK: number;
    quantiteMg: number;
    quantiteFe: number;
  } | null;
  dernierReglageDistributeur: {
    id: number;
    date: string;
    valeur: number;
  } | null;
  derniereDistribution: {
    id: number;
    date: string;
    quantiteChargee: number;
    quantiteDistribuee: number | null;
    reglageId: number | null;
  } | null;
}

export interface AgencementVisuelVue {
  id: number;
  typeElement: TypeElementAgencement;
  codeElement: string;
  tourId: number | null;
  bacId: number | null;
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
  orientation: number;
  label: string | null;
}

export interface StatsOccupationSerre {
  totalGodets: number;
  godetsOccupes: number;
  plantsRecoltables: number;
  plateauxDisponibles: number;
  totalPlateaux: number;
  totalPlantsActifs: number;
  totalGroupesActifs: number;
}

export interface OccupationSerreVue {
  tours: TourOccupationVue[];
  bacs: BacOccupationVue[];
  plateaux: PlateauOccupationVue[];
  bassin: BassinOccupationVue;
  agencement: AgencementVisuelVue[];
  stats: StatsOccupationSerre;
}

function choisirAffectationPrincipale(
  affectations: AffectationPlanValideVue[],
  dateRef: string,
): AffectationPlanValideVue | null {
  if (affectations.length === 0) return null;

  const enCours = affectations.find(
    (a) => a.dateDebut <= dateRef && dateRef <= a.dateFin,
  );
  if (enCours) return enCours;

  const aVenir = affectations
    .filter((a) => a.dateDebut > dateRef)
    .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));
  if (aVenir.length > 0) return aVenir[0] ?? null;

  const passees = [...affectations].sort((a, b) =>
    b.dateFin.localeCompare(a.dateFin) || b.id - a.id,
  );
  return passees[0] ?? null;
}

export function listerAgencement(dbOrTx: DbOrTx): AgencementVisuelVue[] {
  const rows = dbOrTx.select().from(agencementVisuel).all();
  return rows.sort(
    (a, b) =>
      a.typeElement.localeCompare(b.typeElement) ||
      compareNumeroNaturel(a.codeElement, b.codeElement),
  );
}

export function obtenirPlacementPlateau(
  dbOrTx: DbOrTx,
  plateauId: number,
  options: SuggestionPlacementOptions = {},
): {
  plateau: { id: number; numero: string; statut: StatutPlateau };
  placementCourant: PlacementPlateauVue | null;
  historique: PlacementPlateauVue[];
  suggestion: SuggestionPlacementResult;
} {
  const pRow = dbOrTx
    .select()
    .from(plateauSemis)
    .where(eq(plateauSemis.id, plateauId))
    .get();

  if (!pRow) {
    throw new NotFoundError(`Plateau de semis #${plateauId} introuvable.`);
  }

  const historique = dbOrTx
    .select()
    .from(placementPlateau)
    .where(eq(placementPlateau.plateauId, plateauId))
    .orderBy(desc(placementPlateau.date), desc(placementPlateau.id))
    .all();

  const suggestion = suggererPlacementPlateau(dbOrTx, plateauId, options);
  const statut = deriverStatutPlateau(suggestion.nbPlantsActifs);

  return {
    plateau: {
      id: pRow.id,
      numero: pRow.numero,
      statut,
    },
    placementCourant: historique[0] ?? null,
    historique,
    suggestion,
  };
}

export function listerPlateaux(
  dbOrTx: DbOrTx,
  options: SuggestionPlacementOptions = {},
): PlateauOccupationVue[] {
  const plateauxRows = dbOrTx
    .select()
    .from(plateauSemis)
    .all()
    .sort((a, b) => compareNumeroNaturel(a.numero, b.numero));

  const allAlveoles = dbOrTx
    .select()
    .from(emplacement)
    .where(eq(emplacement.type, "alvéole"))
    .orderBy(asc(emplacement.position), asc(emplacement.id))
    .all();

  const activePlants = dbOrTx
    .select({
      id: plant.id,
      emplacementId: plant.emplacementId,
      etat: plant.etat,
      origine: plant.origine,
      dateSemis: plant.dateSemis,
      dateAchat: plant.dateAchat,
      nombreGraines: plant.nombreGraines,
      productionGraines: plant.productionGraines,
      dateCibleGermination: plant.dateCibleGermination,
      dateCibleRecolte: plant.dateCibleRecolte,
      varieteId: variete.id,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
      eclairageGermination: variete.eclairageGermination,
      temperatureGerminationMin: variete.temperatureGerminationMin,
    })
    .from(plant)
    .innerJoin(emplacement, eq(plant.emplacementId, emplacement.id))
    .innerJoin(variete, eq(plant.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .where(and(eq(emplacement.type, "alvéole"), ne(plant.etat, "arraché")))
    .orderBy(asc(plant.id))
    .all();

  const placements = dbOrTx
    .select()
    .from(placementPlateau)
    .orderBy(desc(placementPlateau.date), desc(placementPlateau.id))
    .all();

  const plantsByEmp = new Map<number, PlantActifVue[]>();
  for (const p of activePlants) {
    const list = plantsByEmp.get(p.emplacementId) ?? [];
    list.push(p);
    plantsByEmp.set(p.emplacementId, list);
  }

  const placementsByPlateau = new Map<number, PlacementPlateauVue[]>();
  for (const pl of placements) {
    const list = placementsByPlateau.get(pl.plateauId) ?? [];
    list.push(pl);
    placementsByPlateau.set(pl.plateauId, list);
  }

  return plateauxRows.map((pRow) => {
    const alveolesPlateau = allAlveoles
      .filter((a) => a.plateauId === pRow.id)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    const plantsPlateau: PlantActifVue[] = [];
    let nbAlveolesOccupees = 0;

    const alveoles: AlveoleOccupationVue[] = alveolesPlateau.map((a) => {
      const pList = plantsByEmp.get(a.id) ?? [];
      if (pList.length > 0) {
        nbAlveolesOccupees += 1;
        plantsPlateau.push(...pList);
      }
      return {
        id: a.id,
        type: "alvéole",
        plateauId: pRow.id,
        position: a.position ?? 0,
        plantActif: pList[0] ?? null,
        plantsActifs: pList,
      };
    });

    const historiquePlacements = placementsByPlateau.get(pRow.id) ?? [];
    const suggestionPlacement = calculerSuggestionPlacementPlateau(
      plantsPlateau,
      options,
    );

    return {
      id: pRow.id,
      numero: pRow.numero,
      statut: deriverStatutPlateau(plantsPlateau.length),
      nbAlveolesOccupees,
      nbAlveolesTotal: alveoles.length,
      placementCourant: historiquePlacements[0] ?? null,
      historiquePlacements,
      suggestionPlacement,
      alveoles,
    };
  });
}

// ============================================================================
// F-EM-04 — Consultation consolidée de l'occupation de la serre
// ============================================================================

export function consulterOccupationSerre(
  dbOrTx: DbOrTx,
  options: SuggestionPlacementOptions = {},
): OccupationSerreVue {
  const dateRef = options.dateReference ?? todayIso();

  // 1. Structure physique
  const toursRows = dbOrTx
    .select()
    .from(tour)
    .all()
    .sort((a, b) => compareNumeroNaturel(a.numero, b.numero));

  const bacsRows = dbOrTx
    .select()
    .from(bac)
    .all()
    .sort((a, b) => compareNumeroNaturel(a.numero, b.numero));

  const plateauxRows = dbOrTx
    .select()
    .from(plateauSemis)
    .all()
    .sort((a, b) => compareNumeroNaturel(a.numero, b.numero));

  const emplacementsRows = dbOrTx.select().from(emplacement).all();

  // 2. Plants et groupes actifs enrichis (variété + culture)
  const activePlants: PlantActifVue[] = dbOrTx
    .select({
      id: plant.id,
      emplacementId: plant.emplacementId,
      etat: plant.etat,
      origine: plant.origine,
      dateSemis: plant.dateSemis,
      dateAchat: plant.dateAchat,
      nombreGraines: plant.nombreGraines,
      productionGraines: plant.productionGraines,
      dateCibleGermination: plant.dateCibleGermination,
      dateCibleRecolte: plant.dateCibleRecolte,
      varieteId: variete.id,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
      eclairageGermination: variete.eclairageGermination,
      temperatureGerminationMin: variete.temperatureGerminationMin,
    })
    .from(plant)
    .innerJoin(variete, eq(plant.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .where(ne(plant.etat, "arraché"))
    .orderBy(asc(plant.id))
    .all();

  const activeGroupes: GroupeActifVue[] = dbOrTx
    .select({
      id: groupePlants.id,
      emplacementId: groupePlants.emplacementId,
      etat: groupePlants.etat,
      dateSemis: groupePlants.dateSemis,
      nombreGraines: groupePlants.nombreGraines,
      dateCibleGermination: groupePlants.dateCibleGermination,
      dateCibleRecolte: groupePlants.dateCibleRecolte,
      varieteId: variete.id,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
    })
    .from(groupePlants)
    .innerJoin(variete, eq(groupePlants.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .where(ne(groupePlants.etat, "arraché"))
    .orderBy(asc(groupePlants.id))
    .all();

  const plantsByEmp = new Map<number, PlantActifVue[]>();
  for (const p of activePlants) {
    const list = plantsByEmp.get(p.emplacementId) ?? [];
    list.push(p);
    plantsByEmp.set(p.emplacementId, list);
  }

  const groupesByEmp = new Map<number, GroupeActifVue[]>();
  for (const g of activeGroupes) {
    const list = groupesByEmp.get(g.emplacementId) ?? [];
    list.push(g);
    groupesByEmp.set(g.emplacementId, list);
  }

  // 3. Dernier plan d'occupation validé et ses affectations
  const dernierPlanValide = dbOrTx
    .select()
    .from(planOccupation)
    .where(eq(planOccupation.statutValidation, "validé"))
    .orderBy(desc(planOccupation.dateValidation), desc(planOccupation.id))
    .limit(1)
    .get();

  const affectationsByEmp = new Map<number, AffectationPlanValideVue[]>();
  if (dernierPlanValide) {
    const affRows = dbOrTx
      .select({
        id: affectationOccupation.id,
        planOccupationId: affectationOccupation.planOccupationId,
        emplacementId: affectationOccupation.emplacementId,
        varieteId: variete.id,
        varieteNom: variete.nom,
        cultureId: culture.id,
        cultureNom: culture.nom,
        dateDebut: affectationOccupation.dateDebut,
        dateFin: affectationOccupation.dateFin,
        justification: affectationOccupation.justification,
      })
      .from(affectationOccupation)
      .innerJoin(variete, eq(affectationOccupation.varieteId, variete.id))
      .innerJoin(culture, eq(variete.cultureId, culture.id))
      .where(eq(affectationOccupation.planOccupationId, dernierPlanValide.id))
      .orderBy(asc(affectationOccupation.dateDebut), asc(affectationOccupation.id))
      .all();

    for (const aff of affRows) {
      const list = affectationsByEmp.get(aff.emplacementId) ?? [];
      list.push(aff);
      affectationsByEmp.set(aff.emplacementId, list);
    }
  }

  // 4. Construction Tours (godets ordonnés 9 → 1 + seau)
  let totalGodets = 0;
  let godetsOccupes = 0;

  const tours: TourOccupationVue[] = toursRows.map((tRow) => {
    const godetRows = emplacementsRows
      .filter((e) => e.type === "godet" && e.tourId === tRow.id)
      .sort((a, b) => (b.position ?? 0) - (a.position ?? 0));

    const godets: GodetOccupationVue[] = godetRows.map((g) => {
      const pList = plantsByEmp.get(g.id) ?? [];
      const affs = affectationsByEmp.get(g.id) ?? [];
      totalGodets += 1;
      if (pList.length > 0) {
        godetsOccupes += 1;
      }
      return {
        id: g.id,
        type: "godet",
        tourId: tRow.id,
        position: g.position ?? 0,
        plantActif: pList[0] ?? null,
        plantsActifs: pList,
        affectationPlanValide: choisirAffectationPrincipale(affs, dateRef),
        affectationsPlanValide: affs,
      };
    });

    const seauRow = emplacementsRows.find(
      (e) => e.type === "seau" && e.tourId === tRow.id,
    );
    const seauAffs = seauRow ? (affectationsByEmp.get(seauRow.id) ?? []) : [];
    const seau: SeauOccupationVue | null = seauRow
      ? {
          id: seauRow.id,
          type: "seau",
          tourId: tRow.id,
          nom: seauRow.nom,
          plantsActifs: plantsByEmp.get(seauRow.id) ?? [],
          groupesActifs: groupesByEmp.get(seauRow.id) ?? [],
          affectationPlanValide: choisirAffectationPrincipale(seauAffs, dateRef),
          affectationsPlanValide: seauAffs,
        }
      : null;

    return {
      id: tRow.id,
      numero: tRow.numero,
      godets,
      seau,
      nbGodetsOccupes: godets.filter((g) => g.plantsActifs.length > 0).length,
      nbGodetsTotal: godets.length,
    };
  });

  // 5. Construction Bacs (zones ordonnées par ordre ASC)
  const bacs: BacOccupationVue[] = bacsRows.map((bRow) => {
    const zonesRows = emplacementsRows
      .filter((e) => e.type === "zone de bac" && e.bacId === bRow.id)
      .sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0) || a.id - b.id);

    const zones: ZoneBacOccupationVue[] = zonesRows.map((z) => {
      const pList = plantsByEmp.get(z.id) ?? [];
      const gList = groupesByEmp.get(z.id) ?? [];
      const affs = affectationsByEmp.get(z.id) ?? [];
      return {
        id: z.id,
        type: "zone de bac",
        bacId: bRow.id,
        nom: z.nom ?? "",
        ordre: z.ordre ?? 0,
        plantsActifs: pList,
        groupesActifs: gList,
        nbOccupants: pList.length + gList.length,
        affectationPlanValide: choisirAffectationPrincipale(affs, dateRef),
        affectationsPlanValide: affs,
      };
    });

    return {
      id: bRow.id,
      numero: bRow.numero,
      zones,
    };
  });

  // 6. Construction Plateaux (statut dérivé, placements, 24 alvéoles)
  const placementsRows = dbOrTx
    .select()
    .from(placementPlateau)
    .orderBy(desc(placementPlateau.date), desc(placementPlateau.id))
    .all();

  const placementsByPlateau = new Map<number, PlacementPlateauVue[]>();
  for (const pl of placementsRows) {
    const list = placementsByPlateau.get(pl.plateauId) ?? [];
    list.push(pl);
    placementsByPlateau.set(pl.plateauId, list);
  }

  const plateaux: PlateauOccupationVue[] = plateauxRows.map((pRow) => {
    const alveoleRows = emplacementsRows
      .filter((e) => e.type === "alvéole" && e.plateauId === pRow.id)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    const plantsPlateau: PlantActifVue[] = [];
    let nbAlveolesOccupees = 0;

    const alveoles: AlveoleOccupationVue[] = alveoleRows.map((a) => {
      const pList = plantsByEmp.get(a.id) ?? [];
      if (pList.length > 0) {
        nbAlveolesOccupees += 1;
        plantsPlateau.push(...pList);
      }
      return {
        id: a.id,
        type: "alvéole",
        plateauId: pRow.id,
        position: a.position ?? 0,
        plantActif: pList[0] ?? null,
        plantsActifs: pList,
      };
    });

    const historiquePlacements = placementsByPlateau.get(pRow.id) ?? [];
    const suggestionPlacement = calculerSuggestionPlacementPlateau(
      plantsPlateau,
      options,
    );

    return {
      id: pRow.id,
      numero: pRow.numero,
      statut: deriverStatutPlateau(plantsPlateau.length),
      nbAlveolesOccupees,
      nbAlveolesTotal: alveoles.length,
      placementCourant: historiquePlacements[0] ?? null,
      historiquePlacements,
      suggestionPlacement,
      alveoles,
    };
  });

  // 7. Bassin (dernière mesure par paramètre + cibles + conformité + sels + alimentation)
  const ciblesRows = dbOrTx.select().from(valeurCibleEau).all();
  const cibleByParam = new Map(ciblesRows.map((c) => [c.parametre, c]));

  const mesuresRows = dbOrTx
    .select()
    .from(mesureEau)
    .orderBy(desc(mesureEau.date), desc(mesureEau.id))
    .all();

  const derniereMesureByParam = new Map<
    ParametreEau,
    (typeof mesuresRows)[number]
  >();
  for (const m of mesuresRows) {
    if (!derniereMesureByParam.has(m.parametre)) {
      derniereMesureByParam.set(m.parametre, m);
    }
  }

  const mesuresBassin: MesureParametreBassinVue[] = PARAMETRES_EAU.map(
    (param) => {
      const m = derniereMesureByParam.get(param) ?? null;
      const c = cibleByParam.get(param) ?? null;

      let conforme: boolean | null = null;
      if (m && c) {
        const okMin = c.valeurMin === null || m.valeur >= c.valeurMin;
        const okMax = c.valeurMax === null || m.valeur <= c.valeurMax;
        conforme = okMin && okMax;
      }

      return {
        parametre: param,
        derniereMesure: m
          ? {
              id: m.id,
              date: m.date,
              valeur: m.valeur,
              typeTest: m.typeTest,
            }
          : null,
        cible: c
          ? {
              valeurMin: c.valeurMin,
              valeurMax: c.valeurMax,
              unite: c.unite,
            }
          : null,
        conforme,
      };
    },
  );

  const conformitesEvaluees = mesuresBassin
    .map((m) => m.conforme)
    .filter((v): v is boolean => v !== null);
  const conformeGlobal =
    conformitesEvaluees.length === 0
      ? null
      : conformitesEvaluees.every((v) => v === true);

  const dernierApportSels =
    dbOrTx
      .select()
      .from(apportSelsMineraux)
      .orderBy(desc(apportSelsMineraux.date), desc(apportSelsMineraux.id))
      .limit(1)
      .get() ?? null;

  const dernierReglageDistributeur =
    dbOrTx
      .select()
      .from(reglageDistributeur)
      .orderBy(desc(reglageDistributeur.date), desc(reglageDistributeur.id))
      .limit(1)
      .get() ?? null;

  const derniereDistribution =
    dbOrTx
      .select()
      .from(distributionAlimentation)
      .orderBy(
        desc(distributionAlimentation.date),
        desc(distributionAlimentation.id),
      )
      .limit(1)
      .get() ?? null;

  const bassin: BassinOccupationVue = {
    mesures: mesuresBassin,
    conformeGlobal,
    dernierApportSels,
    dernierReglageDistributeur,
    derniereDistribution,
  };

  // 8. Agencement visuel
  const agencement = listerAgencement(dbOrTx);

  // 9. Statistiques consolidées
  const plantsRecoltables =
    activePlants.filter((p) => p.etat === "récoltable").length +
    activeGroupes.filter((g) => g.etat === "récoltable").length;
  const plateauxDisponibles = plateaux.filter(
    (p) => p.statut === "disponible",
  ).length;

  return {
    tours,
    bacs,
    plateaux,
    bassin,
    agencement,
    stats: {
      totalGodets,
      godetsOccupes,
      plantsRecoltables,
      plateauxDisponibles,
      totalPlateaux: plateaux.length,
      totalPlantsActifs: activePlants.length,
      totalGroupesActifs: activeGroupes.length,
    },
  };
}
