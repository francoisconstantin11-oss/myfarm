import type { TypeOperation } from "@/db/schema/00-enums";

export interface JournalOperationRecord {
  id: number;
  date: string;
  typeOperation: TypeOperation;
  details: string | null;
  resultat: string | null;
  operationSource: string | null;
  createdAt: string;
}

export interface CampagneRecord {
  id: number;
  nom: string;
  dateDebut: string;
  dateFin: string;
}

export interface JournalListeResultat {
  items: JournalOperationRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface CampagneAvecCompteur extends CampagneRecord {
  nombreOperations: number;
}

export interface CampagneDetail extends CampagneAvecCompteur {
  operations: JournalOperationRecord[];
}
