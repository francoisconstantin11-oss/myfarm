import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { createTestDb, type TestDbHandle } from "@/db";
import {
  affectationOccupation,
  associationSymbiotique,
  bac,
  culture,
  emplacement,
  emplacementAdapte,
  instructionOccupation,
  planOccupation,
  plateauSemis,
  tour,
  variete,
} from "@/db/schema";
import {
  analyserFicheFournisseur,
  confirmerImportReference,
  ImportReferenceDraftSchema,
} from "@/modules/cultures-semences/ai-import";
import {
  calculerPlanOccupationIA,
  validerContraintesAffectations,
  type ContexteValidationAffectations,
} from "@/modules/planification/ai-occupation";
import {
  extraireTexteDepuisUrl,
  GeminiAIProvider,
  getAIProvider,
  MockAIProvider,
  OllamaAIProvider,
  OpenAIAIProvider,
  URL_MAX_BYTES,
  validerUrlPublique,
  type AIProvider,
} from "@/shared/ai";
import {
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";

describe("Couche IA — Anti-SSRF (`validerUrlPublique` & `extraireTexteDepuisUrl`)", () => {
  it("accepte les URLs HTTP/HTTPS publiques valides", () => {
    expect(
      validerUrlPublique("https://www.fermedesaintemarthe.com/tomate-coeur-de-boeuf")
        .hostname,
    ).toBe("www.fermedesaintemarthe.com");
    expect(validerUrlPublique("http://example.org:80/fiche").port).toBe("");
    expect(validerUrlPublique("https://example.org:443/fiche").protocol).toBe(
      "https:",
    );
    expect(validerUrlPublique("https://93.184.216.34/graines").hostname).toBe(
      "93.184.216.34",
    );
    expect(
      validerUrlPublique("https://[2606:2800:220:1:248:1893:25c8:1946]/fiche")
        .hostname,
    ).toContain("2606:2800");
  });

  it("rejette les protocoles non HTTP(S), credentials et ports non standards", () => {
    const casInterdits = [
      "",
      "not-a-url",
      "file:///etc/passwd",
      "ftp://ftp.example.com/semences.txt",
      "javascript:alert(1)",
      "data:text/html,<h1>test</h1>",
      "https://user:secret@example.com/fiche",
      "https://example.com:8080/fiche",
      "http://example.com:6379/",
    ];

    for (const url of casInterdits) {
      expect(() => validerUrlPublique(url), `URL: ${url}`).toThrow(
        ValidationError,
      );
    }
  });

  it("rejette localhost, domaines internes (.local/.internal) et IPv4 privées/réservées", () => {
    const casInterdits = [
      "http://localhost/admin",
      "http://api.localhost/test",
      "http://serre.local/fiche",
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://intranet/fiche",
      "http://127.0.0.1/secret",
      "http://127.12.34.56/secret",
      "http://10.0.0.1/internal",
      "http://172.16.0.5/internal",
      "http://172.31.255.254/internal",
      "http://192.168.1.42/router",
      "http://169.254.169.254/latest/meta-data/",
      "http://0.0.0.0/",
      "http://100.64.0.1/",
      "http://224.0.0.1/",
    ];

    for (const url of casInterdits) {
      expect(() => validerUrlPublique(url), `URL: ${url}`).toThrow(
        ValidationError,
      );
    }
  });

  it("rejette les adresses IPv6 loopback, ULA, link-local et IPv4-mappées privées", () => {
    const casInterdits = [
      "http://[::1]/",
      "http://[::]/",
      "http://[fc00::1]/",
      "http://[fd12:3456:789a::1]/",
      "http://[fe80::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:10.0.0.5]/",
      "http://[::ffff:192.168.1.1]/",
      "http://[::ffff:169.254.169.254]/",
    ];

    for (const url of casInterdits) {
      expect(() => validerUrlPublique(url), `URL: ${url}`).toThrow(
        ValidationError,
      );
    }
  });

  it("extrait proprement le texte HTML d'une URL publique et bloque les redirections SSRF ou payloads > 2 Mo", async () => {
    const htmlFiche = `<!doctype html>
      <html lang="fr">
        <head><title>Tomate Cœur de Bœuf — Fiche Semences</title></head>
        <body>
          <script>window.tracking = true;</script>
          <article>
            <h1>Tomate Cœur de Bœuf</h1>
            <p>Culture : Tomate. Variété : Cœur de Bœuf. Semis : février à avril. Récolte : juillet à septembre.</p>
            <p>Température de germination : 20 à 25 °C. Durée de germination : 6 à 10 jours.</p>
          </article>
        </body>
      </html>`;

    const mockFetchOk: typeof fetch = async () =>
      new Response(htmlFiche, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });

    const extrait = await extraireTexteDepuisUrl(
      "https://semences.example.com/tomate-coeur-de-boeuf",
      mockFetchOk,
    );
    expect(extrait.titre).toContain("Tomate");
    expect(extrait.texte).toContain("Cœur de Bœuf");
    expect(extrait.texte).not.toContain("window.tracking");

    // Redirection vers une IP interne bloquée
    const mockFetchRedirectSsrf: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1/admin" },
      });

    await expect(
      extraireTexteDepuisUrl(
        "https://semences.example.com/redirect",
        mockFetchRedirectSsrf,
      ),
    ).rejects.toThrow(ValidationError);

    // Dépassement de la limite de 2 Mo
    const mockFetchTooLarge: typeof fetch = async () =>
      new Response("x", {
        status: 200,
        headers: { "content-length": String(URL_MAX_BYTES + 1) },
      });

    await expect(
      extraireTexteDepuisUrl(
        "https://semences.example.com/huge",
        mockFetchTooLarge,
      ),
    ).rejects.toThrow(ValidationError);
  });
});

