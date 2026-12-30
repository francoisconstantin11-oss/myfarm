import type {
  OrigineLot,
  PlageDeMois,
  TypeConsommable,
  TypeEmplacementAdapte,
  TypeSemence,
  UniteQuantiteGraines,
  UniteRecolte,
} from "@/db/schema/00-enums";

export interface CultureRecord {
  id: number;
  nom: string;
  uniteRecolte: UniteRecolte;
}

export interface EmplacementAdapteRecord {
  id: number;
  cultureId: number;
  typeEmplacement: TypeEmplacementAdapte;
  preference: number;
}

export interface VarieteRecord {
  id: number;
  nom: string;
  cultureId: number;
  periodeSemis: PlageDeMois[] | null;
  periodeRecolte: PlageDeMois[] | null;
  temperatureGerminationMin: number | null;
  temperatureGerminationMax: number | null;
  eclairageGermination: boolean | null;
  dureeGerminationMin: number | null;
  dureeGerminationMax: number | null;
}

export interface AssociationSymbiotiqueRecord {
  id: number;
  cultureAId: number;
  cultureBId: number;
  benefice: string | null;
}

export interface FournisseurRecord {
  id: number;
  nom: string;
}

export interface LotGrainesRecord {
  id: number;
  varieteId: number;
  typeSemence: TypeSemence;
  origine: OrigineLot;
  fournisseurId: number | null;
  referenceFournisseur: string | null;
  dateAchat: string | null;
  plantProductionId: number | null;
  dateRecolteGraines: string | null;
  quantiteInitiale: number;
  unite: UniteQuantiteGraines;
}

export interface ConsommableSemisRecord {
  id: number;
  type: TypeConsommable;
  stock: number;
  seuilAlerte: number;
}

export interface CultureAvecEmplacements extends CultureRecord {
  emplacementsAdaptes: EmplacementAdapteRecord[];
}

export interface CultureDetail extends CultureAvecEmplacements {
  varietes: VarieteRecord[];
  associationsSymbiotiques: AssociationSymbiotiqueEnrichie[];
}

export interface VarieteEnrichie extends VarieteRecord {
  cultureNom: string;
  uniteRecolte: UniteRecolte;
}

export interface AssociationSymbiotiqueEnrichie
  extends AssociationSymbiotiqueRecord {
  cultureANom: string;
  cultureBNom: string;
}

export interface LotGrainesStock {
  id: number;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  typeSemence: TypeSemence;
  origine: OrigineLot;
  fournisseurId: number | null;
  fournisseurNom: string | null;
  referenceFournisseur: string | null;
  dateAchat: string | null;
  plantProductionId: number | null;
  dateRecolteGraines: string | null;
  quantiteInitiale: number;
  unite: UniteQuantiteGraines;
  totalGrainesSemees: number;
  stockRestant: number;
  tauxGermination: number | null;
  indicatif: boolean;
}

export interface ConsommableStock {
  id: number;
  type: TypeConsommable;
  stock: number;
  seuilAlerte: number;
  reapprovisionnement: boolean;
  derive: boolean;
}

export interface StocksSynthese {
  lotsGraines: LotGrainesStock[];
  consommables: ConsommableStock[];
}
