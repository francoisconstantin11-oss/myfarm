import type { z } from "zod";
import type {
  PlageDeMois,
  TypeEmplacementAdapte,
  UniteRecolte,
} from "@/db/schema/00-enums";
import { AppError, ValidationError } from "@/shared/errors";
import type { AIProvider, GenerateStructuredParams } from "./types";

// ============================================================================
// Utilitaires communs d'extraction & validation JSON
// ============================================================================

function extractJsonFromText(raw: string, providerName: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ValidationError(
      `Réponse vide reçue du fournisseur IA (${providerName}).`,
    );
  }

  // Retirer d'éventuels blocs Markdown ```json ... ```
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenceMatch?.[1]?.trim() ?? trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      } catch {
        // tombe sur l'erreur ci-dessous
      }
    }
    throw new ValidationError(
      `La réponse du fournisseur IA (${providerName}) n'est pas un JSON valide.`,
    );
  }
}

function validateStructuredOutput<T>(
  raw: unknown,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  providerName: string,
  schemaName: string,
): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(
      `La sortie structurée IA (${providerName} / ${schemaName}) ne respecte pas le schéma attendu.`,
      parsed.error.flatten(),
    );
  }
  return parsed.data;
}

// ============================================================================
// GeminiAIProvider
// ============================================================================

export interface GeminiAIProviderConfig {
  apiKey: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

export class GeminiAIProvider implements AIProvider {
  readonly name = "gemini";
  private readonly apiKey: string;
  private readonly model: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: GeminiAIProviderConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model || "gemini-2.5-flash";
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async generateStructured<T>(params: GenerateStructuredParams<T>): Promise<T> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const response = await this.fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: params.systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: params.userPrompt }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new AppError(
        `Erreur API Gemini (HTTP ${response.status})${errorText ? ` : ${errorText.slice(0, 200)}` : ""}`,
        "ERREUR_FOURNISSEUR_IA",
        502,
      );
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsedJson = extractJsonFromText(text, this.name);
    return validateStructuredOutput(
      parsedJson,
      params.schema,
      this.name,
      params.schemaName,
    );
  }
}

// ============================================================================
// OpenAIAIProvider
// ============================================================================

