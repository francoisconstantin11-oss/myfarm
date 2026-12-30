import type {
  ModeSemis,
  OrigineAchat,
  StatutAchat,
  StatutPlanSemis,
  TypeAchat,
  TypeSemence,
  UniteAchat,
  UniteQuantiteGraines,
  UniteRecolte,
} from "@/db/schema/00-enums";

export interface AchatARealiserRecord {
  id: number;
  type: TypeAchat;
  varieteId: number;
  quantite: number;
  unite: UniteAchat;
  dateCible: string;
  origine: OrigineAchat;
  planSemisId: number | null;
  statut: StatutAchat;
  fournisseurId: number | null;
  referenceFournisseur: string | null;
  dateAchat: string | null;
  lotCreeId: number | null;
}

export interface AchatPlanSemisResume {
  id: number;
  datePrevue: string;
  mode: ModeSemis;
  quantite: number;
  statut: StatutPlanSemis;
}

export interface AchatLotCreeResume {
  id: number;
  typeSemence: TypeSemence;
  quantiteInitiale: number;
  unite: UniteQuantiteGraines;
  dateAchat: string | null;
  referenceFournisseur: string | null;
}

export interface AchatEnrichi extends AchatARealiserRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
  fournisseurNom: string | null;
  planSemis: AchatPlanSemisResume | null;
  lotCree: AchatLotCreeResume | null;
}
