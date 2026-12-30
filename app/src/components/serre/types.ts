import type { EtatPlant } from "@/db/schema/00-enums";
import type {
  AffectationPlanValideVue,
  AgencementVisuelVue,
  AlveoleOccupationVue,
  BacOccupationVue,
  BassinOccupationVue,
  GodetOccupationVue,
  GroupeActifVue,
  MesureParametreBassinVue,
  OccupationSerreVue,
  PlantActifVue,
  PlateauOccupationVue,
  SeauOccupationVue,
  TourOccupationVue,
  ZoneBacOccupationVue,
} from "@/modules/emplacements/queries";
import type { EtatVisuelEmplacement } from "@/shared/domain/constants";

export type {
  AffectationPlanValideVue,
  AgencementVisuelVue,
  AlveoleOccupationVue,
  BacOccupationVue,
  BassinOccupationVue,
  GodetOccupationVue,
  GroupeActifVue,
  MesureParametreBassinVue,
  OccupationSerreVue,
  PlantActifVue,
  PlateauOccupationVue,
  SeauOccupationVue,
  TourOccupationVue,
  ZoneBacOccupationVue,
};

export type CalqueSerre = "etats" | "places_libres" | "plan_ia";

export type SelectionSerre =
  | { type: "tour"; id: number }
  | { type: "bac"; id: number }
  | { type: "bassin" }
  | null;

/**
 * Permet au Studio Plan IA (Task 18) de surcharger les affectations affichées
 * sur le calque Plan IA par `emplacementId` (sans modifier la base tant que non validé).
 */
export type AffectationOverrideMap = Readonly<
  Record<number, readonly AffectationPlanValideVue[]>
>;

const PRIORITE_ETAT: Readonly<Record<EtatPlant, number>> = {
  récoltable: 6,
  "en production de graines": 5,
  "en croissance": 4,
  germé: 3,
  semé: 2,
  arraché: 1,
};

export function choisirEtatDominant(
  etats: readonly EtatPlant[],
): EtatVisuelEmplacement {
  let best: EtatPlant | null = null;
  let bestScore = 0;

  for (const etat of etats) {
    if (etat === "arraché") continue;
    const score = PRIORITE_ETAT[etat] ?? 0;
    if (score > bestScore) {
      bestScore = score;
      best = etat;
    }
  }

  return best ?? "libre";
}

export function getEtatSyntheseTour(
  tour: TourOccupationVue,
): EtatVisuelEmplacement {
  const etats: EtatPlant[] = [];
  for (const g of tour.godets) {
    if (g.plantActif) {
      etats.push(g.plantActif.etat);
    }
  }
  return choisirEtatDominant(etats);
}

export function getEtatSyntheseSeau(
  seau: SeauOccupationVue | null,
): EtatVisuelEmplacement {
  if (!seau) return "libre";
  const etats: EtatPlant[] = [
    ...seau.plantsActifs.map((p) => p.etat),
    ...seau.groupesActifs.map((g) => g.etat),
  ];
  return choisirEtatDominant(etats);
}

export function getEtatSyntheseZone(
  zone: ZoneBacOccupationVue,
): EtatVisuelEmplacement {
  const etats: EtatPlant[] = [
    ...zone.plantsActifs.map((p) => p.etat),
    ...zone.groupesActifs.map((g) => g.etat),
  ];
  return choisirEtatDominant(etats);
}

export function getAffectationsEmplacement(
  emplacementId: number,
  affectationsPlanValide: readonly AffectationPlanValideVue[],
  affectationsOverride?: AffectationOverrideMap,
): readonly AffectationPlanValideVue[] {
  if (affectationsOverride) {
    return affectationsOverride[emplacementId] ?? [];
  }
  return affectationsPlanValide;
}

export function compterAffectationsTour(
  tour: TourOccupationVue,
  affectationsOverride?: AffectationOverrideMap,
): number {
  let count = 0;
  for (const g of tour.godets) {
    if (
      getAffectationsEmplacement(
        g.id,
        g.affectationsPlanValide,
        affectationsOverride,
      ).length > 0
    ) {
      count += 1;
    }
  }
  if (
    tour.seau &&
    getAffectationsEmplacement(
      tour.seau.id,
      tour.seau.affectationsPlanValide,
      affectationsOverride,
    ).length > 0
  ) {
    count += 1;
  }
  return count;
}

export function getSeauCode(tour: TourOccupationVue): string {
  if (tour.seau?.nom) return tour.seau.nom;
  const num = tour.numero.replace(/^T/i, "");
  return `S${num}`;
}