export interface OpenAIAIProviderConfig {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export class OpenAIAIProvider implements AIProvider {
  readonly name = "openai";
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: OpenAIAIProviderConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model || "gpt-4o-mini";
    this.baseUrl = (config.baseUrl || "https://api.openai.com").replace(
      /\/+$/,
      "",
    );
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async generateStructured<T>(params: GenerateStructuredParams<T>): Promise<T> {
    const endpoint = `${this.baseUrl}/v1/chat/completions`;

    const response = await this.fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new AppError(
        `Erreur API OpenAI (HTTP ${response.status})${errorText ? ` : ${errorText.slice(0, 200)}` : ""}`,
        "ERREUR_FOURNISSEUR_IA",
        502,
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const content = payload.choices?.[0]?.message?.content ?? "";
    const parsedJson = extractJsonFromText(content, this.name);
    return validateStructuredOutput(
      parsedJson,
      params.schema,
      this.name,
      params.schemaName,
    );
  }
}

// ============================================================================
// OllamaAIProvider
// ============================================================================

export interface OllamaAIProviderConfig {
  baseUrl?: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

export class OllamaAIProvider implements AIProvider {
  readonly name = "ollama";
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: OllamaAIProviderConfig = {}) {
    this.baseUrl = (config.baseUrl || "http://localhost:11434").replace(
      /\/+$/,
      "",
    );
    this.model = config.model || "llama3.1";
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async generateStructured<T>(params: GenerateStructuredParams<T>): Promise<T> {
    const endpoint = `${this.baseUrl}/api/chat`;

    const response = await this.fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        format: "json",
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new AppError(
        `Erreur API Ollama (HTTP ${response.status})${errorText ? ` : ${errorText.slice(0, 200)}` : ""}`,
        "ERREUR_FOURNISSEUR_IA",
        502,
      );
    }

    const payload = (await response.json()) as {
      message?: { content?: string };
    };

    const content = payload.message?.content ?? "";
    const parsedJson = extractJsonFromText(content, this.name);
    return validateStructuredOutput(
      parsedJson,
      params.schema,
      this.name,
      params.schemaName,
    );
  }
}

// ============================================================================
// MockAIProvider — déterministe, hors ligne, heuristiques métier
// ============================================================================

interface KnownCultureHeuristic {
  keywords: string[];
  nom: string;
  uniteRecolte: UniteRecolte;
  supports: TypeEmplacementAdapte[];
}

const KNOWN_CULTURES: KnownCultureHeuristic[] = [
  {
    keywords: ["tomate cerise", "tomates cerises", "cerise"],
    nom: "Tomate cerise",
    uniteRecolte: "g",
    supports: ["seau", "zone de bac", "godet"],
  },
  {
    keywords: ["tomate", "tomates"],
    nom: "Tomate",
    uniteRecolte: "kg",
    supports: ["seau", "zone de bac"],
  },
  {
    keywords: ["basilic"],
    nom: "Basilic",
    uniteRecolte: "g",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["laitue", "laitues", "batavia", "romaine", "feuille de chêne", "sucrine"],
    nom: "Laitue",
    uniteRecolte: "pièce",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["fraise", "fraises", "fraisier"],
    nom: "Fraise",
    uniteRecolte: "g",
    supports: ["godet", "zone de bac", "seau"],
  },
  {
    keywords: ["courgette", "courgettes"],
    nom: "Courgette",
    uniteRecolte: "pièce",
    supports: ["zone de bac", "seau"],
  },
  {
    keywords: ["concombre", "concombres"],
    nom: "Concombre",
    uniteRecolte: "pièce",
    supports: ["seau", "zone de bac", "godet"],
  },
  {
    keywords: ["poivron", "poivrons"],
    nom: "Poivron",
    uniteRecolte: "pièce",
    supports: ["seau", "zone de bac", "godet"],
  },
  {
    keywords: ["piment", "piments"],
    nom: "Piment",
    uniteRecolte: "g",
    supports: ["godet", "seau", "zone de bac"],
  },
  {
    keywords: ["aubergine", "aubergines"],
    nom: "Aubergine",
    uniteRecolte: "pièce",
    supports: ["seau", "zone de bac"],
  },
  {
    keywords: ["épinard", "epinard", "épinards", "epinards"],
    nom: "Épinard",
    uniteRecolte: "g",
    supports: ["zone de bac", "godet"],
  },
  {
    keywords: ["roquette"],
    nom: "Roquette",
    uniteRecolte: "g",
    supports: ["zone de bac", "godet"],
  },
  {
    keywords: ["persil"],
    nom: "Persil",
    uniteRecolte: "g",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["coriandre"],
    nom: "Coriandre",
    uniteRecolte: "g",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["menthe"],
    nom: "Menthe",
    uniteRecolte: "g",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["ciboulette", "ciboule"],
    nom: "Ciboule / ciboulette",
    uniteRecolte: "g",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["haricot", "haricots"],
    nom: "Haricot nain",
    uniteRecolte: "g",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["pois"],
    nom: "Pois",
    uniteRecolte: "g",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["chou kale", "kale"],
    nom: "Chou kale",
    uniteRecolte: "g",
    supports: ["zone de bac", "seau", "godet"],
  },
  {
    keywords: ["blette", "poirée", "poiree"],
    nom: "Poirée / blette",
    uniteRecolte: "g",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["mâche", "mache"],
    nom: "Mâche",
    uniteRecolte: "g",
    supports: ["zone de bac", "godet"],
  },
  {
    keywords: ["capucine"],
    nom: "Capucine",
    uniteRecolte: "pièce",
    supports: ["godet", "zone de bac"],
  },
  {
    keywords: ["souci", "tagète", "tagete", "œillet d'inde", "oeillet d'inde"],
    nom: "Souci / tagète",
    uniteRecolte: "pièce",
    supports: ["godet", "zone de bac"],
  },
];

const MOIS_FR: Array<{ pattern: RegExp; num: number }> = [
  { pattern: /\bjanv(?:ier)?\.?\b/i, num: 1 },
  { pattern: /\bf[ée]vr(?:ier)?\.?\b/i, num: 2 },
  { pattern: /\bmars\b/i, num: 3 },
  { pattern: /\bavr(?:il)?\.?\b/i, num: 4 },
  { pattern: /\bmai\b/i, num: 5 },
  { pattern: /\bjuin\b/i, num: 6 },
  { pattern: /\bjuil(?:let)?\.?\b/i, num: 7 },
  { pattern: /\bao[ûu]t\b/i, num: 8 },
  { pattern: /\bsept(?:embre)?\.?\b/i, num: 9 },
  { pattern: /\boct(?:obre)?\.?\b/i, num: 10 },
  { pattern: /\bnov(?:embre)?\.?\b/i, num: 11 },
  { pattern: /\bd[ée]c(?:embre)?\.?\b/i, num: 12 },
];

const MONTH_TOKEN_REGEX =
  /(janv(?:ier)?\.?|f[ée]vr(?:ier)?\.?|mars|avr(?:il)?\.?|mai|juin|juil(?:let)?\.?|ao[ûu]t|sept(?:embre)?\.?|oct(?:obre)?\.?|nov(?:embre)?\.?|d[ée]c(?:embre)?\.?)/gi;

function monthTokenToNumber(token: string): number | null {
  for (const entry of MOIS_FR) {
    if (entry.pattern.test(token)) {
      return entry.num;
    }
  }
  return null;
}

function extrairePlagesMoisPourSection(
  texte: string,
  sectionRegex: RegExp,
): PlageDeMois[] {
  const plages: PlageDeMois[] = [];
  const matches = texte.matchAll(sectionRegex);

  for (const match of matches) {
    const segment = match[1] ?? "";
    // Chercher des intervalles "mois1 à mois2" ou "mois1 - mois2"
    const rangeRegex = new RegExp(
      `${MONTH_TOKEN_REGEX.source}\\s*(?:à|au|-|–|—|->)\\s*${MONTH_TOKEN_REGEX.source}`,
      "gi",
    );
    let foundRange = false;
    for (const r of segment.matchAll(rangeRegex)) {
      const debut = monthTokenToNumber(r[1] ?? "");
      const fin = monthTokenToNumber(r[2] ?? "");
      if (debut !== null && fin !== null) {
        plages.push({ debut_mois: debut, fin_mois: fin });
        foundRange = true;
      }
    }

    if (!foundRange) {
      const singleMonths: number[] = [];
      for (const m of segment.matchAll(MONTH_TOKEN_REGEX)) {
        const num = monthTokenToNumber(m[1] ?? "");
        if (num !== null) singleMonths.push(num);
      }
      if (singleMonths.length >= 2) {
        plages.push({
          debut_mois: singleMonths[0]!,
          fin_mois: singleMonths[singleMonths.length - 1]!,
        });
      } else if (singleMonths.length === 1) {
        plages.push({
          debut_mois: singleMonths[0]!,
          fin_mois: singleMonths[0]!,
        });
      }
    }
  }

  // Dédupliquer
  const seen = new Set<string>();
  return plages.filter((p) => {
    const key = `${p.debut_mois}-${p.fin_mois}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function extraireImportReferenceHeuristique(userPrompt: string): unknown {
  const lower = userPrompt.toLowerCase();

  // 1. Culture : ligne explicite "Culture : ..." ou reconnaissance par mots-clés
  const explicitCultureMatch = userPrompt.match(
    /(?:^|\n)\s*culture\s*[:\-]\s*([^\n.;,]+)/i,
  );
  const matchedKnown = KNOWN_CULTURES.find((c) =>
    c.keywords.some((kw) => lower.includes(kw)),
  );

  const cultureNom =
    explicitCultureMatch?.[1]?.trim() || matchedKnown?.nom || "Culture générique";
  const uniteRecolte: UniteRecolte = matchedKnown?.uniteRecolte ?? "g";

  // 2. Variété : ligne explicite, guillemets, ou suite du nom de la culture
  let varieteNom: string | null = null;
  const explicitVarieteMatch = userPrompt.match(
    /(?:^|\n)\s*vari[ée]t[ée]\s*[:\-]\s*([^\n.;]+)/i,
  );
  if (explicitVarieteMatch?.[1]) {
    varieteNom = explicitVarieteMatch[1].trim();
  }

  if (!varieteNom) {
    const quotedMatch = userPrompt.match(/[«"]([^»"\n]{2,60})[»"]/);
    if (quotedMatch?.[1]) {
      varieteNom = quotedMatch[1].trim();
    }
  }

  if (!varieteNom && matchedKnown) {
    const kwEscaped = matchedKnown.nom.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const afterCulture = userPrompt.match(
      new RegExp(`${kwEscaped}\\s+([A-ZÀ-ÖØ-Þ][\\wÀ-ÿ'\\- ]{1,45})`),
    );
    if (afterCulture?.[1]) {
      varieteNom = afterCulture[1]
        .replace(/\b(?:semis|r[ée]colte|germination|temp[ée]rature)\b.*$/i, "")
        .trim();
    }
  }

  if (!varieteNom || varieteNom.length < 2) {
    varieteNom = `${cultureNom} standard`;
  }

  // 3. Périodes semis & récolte
  const periodeSemis = extrairePlagesMoisPourSection(
    userPrompt,
    /(?:p[ée]riode\s+de\s+)?semis[^\n.;]*?[:\-]?\s*([^\n.;]+)/gi,
  );
  const periodeRecolte = extrairePlagesMoisPourSection(
    userPrompt,
    /(?:p[ée]riode\s+de\s+)?r[ée]colte[^\n.;]*?[:\-]?\s*([^\n.;]+)/gi,
  );

  // 4. Température de germination (°C)
  let temperatureGerminationMin: number | null = null;
  let temperatureGerminationMax: number | null = null;
  const tempRangeMatch = userPrompt.match(
    /(?:temp[ée]rature|germination|lev[ée]e)[^\n.]{0,60}?(-?\d+(?:[.,]\d+)?)\s*(?:°\s*c)?\s*(?:à|-|–)\s*(-?\d+(?:[.,]\d+)?)\s*°\s*c/i,
  );
  if (tempRangeMatch?.[1] && tempRangeMatch?.[2]) {
    const t1 = Number(tempRangeMatch[1].replace(",", "."));
    const t2 = Number(tempRangeMatch[2].replace(",", "."));
    temperatureGerminationMin = Math.min(t1, t2);
    temperatureGerminationMax = Math.max(t1, t2);
  } else {
    const tempSingleMatch = userPrompt.match(
      /(?:temp[ée]rature|germination|lev[ée]e)[^\n.]{0,50}?(-?\d+(?:[.,]\d+)?)\s*°\s*c/i,
    );
    if (tempSingleMatch?.[1]) {
      const t = Number(tempSingleMatch[1].replace(",", "."));
      temperatureGerminationMin = t;
      temperatureGerminationMax = t;
    }
  }

  // 5. Durée de germination (jours)
  let dureeGerminationMin: number | null = null;
  let dureeGerminationMax: number | null = null;
  const dureeRangeMatch = userPrompt.match(
    /(?:dur[ée]e\s+de\s+germination|germination|lev[ée]e)[^\n.]{0,60}?(\d{1,2})\s*(?:à|-|–)\s*(\d{1,2})\s*(?:jours?|j\b)/i,
  );
  if (dureeRangeMatch?.[1] && dureeRangeMatch?.[2]) {
    const d1 = Number(dureeRangeMatch[1]);
    const d2 = Number(dureeRangeMatch[2]);
    dureeGerminationMin = Math.min(d1, d2);
    dureeGerminationMax = Math.max(d1, d2);
  } else {
    const dureeSingleMatch = userPrompt.match(
      /(?:dur[ée]e\s+de\s+germination|germination|lev[ée]e)[^\n.]{0,50}?(\d{1,2})\s*(?:jours?|j\b)/i,
    );
    if (dureeSingleMatch?.[1]) {
      const d = Number(dureeSingleMatch[1]);
      dureeGerminationMin = d;
      dureeGerminationMax = d;
    }
  }

  // 6. Éclairage de germination
  let eclairageGermination: boolean | null = null;
  if (/(?:germination|lev[ée]e)[^\n.]{0,50}?(?:lumi[èe]re|lumineux)/i.test(userPrompt)) {
    eclairageGermination = true;
  } else if (
    /(?:germination|lev[ée]e)[^\n.]{0,50}?(?:obscurit[ée]|noir|sans\s+lumi[èe]re)/i.test(
      userPrompt,
    )
  ) {
    eclairageGermination = false;
  }

  // 7. Emplacements adaptés
  const supportsDetectes: TypeEmplacementAdapte[] = [];
  const pushSupport = (type: TypeEmplacementAdapte) => {
    if (!supportsDetectes.includes(type)) supportsDetectes.push(type);
  };
  if (/\b(?:seau|seaux)\b/i.test(userPrompt)) pushSupport("seau");
  if (/\b(?:godet|godets|tour|tours)\b/i.test(userPrompt)) pushSupport("godet");
  if (/\b(?:zone\s+de\s+bac|bac|bacs)\b/i.test(userPrompt)) pushSupport("zone de bac");

  const supportsFinaux =
    supportsDetectes.length > 0
      ? supportsDetectes
      : matchedKnown?.supports ?? ["godet", "zone de bac"];

  const emplacementsAdaptes = supportsFinaux.map((typeEmplacement, idx) => ({
    typeEmplacement,
    preference: idx + 1,
  }));

  // 8. Associations symbiotiques
  const associationsSymbiotiques: Array<{
    cultureAssociee: string;
    benefice: string;
  }> = [];

  const assocSectionMatch =
    userPrompt.match(
      /(?:bonnes?\s+associations?|associations?(?:\s+symbiotiques?)?|symbioses?|compagnons?)\s*[:\-]\s*([^\n.]+)/i,
    ) ??
    userPrompt.match(
      /(?:associe(?:r)?|symbiose|compagnonnage?)\s+[^\n.]{0,25}?\b(?:avec|de|du|des)\s+([^\n.]+)/i,
    );
  if (assocSectionMatch?.[1]) {
    const segmentLower = assocSectionMatch[1].toLowerCase();
    for (const known of KNOWN_CULTURES) {
      if (known.nom.toLowerCase() === cultureNom.toLowerCase()) continue;
      if (known.keywords.some((kw) => segmentLower.includes(kw))) {
        associationsSymbiotiques.push({
          cultureAssociee: known.nom,
          benefice: `Association bénéfique mentionnée avec ${cultureNom}.`,
        });
      }
    }
  }

  return {
    culture: {
      nom: cultureNom,
      uniteRecolte,
    },
    variete: {
      nom: varieteNom,
      periodeSemis:
        periodeSemis.length > 0
          ? periodeSemis
          : [{ debut_mois: 3, fin_mois: 5 }],
      periodeRecolte:
        periodeRecolte.length > 0
          ? periodeRecolte
          : [{ debut_mois: 6, fin_mois: 9 }],
      temperatureGerminationMin,
      temperatureGerminationMax,
      eclairageGermination,
      dureeGerminationMin,
      dureeGerminationMax,
    },
    emplacementsAdaptes,
    associationsSymbiotiques,
    resumeExtraction: `Extraction déterministe (mock) pour ${cultureNom} — ${varieteNom}. Vérifiez et ajustez les valeurs avant enregistrement.`,
  };
}

interface MockPlanContext {
  emplacements: Array<{
    id: number;
    type: string;
    tourId: number | null;
    bacId: number | null;
    label: string;
  }>;
  varietes: Array<{
    id: number;
    nom: string;
    cultureId: number;
    cultureNom: string;
    emplacementsAdaptes: Array<{
      typeEmplacement: TypeEmplacementAdapte;
      preference: number;
    }>;
  }>;
  associationsSymbiotiques: Array<{
    cultureAId: number;
    cultureBId: number;
    benefice: string | null;
  }>;
  occupationsActuelles: Array<{
    emplacementId: number;
    dateDebut: string;
    dateFin: string;
  }>;
  instructions: Array<{
    varieteId: number;
    emplacementImposeId: number | null;
    quantiteCible: number;
    dateDebut: string;
    dateFin: string;
  }>;
  instructionsTexte: string | null;
}

function periodesSeChevauchent(
  aDebut: string,
  aFin: string,
  bDebut: string,
  bFin: string,
): boolean {
  return aDebut <= bFin && bDebut <= aFin;
}

function calculerPlanOccupationHeuristique(userPrompt: string): unknown {
  const marker = "CONTEXTE_JSON:";
  const idx = userPrompt.indexOf(marker);
  const jsonPart = idx >= 0 ? userPrompt.slice(idx + marker.length).trim() : userPrompt;

  let ctx: MockPlanContext;
  try {
    ctx = JSON.parse(jsonPart) as MockPlanContext;
  } catch {
    throw new ValidationError(
      "Impossible de parser le contexte JSON du plan d'occupation dans MockAIProvider.",
    );
  }

  const emplacementsCroissance = ctx.emplacements.filter(
    (e) => e.type !== "alvéole",
  );
  const varietesById = new Map(ctx.varietes.map((v) => [v.id, v]));
  const emplacementsById = new Map(emplacementsCroissance.map((e) => [e.id, e]));

  // Suivi des périodes réservées sur les godets (capacité stricte = 1)
  const godetReservations = new Map<
    number,
    Array<{ dateDebut: string; dateFin: string }>
  >();

  for (const occ of ctx.occupationsActuelles ?? []) {
    const emp = emplacementsById.get(occ.emplacementId);
    if (emp?.type === "godet") {
      const list = godetReservations.get(emp.id) ?? [];
      list.push({ dateDebut: occ.dateDebut, dateFin: occ.dateFin });
      godetReservations.set(emp.id, list);
    }
  }

  const estGodetLibre = (
    emplacementId: number,
    dateDebut: string,
    dateFin: string,
  ): boolean => {
    const reservations = godetReservations.get(emplacementId) ?? [];
    return !reservations.some((r) =>
      periodesSeChevauchent(r.dateDebut, r.dateFin, dateDebut, dateFin),
    );
  };

  const reserverEmplacement = (
    emplacementId: number,
    dateDebut: string,
    dateFin: string,
  ): void => {
    const emp = emplacementsById.get(emplacementId);
    if (emp?.type === "godet") {
      const list = godetReservations.get(emplacementId) ?? [];
      list.push({ dateDebut, dateFin });
      godetReservations.set(emplacementId, list);
    }
  };

  // Symbioses indexées par cultureId
  const symbiosesParCulture = new Map<number, Set<number>>();
  for (const assoc of ctx.associationsSymbiotiques ?? []) {
    if (!symbiosesParCulture.has(assoc.cultureAId)) {
      symbiosesParCulture.set(assoc.cultureAId, new Set());
    }
    if (!symbiosesParCulture.has(assoc.cultureBId)) {
      symbiosesParCulture.set(assoc.cultureBId, new Set());
    }
    symbiosesParCulture.get(assoc.cultureAId)!.add(assoc.cultureBId);
    symbiosesParCulture.get(assoc.cultureBId)!.add(assoc.cultureAId);
  }

  // Suivi des tours/bacs déjà utilisés par variété & culture pour regroupement et symbiose
  const affectations: Array<{
    varieteId: number;
    emplacementId: number;
    dateDebut: string;
    dateFin: string;
    justification: string;
  }> = [];

  const toursParVariete = new Map<number, Set<number>>();
  const culturesParTour = new Map<number, Set<number>>();
  const countParEmplacement = new Map<number, number>();

  const enregistrerAffectation = (
    varieteId: number,
    cultureId: number,
    emplacementId: number,
    dateDebut: string,
    dateFin: string,
    justification: string,
  ) => {
    affectations.push({
      varieteId,
      emplacementId,
      dateDebut,
      dateFin,
      justification,
    });
    reserverEmplacement(emplacementId, dateDebut, dateFin);
    countParEmplacement.set(
      emplacementId,
      (countParEmplacement.get(emplacementId) ?? 0) + 1,
    );

    const emp = emplacementsById.get(emplacementId);
    if (emp?.tourId != null) {
      if (!toursParVariete.has(varieteId)) {
        toursParVariete.set(varieteId, new Set());
      }
      toursParVariete.get(varieteId)!.add(emp.tourId);

      if (!culturesParTour.has(emp.tourId)) {
        culturesParTour.set(emp.tourId, new Set());
      }
      culturesParTour.get(emp.tourId)!.add(cultureId);
    }
  };

  const choisirCandidatsCompatibles = (
    varieteInfo: MockPlanContext["varietes"][number],
    dateDebut: string,
    dateFin: string,
  ) => {
    const adaptes = [...varieteInfo.emplacementsAdaptes].sort(
      (a, b) => a.preference - b.preference,
    );
    const prefParType = new Map<string, number>(
      adaptes.map((a) => [a.typeEmplacement, a.preference]),
    );

    const candidats = emplacementsCroissance.filter((emp) => {
      if (adaptes.length > 0 && !prefParType.has(emp.type)) {
        return false;
      }
      if (emp.type === "godet" && !estGodetLibre(emp.id, dateDebut, dateFin)) {
        return false;
      }
      return true;
    });

    const toursMemeVariete = toursParVariete.get(varieteInfo.id) ?? new Set<number>();
    const culturesSymbiotiques =
      symbiosesParCulture.get(varieteInfo.cultureId) ?? new Set<number>();

    candidats.sort((a, b) => {
      const prefA = prefParType.get(a.type) ?? 99;
      const prefB = prefParType.get(b.type) ?? 99;
      if (prefA !== prefB) return prefA - prefB;

      // Favoriser le regroupement sur la même tour
      const groupA = a.tourId != null && toursMemeVariete.has(a.tourId) ? 0 : 1;
      const groupB = b.tourId != null && toursMemeVariete.has(b.tourId) ? 0 : 1;
      if (groupA !== groupB) return groupA - groupB;

      // Favoriser une tour accueillant une culture symbiotique
      const symA =
        a.tourId != null &&
        Array.from(culturesParTour.get(a.tourId) ?? []).some((cid) =>
          culturesSymbiotiques.has(cid),
        )
          ? 0
          : 1;
      const symB =
        b.tourId != null &&
        Array.from(culturesParTour.get(b.tourId) ?? []).some((cid) =>
          culturesSymbiotiques.has(cid),
        )
          ? 0
          : 1;
      if (symA !== symB) return symA - symB;

      // Équilibrer la charge entre seaux / zones de bac
      const loadA = countParEmplacement.get(a.id) ?? 0;
      const loadB = countParEmplacement.get(b.id) ?? 0;
      if (loadA !== loadB) return loadA - loadB;

      return a.id - b.id;
    });

    return candidats;
  };

  // 1. Traiter toutes les instructions structurées
  for (const instr of ctx.instructions ?? []) {
    const varInfo = varietesById.get(instr.varieteId);
    if (!varInfo) continue;

    let restant = Math.max(1, instr.quantiteCible);

    // Si un emplacement est imposé, tenter de l'allouer en priorité
    if (instr.emplacementImposeId != null) {
      const empImpose = emplacementsById.get(instr.emplacementImposeId);
      const typesAutorises = new Set(
        varInfo.emplacementsAdaptes.map((a) => a.typeEmplacement),
      );
      const supportOk =
        empImpose != null &&
        (typesAutorises.size === 0 ||
          typesAutorises.has(empImpose.type as TypeEmplacementAdapte));
      const libreOk =
        empImpose != null &&
        (empImpose.type !== "godet" ||
          estGodetLibre(empImpose.id, instr.dateDebut, instr.dateFin));

      if (empImpose && supportOk && libreOk) {
        enregistrerAffectation(
          varInfo.id,
          varInfo.cultureId,
          empImpose.id,
          instr.dateDebut,
          instr.dateFin,
          `Emplacement imposé respecté pour ${varInfo.nom} (${empImpose.label}).`,
        );
        restant -= 1;
      }
    }

    // Allouer le reste de la quantité cible
    while (restant > 0) {
      const candidats = choisirCandidatsCompatibles(
        varInfo,
        instr.dateDebut,
        instr.dateFin,
      );
      const choisi = candidats[0];
      if (!choisi) break;

      const raisonSymbiose =
        choisi.tourId != null &&
        Array.from(culturesParTour.get(choisi.tourId) ?? []).some((cid) =>
          symbiosesParCulture.get(varInfo.cultureId)?.has(cid),
        );
      const raisonRegroupement =
        choisi.tourId != null &&
        (toursParVariete.get(varInfo.id)?.has(choisi.tourId) ?? false);

      const details = [
        `Support adapté (${choisi.type}) pour ${varInfo.nom}`,
        raisonRegroupement ? "regroupement sur la même tour" : null,
        raisonSymbiose ? "voisinage symbiotique" : null,
      ]
        .filter(Boolean)
        .join(", ");

      enregistrerAffectation(
        varInfo.id,
        varInfo.cultureId,
        choisi.id,
        instr.dateDebut,
        instr.dateFin,
        `${details}.`,
      );
      restant -= 1;
    }
  }

  // 2. S'il n'y a aucune instruction structurée, proposer une affectation par défaut
  if ((ctx.instructions ?? []).length === 0 && ctx.varietes.length > 0) {
    const annee = new Date().getUTCFullYear();
    const dateDebut = `${annee}-04-01`;
    const dateFin = `${annee}-07-31`;
    const texteLower = (ctx.instructionsTexte ?? "").toLowerCase();

    const varietesPrioritaires = [...ctx.varietes].sort((a, b) => {
      const matchA =
        texteLower.includes(a.nom.toLowerCase()) ||
        texteLower.includes(a.cultureNom.toLowerCase())
          ? 0
          : 1;
      const matchB =
        texteLower.includes(b.nom.toLowerCase()) ||
        texteLower.includes(b.cultureNom.toLowerCase())
          ? 0
          : 1;
      return matchA - matchB || a.id - b.id;
    });

    for (const varInfo of varietesPrioritaires.slice(0, 3)) {
      const candidats = choisirCandidatsCompatibles(varInfo, dateDebut, dateFin);
      const choisi = candidats[0];
      if (!choisi) continue;
      enregistrerAffectation(
        varInfo.id,
        varInfo.cultureId,
        choisi.id,
        dateDebut,
        dateFin,
        `Proposition initiale sur support adapté (${choisi.label}) pour ${varInfo.nom}.`,
      );
    }
  }

  return {
    affectations,
    justification: `Plan d'occupation généré de façon déterministe (mock) : ${affectations.length} affectation(s) calculée(s) en respectant la compatibilité des supports, la capacité des godets (1 plant sans chevauchement), le regroupement et les symbioses.`,
  };
}

export class MockAIProvider implements AIProvider {
  readonly name = "mock";

  async generateStructured<T>(params: GenerateStructuredParams<T>): Promise<T> {
    let raw: unknown;

    if (params.schemaName === "import_reference") {
      raw = extraireImportReferenceHeuristique(params.userPrompt);
    } else if (params.schemaName === "plan_occupation") {
      raw = calculerPlanOccupationHeuristique(params.userPrompt);
    } else {
      throw new ValidationError(
        `Schéma IA non pris en charge par MockAIProvider : « ${params.schemaName} ».`,
      );
    }

    return validateStructuredOutput(
      raw,
      params.schema,
      this.name,
      params.schemaName,
    );
  }
}

// ============================================================================
// Factory getAIProvider()
// ============================================================================

export function getAIProvider(
  env: Record<string, string | undefined> = process.env,
): AIProvider {
  const configured = env.AI_PROVIDER?.trim().toLowerCase() ?? "mock";

  if (configured === "gemini") {
    const apiKey = env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return new MockAIProvider();
    }
    return new GeminiAIProvider({
      apiKey,
      model: env.GEMINI_MODEL?.trim() || undefined,
    });
  }

  if (configured === "openai") {
    const apiKey = env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      return new MockAIProvider();
    }
    return new OpenAIAIProvider({
      apiKey,
      model: env.OPENAI_MODEL?.trim() || undefined,
    });
  }

  if (configured === "ollama") {
    return new OllamaAIProvider({
      baseUrl: env.OLLAMA_BASE_URL?.trim() || undefined,
      model: env.OLLAMA_MODEL?.trim() || undefined,
    });
  }

  return new MockAIProvider();
}
