import type {
  PlageDeMois,
  TypeEmplacementAdapte,
  UniteRecolte,
} from "@/db/schema/00-enums";
import type {
  AssociationSymbiotiqueRecord,
  CultureRecord,
  EmplacementAdapteRecord,
  VarieteRecord,
} from "./queries";

export interface ImportReferenceDraft {
  culture: {
    nom: string;
    uniteRecolte: UniteRecolte;
  };
  variete: {
    nom: string;
    periodeSemis: PlageDeMois[];
    periodeRecolte: PlageDeMois[];
    temperatureGerminationMin?: number | null;
    temperatureGerminationMax?: number | null;
    eclairageGermination?: boolean | null;
    dureeGerminationMin?: number | null;
    dureeGerminationMax?: number | null;
  };
  emplacementsAdaptes: Array<{
    typeEmplacement: TypeEmplacementAdapte;
    preference: number;
  }>;
  associationsSymbiotiques: Array<{
    cultureAssociee: string;
    benefice?: string | null;
  }>;
  resumeExtraction: string;
}

export interface ResultatAnalyseFiche {
  brouillon: ImportReferenceDraft;
  providerUsed: string;
  source: {
    type: "url" | "texte";
    url?: string;
    titre?: string;
  };
}

export interface ResultatConfirmationImport {
  culture: CultureRecord;
  cultureCreee: boolean;
  variete: VarieteRecord;
  varieteCreee: boolean;
  emplacementsAdaptes: EmplacementAdapteRecord[];
  associationsSymbiotiques: AssociationSymbiotiqueRecord[];
  culturesAssocieesCreees: CultureRecord[];
}