describe("Couche IA — Factory `getAIProvider` & providers distants mockés", () => {
  it("sélectionne MockAIProvider par défaut ou en l'absence de clé API", () => {
    expect(getAIProvider({}).name).toBe("mock");
    expect(getAIProvider({ AI_PROVIDER: "mock" }).name).toBe("mock");
    expect(getAIProvider({ AI_PROVIDER: "gemini" }).name).toBe("mock");
    expect(getAIProvider({ AI_PROVIDER: "openai" }).name).toBe("mock");
    expect(
      getAIProvider({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k-test" }).name,
    ).toBe("gemini");
    expect(
      getAIProvider({ AI_PROVIDER: "openai", OPENAI_API_KEY: "sk-test" }).name,
    ).toBe("openai");
    expect(getAIProvider({ AI_PROVIDER: "ollama" }).name).toBe("ollama");
  });

  it("valide le JSON structuré renvoyé par Gemini, OpenAI et Ollama", async () => {
    const simpleSchema = z.object({ valeur: z.number().int() });

    const gemini = new GeminiAIProvider({
      apiKey: "fake",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: '```json\n{"valeur": 42}\n```' }] } },
            ],
          }),
          { status: 200 },
        ),
    });
    expect(
      await gemini.generateStructured({
        systemPrompt: "sys",
        userPrompt: "usr",
        schema: simpleSchema,
        schemaName: "test",
      }),
    ).toEqual({ valeur: 42 });

    const openai = new OpenAIAIProvider({
      apiKey: "fake",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"valeur": 7}' } }],
          }),
          { status: 200 },
        ),
    });
    expect(
      await openai.generateStructured({
        systemPrompt: "sys",
        userPrompt: "usr",
        schema: simpleSchema,
        schemaName: "test",
      }),
    ).toEqual({ valeur: 7 });

    const ollama = new OllamaAIProvider({
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            message: { content: '{"valeur": "pas-un-entier"}' },
          }),
          { status: 200 },
        ),
    });
    await expect(
      ollama.generateStructured({
        systemPrompt: "sys",
        userPrompt: "usr",
        schema: simpleSchema,
        schemaName: "test",
      }),
    ).rejects.toThrow(ValidationError);
  });
});

