import type {
  EtatPlant,
  ModeSemis,
  StatutPlanSemis,
  StatutValidation,
  TypeEmplacement,
  UniteRecolte,
} from "@/db/schema/00-enums";

export interface PlanSemisRecord {
  id: number;
  varieteId: number;
  datePrevue: string;
  mode: ModeSemis;
  plateauCibleId: number | null;
  emplacementCibleId: number | null;
  quantite: number;
  dateCibleGermination: string | null;
  dateCibleRecolte: string | null;
  statut: StatutPlanSemis;
}

export interface PlanOccupationRecord {
  id: number;
  dateCreation: string;
  instructionsTexte: string | null;
  statutValidation: StatutValidation;
  dateValidation: string | null;
}

export interface InstructionOccupationRecord {
  id: number;
  planOccupationId: number;
  varieteId: number;
  emplacementImposeId: number | null;
  quantiteCible: number;
  dateDebut: string;
  dateFin: string;
}

export interface AffectationOccupationRecord {
  id: number;
  planOccupationId: number;
  varieteId: number;
  emplacementId: number;
  dateDebut: string;
  dateFin: string;
  justification: string | null;
}

export interface EmplacementPlanResume {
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

export interface PlanSemisEnrichi extends PlanSemisRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  plateauCibleNumero: string | null;
  emplacementCible: EmplacementPlanResume | null;
}

export interface InstructionOccupationEnrichie
  extends InstructionOccupationRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  emplacementImpose: EmplacementPlanResume | null;
}

export interface AffectationOccupationEnrichie
  extends AffectationOccupationRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  emplacement: EmplacementPlanResume;
  emplacementLibelle: string;
}

export interface PlanOccupationDetail extends PlanOccupationRecord {
  instructions: InstructionOccupationEnrichie[];
  affectations: AffectationOccupationEnrichie[];
}

export interface EtapeSuccession {
  source: "plant" | "groupe";
  sourceId: number;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  dateDebut: string | null;
  dateFin: string | null;
  enCours: boolean;
  etat: EtatPlant;
}

export interface SuccessionCulturesEmplacement {
  emplacement: EmplacementPlanResume;
  etapes: EtapeSuccession[];
  enchainement: string;
  nombreCultures: number;
}

export interface EcartPlanSemis {
  planSemisId: number;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  mode: ModeSemis;
  statut: StatutPlanSemis;
  plateauCibleId: number | null;
  plateauCibleNumero: string | null;
  emplacementCible: EmplacementPlanResume | null;
  datePrevue: string;
  dateReelle: string | null;
  ecartJoursSemis: number | null;
  quantitePrevue: number;
  quantiteReelle: number;
  ecartQuantite: number;
  cibleConforme: boolean | null;
  dateCibleGermination: string | null;
  dateReelleGermination: string | null;
  ecartJoursGermination: number | null;
  dateCibleRecolte: string | null;
  dateReelleRecolte: string | null;
  ecartJoursRecolte: number | null;
}

export interface EcartRecolteResume {
  nombreRecoltes: number;
  quantiteTotale: number;
  uniteRecolte: UniteRecolte;
  premiereDate: string | null;
  derniereDate: string | null;
}

export interface EcartAffectationOccupation {
  affectationId: number;
  planOccupationId: number;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  emplacement: EmplacementPlanResume;
  dateDebutPrevue: string;
  dateFinPrevue: string;
  occupe: boolean;
  varieteConforme: boolean;
  statutConformite: "conforme" | "variete_differente" | "non_occupe";
  dateDebutReelle: string | null;
  dateFinReelle: string | null;
  ecartJoursDebut: number | null;
  ecartJoursFin: number | null;
  occupationsReelles: EtapeSuccession[];
  recoltes: EcartRecolteResume;
}

export interface SuiviEcartsResultat {
  ecartsSemis: EcartPlanSemis[];
  planOccupationReference: {
    id: number;
    dateCreation: string;
    statutValidation: StatutValidation;
    dateValidation: string | null;
  } | null;
  ecartsOccupation: EcartAffectationOccupation[];
  synthese: {
    totalPlansSemis: number;
    plansSemisRealises: number;
    plansSemisAvecReel: number;
    ecartMoyenJoursSemis: number | null;
    totalAffectations: number;
    affectationsConformes: number;
    affectationsVarieteDifferente: number;
    affectationsNonOccupees: number;
    totalRecoltesEnregistrees: number;
  };
}
