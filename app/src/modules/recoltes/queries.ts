import type { TypeRecolte, UniteRecolte } from "@/db/schema/00-enums";

export interface MotifGaspillageRecord {
  id: number;
  nom: string;
}

export interface RecolteRecord {
  id: number;
  plantId: number | null;
  groupeId: number | null;
  date: string;
  quantite: number;
  type: TypeRecolte;
}

export interface GaspillageRecord {
  id: number;
  date: string;
  varieteId: number;
  quantite: number;
  motifId: number;
  plantId: number | null;
}

export interface RecolteEnrichie extends RecolteRecord {
  cibleType: "plant" | "groupe";
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
}

export interface GaspillageEnrichi extends GaspillageRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
  motifNom: string;
}