describe("F-PA-03 — Validation pure des contraintes dures (`validerContraintesAffectations`)", () => {
  const contexteBase: ContexteValidationAffectations = {
    emplacements: [
      { id: 1, type: "godet", label: "T1-G1" },
      { id: 2, type: "godet", label: "T1-G2" },
      { id: 3, type: "seau", label: "T1-Seau" },
      { id: 4, type: "zone de bac", label: "B1-Zone Nord" },
      { id: 5, type: "alvéole", label: "P1-A1" },
    ],
    varietes: [
      {
        id: 10,
        nom: "Tomate Cœur de Bœuf",
        cultureId: 100,
        typesEmplacementAdaptes: ["seau", "zone de bac"],
      },
      {
        id: 20,
        nom: "Basilic Grand Vert",
        cultureId: 200,
        typesEmplacementAdaptes: ["godet", "zone de bac"],
      },
    ],
  };

  it("rejette les alvéoles, supports incompatibles, périodes inversées et chevauchements de godet", () => {
    const resultat = validerContraintesAffectations(
      [
        // Valide : Basilic en godet #1 mars–mai
        {
          varieteId: 20,
          emplacementId: 1,
          dateDebut: "2026-03-01",
          dateFin: "2026-05-31",
        },
        // Chevauchement godet #1 (mai recoupe mars–mai) -> REJETÉ
        {
          varieteId: 20,
          emplacementId: 1,
          dateDebut: "2026-05-15",
          dateFin: "2026-08-31",
        },
        // Succession propre sur godet #1 (juin–août, sans chevauchement) -> VALIDE
        {
          varieteId: 20,
          emplacementId: 1,
          dateDebut: "2026-06-01",
          dateFin: "2026-08-31",
        },
        // Alvéole interdite -> REJETÉ
        {
          varieteId: 20,
          emplacementId: 5,
          dateDebut: "2026-03-01",
          dateFin: "2026-05-31",
        },
        // Tomate sur godet (support incompatible, seuls seau & zone de bac) -> REJETÉ
        {
          varieteId: 10,
          emplacementId: 2,
          dateDebut: "2026-04-01",
          dateFin: "2026-09-30",
        },
        // Période inversée -> REJETÉ
        {
          varieteId: 10,
          emplacementId: 3,
          dateDebut: "2026-09-01",
          dateFin: "2026-04-01",
        },
        // Plusieurs affectations simultanées sur zone de bac #4 -> VALIDES
        {
          varieteId: 10,
          emplacementId: 4,
          dateDebut: "2026-04-01",
          dateFin: "2026-09-30",
        },
        {
          varieteId: 20,
          emplacementId: 4,
          dateDebut: "2026-04-01",
          dateFin: "2026-09-30",
        },
      ],
      contexteBase,
    );

    expect(resultat.valides).toHaveLength(4);
    expect(resultat.rejetees.map((r) => r.code)).toEqual([
      "CHEVAUCHEMENT_GODET",
      "ALVEOLE_INTERDITE",
      "SUPPORT_INCOMPATIBLE",
      "PERIODE_INVALIDE",
    ]);
    expect(resultat.avertissements).toHaveLength(4);
  });

  it("détecte également un chevauchement avec une occupation existante sur godet", () => {
    const resultat = validerContraintesAffectations(
      [
        {
          varieteId: 20,
          emplacementId: 1,
          dateDebut: "2026-04-10",
          dateFin: "2026-06-30",
        },
      ],
      {
        ...contexteBase,
        occupationsExistantes: [
          {
            emplacementId: 1,
            dateDebut: "2026-02-01",
            dateFin: "2026-04-20",
          },
        ],
      },
    );

    expect(resultat.valides).toHaveLength(0);
    expect(resultat.rejetees[0]?.code).toBe("CHEVAUCHEMENT_GODET");
  });
});

