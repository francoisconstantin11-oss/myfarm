import type {
  EtatPlant,
  Exposition,
  Lieu,
  OriginePlant,
  ParametreEau,
  StatutPlacement,
  StatutPlateau,
  TypeElementAgencement,
  TypeEmplacement,
  TypeTestEau,
  UniteRecolte,
} from "@/db/schema/00-enums";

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
