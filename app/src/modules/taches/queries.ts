import type {
  CibleTache,
  ParametreEau,
  StatutTache,
  TypeTestEau,
} from "@/db/schema/00-enums";
import type { ConformiteMesure } from "./recurrence";

export interface TypeTacheRecord {
  id: number;
  nom: string;
}

export interface TacheRecord {
  id: number;
  typeId: number;
  cible: CibleTache;
  ciblePlantId: number | null;
  cibleGroupeId: number | null;
  datePrevue: string;
  statut: StatutTache;
  dateRealisation: string | null;
  observations: string | null;
  recurrente: boolean;
  frequence: string | null;
}

export interface ReglageDistributeurRecord {
  id: number;
  date: string;
  valeur: number;
}

export interface DistributionAlimentationRecord {
  id: number;
  date: string;
  quantiteChargee: number;
  quantiteDistribuee: number | null;
  reglageId: number | null;
}

export interface ApportSelsMinerauxRecord {
  id: number;
  date: string;
  quantiteK: number;
  quantiteMg: number;
  quantiteFe: number;
}

export interface MesureEauRecord {
  id: number;
  date: string;
  parametre: ParametreEau;
  valeur: number;
  typeTest: TypeTestEau;
}

export interface ValeurCibleEauRecord {
  id: number;
  parametre: ParametreEau;
  valeurMin: number | null;
  valeurMax: number | null;
  unite: string | null;
}

export interface TacheEnrichie extends TacheRecord {
  typeNom: string;
  /** Champ dérivé : prochaine échéance calculée si `recurrente === true`, sinon `null`. */
  prochaineEcheance: string | null;
}

export interface RappelItem {
  tache: TacheEnrichie;
  echeance: string;
  enRetard: boolean;
}

export interface MesureEauEnrichie extends MesureEauRecord {
  cible: ValeurCibleEauRecord | null;
  conformite: ConformiteMesure | null;
  horsCible: boolean;
}

export interface DistributionAlimentationEnrichie
  extends DistributionAlimentationRecord {
  reglage: ReglageDistributeurRecord | null;
}

export interface MaintenanceSynthese {
  mesuresEau: MesureEauEnrichie[];
  derniersRelevesParParametre: Record<ParametreEau, MesureEauEnrichie | null>;
  ciblesEau: ValeurCibleEauRecord[];
  distributions: DistributionAlimentationEnrichie[];
  reglages: ReglageDistributeurRecord[];
  reglageCourant: ReglageDistributeurRecord | null;
  apportsSels: ApportSelsMinerauxRecord[];
}
