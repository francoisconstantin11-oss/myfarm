import { DOSES_INDICATIVES_SELS_MINERAUX } from "@/shared/domain/constants";
import { ValidationError } from "@/shared/errors";

export type ConformiteMesure =
  | "conforme"
  | "hors_cible_bas"
  | "hors_cible_haut";

export interface BorneCibleEau {
  valeurMin: number | null;
  valeurMax: number | null;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDateUtc(dateIso: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = ISO_DATE_RE.exec(dateIso);
  if (!match) {
    throw new ValidationError(
      `Format de date ISO attendu (YYYY-MM-DD), reçu : ${dateIso}`,
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new ValidationError(`Date calendaire invalide : ${dateIso}`);
  }
  return { year, month, day };
}

function formatIsoDateUtc(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function ajouterJours(dateIso: string, jours: number): string {
  const { year, month, day } = parseIsoDateUtc(dateIso);
  const date = new Date(Date.UTC(year, month - 1, day + jours));
  return formatIsoDateUtc(date);
}

export function ajouterMois(dateIso: string, mois: number): string {
  const { year, month, day } = parseIsoDateUtc(dateIso);
  const totalMois = year * 12 + (month - 1) + mois;
  const targetYear = Math.floor(totalMois / 12);
  const targetMonthIndex = ((totalMois % 12) + 12) % 12;
  // Jour 0 du mois suivant = dernier jour du mois cible
  const dernierJourDuMois = new Date(
    Date.UTC(targetYear, targetMonthIndex + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(day, dernierJourDuMois);
  return formatIsoDateUtc(new Date(Date.UTC(targetYear, targetMonthIndex, clampedDay)));
}

export function ajouterAnnees(dateIso: string, annees: number): string {
  return ajouterMois(dateIso, annees * 12);
}

function normaliserTexte(texte: string): string {
  return texte
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Calcule la prochaine échéance (YYYY-MM-DD) d'une tâche récurrente à partir
 * d'une date de référence et d'une fréquence libre en français.
 *
 * Règle saisonnière (sels minéraux — calendrier MyFarm Passion) :
 * - Haute saison : mars à octobre inclus (mois 3..10) → +14 jours (2 semaines)
 * - Basse saison : novembre à février inclus (mois 11, 12, 1, 2) → +28 jours (4 semaines)
 * (cf. `DOSES_INDICATIVES_SELS_MINERAUX.frequenceSaisonniere`).
 *
 * Motifs pris en charge :
 * - Saisonnière / sels minéraux : +14 j (mars–octobre) / +28 j (novembre–février)
 * - Numériques explicites : "tous les N jours" (+N j), "toutes les N semaines" (+7*N j),
 *   "tous les N mois" (+N mois), "tous les N ans" (+N ans)
 * - Courants : "quotidien" / "tous les jours" (+1 j), "régulièrement" (+3 j),
 *   "toutes les semaines" / "hebdomadaire" (+7 j), "toutes les 2 semaines" / "bimensuel" (+14 j),
 *   "tous les mois" / "mensuel" (+1 mois), "tous les ans" / "annuel" (+1 an)
 * - Défaut raisonnable pour texte libre non standard : +7 jours.
 */
export function calculerProchaineEcheance(
  dateReference: string,
  frequence: string,
): string {
  const { month } = parseIsoDateUtc(dateReference);
  const norm = normaliserTexte(frequence);

  // 1. Fréquence saisonnière sels minéraux (prioritaire même si le libellé mentionne "2 sem." / "4 sem.")
  if (/\bsaisonnier(?:e)?\b/.test(norm) || /\bsels?\b/.test(norm)) {
    const { hauteSaison, basseSaison } =
      DOSES_INDICATIVES_SELS_MINERAUX.frequenceSaisonniere;
    const estHauteSaison =
      month >= hauteSaison.debutMois && month <= hauteSaison.finMois;
    const jours = estHauteSaison
      ? hauteSaison.semaines * 7
      : basseSaison.semaines * 7;
    return ajouterJours(dateReference, jours);
  }

  // 2. Motifs numériques explicites
  const matchJours = /\b(\d+)\s*(?:jours?|j)\b/.exec(norm);
  if (matchJours && matchJours[1]) {
    const n = Number(matchJours[1]);
    if (n > 0) return ajouterJours(dateReference, n);
  }

  const matchSemaines = /\b(\d+)\s*(?:semaines?|sem\.?)\b/.exec(norm);
  if (matchSemaines && matchSemaines[1]) {
    const n = Number(matchSemaines[1]);
    if (n > 0) return ajouterJours(dateReference, n * 7);
  }

  const matchMois = /\b(\d+)\s*mois\b/.exec(norm);
  if (matchMois && matchMois[1]) {
    const n = Number(matchMois[1]);
    if (n > 0) return ajouterMois(dateReference, n);
  }

  const matchAns = /\b(\d+)\s*(?:ans?|annees?)\b/.exec(norm);
  if (matchAns && matchAns[1]) {
    const n = Number(matchAns[1]);
    if (n > 0) return ajouterAnnees(dateReference, n);
  }

  // 3. Motifs textuels français courants (ordre important : bimensuel avant mensuel)
  if (
    /\bquotidien(?:ne)?\b/.test(norm) ||
    /\bjournalier(?:e)?\b/.test(norm) ||
    norm.includes("tous les jours") ||
    norm.includes("chaque jour")
  ) {
    return ajouterJours(dateReference, 1);
  }

  if (/\bregulier(?:ement|e)?\b/.test(norm)) {
    return ajouterJours(dateReference, 3);
  }

  if (/\bbimensuel(?:le)?\b/.test(norm) || /\bquinzaine\b/.test(norm)) {
    return ajouterJours(dateReference, 14);
  }

  if (
    /\bhebdomadaire\b/.test(norm) ||
    norm.includes("toutes les semaines") ||
    norm.includes("chaque semaine") ||
    /\bsemaine\b/.test(norm)
  ) {
    return ajouterJours(dateReference, 7);
  }

  if (
    /\bmensuel(?:le)?\b/.test(norm) ||
    norm.includes("tous les mois") ||
    norm.includes("chaque mois") ||
    /\bmois\b/.test(norm)
  ) {
    return ajouterMois(dateReference, 1);
  }

  if (
    /\bannuel(?:le)?\b/.test(norm) ||
    norm.includes("tous les ans") ||
    norm.includes("chaque an") ||
    /\bannee\b/.test(norm) ||
    /\ban\b/.test(norm)
  ) {
    return ajouterAnnees(dateReference, 1);
  }

  // 4. Défaut raisonnable pour texte libre non standard
  return ajouterJours(dateReference, 7);
}

/**
 * Évalue la conformité d'une mesure d'eau par rapport aux bornes cibles.
 */
export function evaluerConformiteMesure(
  valeur: number,
  cible: BorneCibleEau,
): ConformiteMesure {
  if (cible.valeurMin !== null && valeur < cible.valeurMin) {
    return "hors_cible_bas";
  }
  if (cible.valeurMax !== null && valeur > cible.valeurMax) {
    return "hors_cible_haut";
  }
  return "conforme";
}
