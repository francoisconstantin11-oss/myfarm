import type {
  EtatPlant,
  OriginePlant,
  TypeEmplacement,
  UniteRecolte,
} from "@/db/schema/00-enums";

export interface PlantRecord {
  id: number;
  varieteId: number;
  origine: OriginePlant;
  lotGrainesId: number | null;
  dateSemis: string | null;
  nombreGraines: number | null;
  fournisseurId: number | null;
  referenceFournisseur: string | null;
  dateAchat: string | null;
  emplacementId: number;
  etat: EtatPlant;
  productionGraines: boolean;
  dateCibleGermination: string | null;
  dateCibleRecolte: string | null;
  dateArrachage: string | null;
}

export interface HistoriqueEtatPlantRecord {
  id: number;
  plantId: number;
  etat: EtatPlant;
  date: string;
  ordre: number;
}

export interface GroupePlantsRecord {
  id: number;
  varieteId: number;
  emplacementId: number;
  lotGrainesId: number;
  nombreGraines: number;
  dateSemis: string;
  etat: EtatPlant;
  dateCibleGermination: string | null;
  dateCibleRecolte: string | null;
  dateArrachage: string | null;
}

export interface HistoriqueEtatGroupeRecord {
  id: number;
  groupeId: number;
  etat: EtatPlant;
  date: string;
  ordre: number;
}

export interface MouvementRecord {
  id: number;
  plantId: number;
  date: string;
  emplacementOrigineId: number;
  emplacementDestinationId: number;
}

export interface EmplacementResume {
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
  libelle: string;
}

export interface MouvementEnrichi extends MouvementRecord {
  emplacementOrigineLibelle: string;
  emplacementDestinationLibelle: string;
}

export interface PlantEnrichi extends PlantRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
  fournisseurNom: string | null;
  emplacement: EmplacementResume;
  historique: HistoriqueEtatPlantRecord[];
  mouvements: MouvementEnrichi[];
  transitionsAutorisees: readonly EtatPlant[];
}

export interface GroupeEnrichi extends GroupePlantsRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
  emplacement: EmplacementResume;
  historique: HistoriqueEtatGroupeRecord[];
  transitionsAutorisees: readonly EtatPlant[];
}

export interface SuggestionEmplacementRepiquageItem {
  affectationId: number;
  planOccupationId: number;
  emplacement: EmplacementResume;
  dateDebut: string;
  dateFin: string;
  justification: string | null;
  disponible: boolean;
  nbPlantsActifs: number;
  nbGroupesActifs: number;
}

export interface SuggestionEmplacementRepiquageResult {
  varieteId: number;
  planOccupationId: number | null;
  suggestions: SuggestionEmplacementRepiquageItem[];
  emplacementRecommande: SuggestionEmplacementRepiquageItem | null;
}