describe("Workflows IA intégrés en base SQLite :memory: (F-CS-06 & F-PA-03)", () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  it("F-CS-06 : analyserFicheFournisseur retourne un brouillon validé sans RIEN écrire en base, puis confirmerImportReference persiste en transaction", async () => {
    const texteFiche = `
      Culture : Tomate
      Variété : Noire de Crimée
      Période de semis : février à avril
      Période de récolte : juillet à septembre
      Température de germination : 20 à 25 °C à la lumière
      Durée de germination : 6 à 10 jours
      Supports recommandés : seau ou zone de bac
      Bonnes associations : basilic et souci
    `;

    const mockProvider = new MockAIProvider();
    const analyse = await analyserFicheFournisseur(
      { texte: texteFiche },
      mockProvider,
    );

    expect(analyse.providerUsed).toBe("mock");
    expect(analyse.source.type).toBe("texte");
    expect(analyse.brouillon.culture.nom).toBe("Tomate");
    expect(analyse.brouillon.culture.uniteRecolte).toBe("kg");
    expect(analyse.brouillon.variete.nom).toBe("Noire de Crimée");
    expect(analyse.brouillon.variete.periodeSemis).toEqual([
      { debut_mois: 2, fin_mois: 4 },
    ]);
    expect(analyse.brouillon.variete.periodeRecolte).toEqual([
      { debut_mois: 7, fin_mois: 9 },
    ]);
    expect(analyse.brouillon.variete.temperatureGerminationMin).toBe(20);
    expect(analyse.brouillon.variete.temperatureGerminationMax).toBe(25);
    expect(analyse.brouillon.variete.dureeGerminationMin).toBe(6);
    expect(analyse.brouillon.variete.dureeGerminationMax).toBe(10);
    expect(analyse.brouillon.variete.eclairageGermination).toBe(true);
    expect(analyse.brouillon.emplacementsAdaptes.map((e) => e.typeEmplacement)).toEqual([
      "seau",
      "zone de bac",
    ]);
    expect(
      analyse.brouillon.associationsSymbiotiques.map((a) => a.cultureAssociee),
    ).toContain("Basilic");

    // GARANTIE STRICTE : zéro écriture en base avant confirmation humaine
    expect(handle.db.select().from(culture).all()).toHaveLength(0);
    expect(handle.db.select().from(variete).all()).toHaveLength(0);
    expect(handle.db.select().from(emplacementAdapte).all()).toHaveLength(0);
    expect(handle.db.select().from(associationSymbiotique).all()).toHaveLength(0);

    // L'utilisateur ajuste le brouillon puis confirme
    const brouillonEdite = {
      ...analyse.brouillon,
      variete: {
        ...analyse.brouillon.variete,
        dureeGerminationMax: 12,
      },
    };

    const confirmation = confirmerImportReference(handle.db, brouillonEdite);

    expect(confirmation.cultureCreee).toBe(true);
    expect(confirmation.varieteCreee).toBe(true);
    expect(confirmation.variete.dureeGerminationMax).toBe(12);
    expect(confirmation.emplacementsAdaptes).toHaveLength(2);
    expect(confirmation.associationsSymbiotiques.length).toBeGreaterThanOrEqual(1);
    expect(confirmation.culturesAssocieesCreees.length).toBeGreaterThanOrEqual(1);

    // Vérification en base
    expect(handle.db.select().from(variete).all()).toHaveLength(1);
    expect(handle.db.select().from(emplacementAdapte).all()).toHaveLength(2);
    expect(
      handle.db.select().from(associationSymbiotique).all().length,
    ).toBeGreaterThanOrEqual(1);

    // Une re-confirmation met à jour sans dupliquer
    const reconfirmation = confirmerImportReference(handle.db, {
      ...brouillonEdite,
      variete: {
        ...brouillonEdite.variete,
        temperatureGerminationMin: 19,
      },
    });
    expect(reconfirmation.cultureCreee).toBe(false);
    expect(reconfirmation.varieteCreee).toBe(false);
    expect(reconfirmation.variete.temperatureGerminationMin).toBe(19);
    expect(handle.db.select().from(variete).all()).toHaveLength(1);
  });

  it("F-CS-06 : rejette un brouillon contenant une alvéole ou des températures incohérentes", () => {
    const parseInvalide = ImportReferenceDraftSchema.safeParse({
      culture: { nom: "Basilic", uniteRecolte: "g" },
      variete: {
        nom: "Grand Vert",
        periodeSemis: [{ debut_mois: 3, fin_mois: 6 }],
        periodeRecolte: [{ debut_mois: 5, fin_mois: 10 }],
        temperatureGerminationMin: 28,
        temperatureGerminationMax: 18,
      },
      emplacementsAdaptes: [{ typeEmplacement: "alvéole", preference: 1 }],
      associationsSymbiotiques: [],
      resumeExtraction: "Test invalide",
    });

    expect(parseInvalide.success).toBe(false);
  });

  it("F-PA-03 : calculerPlanOccupationIA génère des affectations respectant instructions & contraintes et conserve le statut « en attente »", async () => {
    // Préparer la structure minimale de serre
    const t1 = handle.db.insert(tour).values({ numero: "T1" }).returning().get();
    const b1 = handle.db.insert(bac).values({ numero: "B1" }).returning().get();
    const p1 = handle.db
      .insert(plateauSemis)
      .values({ numero: "P1" })
      .returning()
      .get();

    const g1 = handle.db
      .insert(emplacement)
      .values({ type: "godet", tourId: t1.id, position: 1 })
      .returning()
      .get();
    const g2 = handle.db
      .insert(emplacement)
      .values({ type: "godet", tourId: t1.id, position: 2 })
      .returning()
      .get();
    const s1 = handle.db
      .insert(emplacement)
      .values({ type: "seau", tourId: t1.id, position: 1 })
      .returning()
      .get();
    const z1 = handle.db
      .insert(emplacement)
      .values({ type: "zone de bac", bacId: b1.id, nom: "Zone Nord", ordre: 1 })
      .returning()
      .get();
    // Alvéole présente en DB mais jamais affectable
    handle.db
      .insert(emplacement)
      .values({ type: "alvéole", plateauId: p1.id, position: 1 })
      .run();

    // Cultures, emplacements adaptés, variétés et symbiose
    const cTomate = handle.db
      .insert(culture)
      .values({ nom: "Tomate", uniteRecolte: "kg" })
      .returning()
      .get();
    const cBasilic = handle.db
      .insert(culture)
      .values({ nom: "Basilic", uniteRecolte: "g" })
      .returning()
      .get();

    handle.db
      .insert(emplacementAdapte)
      .values([
        { cultureId: cTomate.id, typeEmplacement: "seau", preference: 1 },
        { cultureId: cTomate.id, typeEmplacement: "zone de bac", preference: 2 },
        { cultureId: cBasilic.id, typeEmplacement: "godet", preference: 1 },
        { cultureId: cBasilic.id, typeEmplacement: "zone de bac", preference: 2 },
      ])
      .run();

    handle.db
      .insert(associationSymbiotique)
      .values({
        cultureAId: cTomate.id,
        cultureBId: cBasilic.id,
        benefice: "Le basilic protège la tomate des nuisibles.",
      })
      .run();

    const vTomate = handle.db
      .insert(variete)
      .values({ nom: "Cœur de Bœuf", cultureId: cTomate.id })
      .returning()
      .get();
    const vBasilic = handle.db
      .insert(variete)
      .values({ nom: "Grand Vert", cultureId: cBasilic.id })
      .returning()
      .get();

    // Créer un plan d'occupation « en attente » avec 2 instructions structurées
    const plan = handle.db
      .insert(planOccupation)
      .values({
        dateCreation: "2026-02-15",
        instructionsTexte: "Associer tomate et basilic sur la tour T1.",
        statutValidation: "en attente",
      })
      .returning()
      .get();

    handle.db
      .insert(instructionOccupation)
      .values([
        {
          planOccupationId: plan.id,
          varieteId: vTomate.id,
          emplacementImposeId: s1.id,
          quantiteCible: 1,
          dateDebut: "2026-04-01",
          dateFin: "2026-09-30",
        },
        {
          planOccupationId: plan.id,
          varieteId: vBasilic.id,
          emplacementImposeId: null,
          quantiteCible: 2,
          dateDebut: "2026-04-15",
          dateFin: "2026-09-15",
        },
      ])
      .run();

    const resultat = await calculerPlanOccupationIA(
      handle.db,
      plan.id,
      new MockAIProvider(),
    );

    expect(resultat.planId).toBe(plan.id);
    expect(resultat.statutValidation).toBe("en attente");
    expect(resultat.providerUsed).toBe("mock");
    expect(resultat.avertissements).toHaveLength(0);
    expect(resultat.affectations).toHaveLength(3);

    // La tomate est bien sur le seau imposé
    const affTomate = resultat.affectations.find(
      (a) => a.varieteId === vTomate.id,
    );
    expect(affTomate?.emplacementId).toBe(s1.id);

    // Les 2 plants de basilic sont sur 2 godets distincts (g1 et g2, aucun chevauchement)
    const affBasilics = resultat.affectations.filter(
      (a) => a.varieteId === vBasilic.id,
    );
    expect(affBasilics).toHaveLength(2);
    expect(new Set(affBasilics.map((a) => a.emplacementId))).toEqual(
      new Set([g1.id, g2.id]),
    );
    expect(z1.id).toBeGreaterThan(0);

    // Le statut en base reste impérativement « en attente » (validation humaine obligatoire)
    const planEnBase = handle.db
      .select()
      .from(planOccupation)
      .where(eq(planOccupation.id, plan.id))
      .get();
    expect(planEnBase?.statutValidation).toBe("en attente");
    expect(planEnBase?.dateValidation).toBeNull();
    expect(
      handle.db
        .select()
        .from(affectationOccupation)
        .where(eq(affectationOccupation.planOccupationId, plan.id))
        .all(),
    ).toHaveLength(3);
  });

  it("F-PA-03 : filtre les violations post-LLM, rejette un plan sans affectation valide et bloque un plan déjà validé", async () => {
    const t1 = handle.db.insert(tour).values({ numero: "T1" }).returning().get();
    const p1 = handle.db
      .insert(plateauSemis)
      .values({ numero: "P1" })
      .returning()
      .get();

    const g1 = handle.db
      .insert(emplacement)
      .values({ type: "godet", tourId: t1.id, position: 1 })
      .returning()
      .get();
    const alv1 = handle.db
      .insert(emplacement)
      .values({ type: "alvéole", plateauId: p1.id, position: 1 })
      .returning()
      .get();

    const cBasilic = handle.db
      .insert(culture)
      .values({ nom: "Basilic", uniteRecolte: "g" })
      .returning()
      .get();
    handle.db
      .insert(emplacementAdapte)
      .values({ cultureId: cBasilic.id, typeEmplacement: "godet", preference: 1 })
      .run();
    const vBasilic = handle.db
      .insert(variete)
      .values({ nom: "Genovese", cultureId: cBasilic.id })
      .returning()
      .get();

    const plan = handle.db
      .insert(planOccupation)
      .values({
        dateCreation: "2026-03-01",
        statutValidation: "en attente",
      })
      .returning()
      .get();

    // Provider malveillant/hallucinant : 1 valide + 1 alvéole + 1 chevauchement godet
    const faultyProvider: AIProvider = {
      name: "faulty-mock",
      async generateStructured(params) {
        return params.schema.parse({
          affectations: [
            {
              varieteId: vBasilic.id,
              emplacementId: g1.id,
              dateDebut: "2026-04-01",
              dateFin: "2026-07-01",
              justification: "Valide",
            },
            {
              varieteId: vBasilic.id,
              emplacementId: alv1.id,
              dateDebut: "2026-04-01",
              dateFin: "2026-07-01",
              justification: "Alvéole invalide",
            },
            {
              varieteId: vBasilic.id,
              emplacementId: g1.id,
              dateDebut: "2026-05-01",
              dateFin: "2026-08-01",
              justification: "Chevauchement godet",
            },
          ],
          justification: "Test filtrage post-LLM",
        });
      },
    };

    const res = await calculerPlanOccupationIA(
      handle.db,
      plan.id,
      faultyProvider,
    );
    expect(res.affectations).toHaveLength(1);
    expect(res.avertissements).toHaveLength(2);

    // Provider renvoyant uniquement une affectation invalide -> ValidationError
    const allInvalidProvider: AIProvider = {
      name: "invalid-mock",
      async generateStructured(params) {
        return params.schema.parse({
          affectations: [
            {
              varieteId: vBasilic.id,
              emplacementId: alv1.id,
              dateDebut: "2026-04-01",
              dateFin: "2026-07-01",
            },
          ],
          justification: "Tout invalide",
        });
      },
    };

    await expect(
      calculerPlanOccupationIA(handle.db, plan.id, allInvalidProvider),
    ).rejects.toThrow(ValidationError);

    // Plan inexistant -> NotFoundError
    await expect(
      calculerPlanOccupationIA(handle.db, 999999, new MockAIProvider()),
    ).rejects.toThrow(NotFoundError);

    // Plan déjà validé -> InvalidTransitionError
    handle.db
      .update(planOccupation)
      .set({ statutValidation: "validé", dateValidation: "2026-03-02" })
      .where(eq(planOccupation.id, plan.id))
      .run();

    await expect(
      calculerPlanOccupationIA(handle.db, plan.id, new MockAIProvider()),
    ).rejects.toThrow(InvalidTransitionError);
  });
});
