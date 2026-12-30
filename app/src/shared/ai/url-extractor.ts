import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import { AppError, ValidationError } from "@/shared/errors";

export const URL_FETCH_TIMEOUT_MS = 10_000;
export const URL_MAX_BYTES = 2 * 1024 * 1024; // 2 Mo
export const URL_MAX_REDIRECTS = 5;
export const URL_MAX_EXTRACTED_CHARS = 12_000;

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const ALLOWED_PORTS = new Set(["", "80", "443"]);

const BLOCKED_EXACT_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "instance-data",
]);

const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".localdomain",
  ".home.arpa",
];

function parseIpv4Octets(hostname: string): [number, number, number, number] | null {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
    return null;
  }
  const parts = hostname.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return [parts[0]!, parts[1]!, parts[2]!, parts[3]!];
}

function isPrivateOrReservedIpv4(octets: [number, number, number, number]): boolean {
  const [a, b, c] = octets;

  // 0.0.0.0/8 — réseau courant
  if (a === 0) return true;
  // 10.0.0.0/8 — privé RFC 1918
  if (a === 10) return true;
  // 100.64.0.0/10 — CGNAT RFC 6598
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 — loopback
  if (a === 127) return true;
  // 169.254.0.0/16 — link-local / métadonnées cloud
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 — privé RFC 1918
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 — IETF protocol assignments
  if (a === 192 && b === 0 && c === 0) return true;
  // 192.0.2.0/24 — TEST-NET-1
  if (a === 192 && b === 0 && c === 2) return true;
  // 192.168.0.0/16 — privé RFC 1918
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 — benchmarking
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 198.51.100.0/24 — TEST-NET-2
  if (a === 198 && b === 51 && c === 100) return true;
  // 203.0.113.0/24 — TEST-NET-3
  if (a === 203 && b === 0 && c === 113) return true;
  // 224.0.0.0/4 (multicast) et 240.0.0.0/4 (réservé / broadcast)
  if (a >= 224) return true;

  return false;
}

function parseIpv6Groups(raw: string): number[] | null {
  // Retirer éventuel identifiant de zone (%eth0)
  const withoutZone = raw.split("%")[0] ?? raw;
  if (!withoutZone.includes(":")) {
    return null;
  }

  let normalized = withoutZone.toLowerCase();

  // Gérer les adresses IPv4 imbriquées en fin d'IPv6 (ex. ::ffff:127.0.0.1)
  const lastColon = normalized.lastIndexOf(":");
  const tail = normalized.slice(lastColon + 1);
  if (tail.includes(".")) {
    const octets = parseIpv4Octets(tail);
    if (!octets) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonParts = normalized.split("::");
  if (doubleColonParts.length > 2) {
    return null;
  }

  const parseSegment = (segment: string): number[] | null => {
    if (segment === "") return [];
    const tokens = segment.split(":");
    const values: number[] = [];
    for (const token of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
      values.push(parseInt(token, 16));
    }
    return values;
  };

  if (doubleColonParts.length === 1) {
    const groups = parseSegment(doubleColonParts[0]!);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = parseSegment(doubleColonParts[0]!);
  const right = parseSegment(doubleColonParts[1]!);
  if (!left || !right) return null;

  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;

  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function isPrivateOrReservedIpv6(groups: number[]): boolean {
  const g0 = groups[0] ?? 0;
  const g1 = groups[1] ?? 0;
  const g2 = groups[2] ?? 0;
  const g3 = groups[3] ?? 0;
  const g4 = groups[4] ?? 0;
  const g5 = groups[5] ?? 0;
  const g6 = groups[6] ?? 0;
  const g7 = groups[7] ?? 0;

  const allZeroPrefix6 =
    g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0;

  // :: (non spécifiée) et ::1 (loopback)
  if (allZeroPrefix6 && g6 === 0 && (g7 === 0 || g7 === 1)) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    const mappedIpv4: [number, number, number, number] = [
      (g6 >> 8) & 0xff,
      g6 & 0xff,
      (g7 >> 8) & 0xff,
      g7 & 0xff,
    ];
    return isPrivateOrReservedIpv4(mappedIpv4);
  }

  // 64:ff9b::/96 (NAT64)
  if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    const embeddedIpv4: [number, number, number, number] = [
      (g6 >> 8) & 0xff,
      g6 & 0xff,
      (g7 >> 8) & 0xff,
      g7 & 0xff,
    ];
    return isPrivateOrReservedIpv4(embeddedIpv4);
  }

  // fc00::/7 — Unique Local Address (ULA)
  if ((g0 & 0xfe00) === 0xfc00) {
    return true;
  }

  // fe80::/10 — Link-Local
  if ((g0 & 0xffc0) === 0xfe80) {
    return true;
  }

  // fec0::/10 — Site-Local (obsolète)
  if ((g0 & 0xffc0) === 0xfec0) {
    return true;
  }

  // ff00::/8 — Multicast
  if ((g0 & 0xff00) === 0xff00) {
    return true;
  }

  // 2001:db8::/32 — Documentation
  if (g0 === 0x2001 && g1 === 0x0db8) {
    return true;
  }

  return false;
}

/**
 * Valide qu'une URL pointe vers une ressource HTTP(S) publique et non vers
 * un réseau interne, loopback ou service de métadonnées (protection anti-SSRF).
 */
export function validerUrlPublique(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new ValidationError("L'URL fournie est vide.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ValidationError(`URL invalide : « ${rawUrl} ».`);
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new ValidationError(
      `Protocole d'URL non autorisé (${parsed.protocol}) : seuls http:// et https:// sont acceptés.`,
    );
  }

  if (parsed.username || parsed.password) {
    throw new ValidationError(
      "Les identifiants intégrés dans l'URL ne sont pas autorisés.",
    );
  }

  if (!ALLOWED_PORTS.has(parsed.port)) {
    throw new ValidationError(
      `Port réseau non autorisé (${parsed.port}) : seuls les ports HTTP/HTTPS standards (80, 443) sont acceptés.`,
    );
  }

  const rawHostname = parsed.hostname.toLowerCase();
  const isBracketedIpv6 = rawHostname.startsWith("[") && rawHostname.endsWith("]");
  const hostname = (
    isBracketedIpv6 ? rawHostname.slice(1, -1) : rawHostname
  ).replace(/\.+$/, "");

  if (!hostname) {
    throw new ValidationError("Nom d'hôte manquant dans l'URL.");
  }

  if (
    BLOCKED_EXACT_HOSTNAMES.has(hostname) ||
    BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new ValidationError(
      `Accès refusé à l'hôte interne ou local « ${hostname} » (protection anti-SSRF).`,
    );
  }

  if (isBracketedIpv6 || hostname.includes(":")) {
    const groups = parseIpv6Groups(hostname);
    if (!groups || isPrivateOrReservedIpv6(groups)) {
      throw new ValidationError(
        `Adresse IPv6 privée ou réservée interdite : « ${hostname} » (protection anti-SSRF).`,
      );
    }
    return parsed;
  }

  const ipv4 = parseIpv4Octets(hostname);
  if (ipv4) {
    if (isPrivateOrReservedIpv4(ipv4)) {
      throw new ValidationError(
        `Adresse IPv4 privée ou réservée interdite : « ${hostname} » (protection anti-SSRF).`,
      );
    }
    return parsed;
  }

  // Refuser les noms d'hôtes sans TLD (ex. http://redis/, http://intranet/)
  if (!hostname.includes(".")) {
    throw new ValidationError(
      `Hôte sans domaine public complet interdit : « ${hostname} » (protection anti-SSRF).`,
    );
  }

  return parsed;
}

async function lireCorpsAvecLimite(
  response: Response,
  maxBytes: number,
): Promise<string> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new ValidationError(
        `La page dépasse la taille maximale autorisée (${Math.round(maxBytes / (1024 * 1024))} Mo).`,
      );
    }
  }

  if (!response.body) {
    const text = await response.text();
    const byteLen = Buffer.byteLength(text, "utf8");
    if (byteLen > maxBytes) {
      throw new ValidationError(
        `La page dépasse la taille maximale autorisée (${Math.round(maxBytes / (1024 * 1024))} Mo).`,
      );
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new ValidationError(
            `La page dépasse la taille maximale autorisée (${Math.round(maxBytes / (1024 * 1024))} Mo).`,
          );
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
}

function normaliserTexte(texte: string, maxChars: number): string {
  const cleaned = texte
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxChars).trimEnd()}…`;
}

export interface ResultatExtractionUrl {
  titre: string;
  texte: string;
}

/**
 * Télécharge et nettoie le texte principal d'une page web publique (fiche fournisseur)
 * avec protection anti-SSRF, suivi contrôlé des redirections, timeout 10 s et limite 2 Mo.
 */
export async function extraireTexteDepuisUrl(
  rawUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ResultatExtractionUrl> {
  let currentUrl = validerUrlPublique(rawUrl);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, URL_FETCH_TIMEOUT_MS);

  try {
    let response: Response | null = null;

    for (let redirectCount = 0; redirectCount <= URL_MAX_REDIRECTS; redirectCount++) {
      try {
        response = await fetchImpl(currentUrl.toString(), {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
            "User-Agent": "SerreAquaponiqueMyFarm/1.0 (+https://localhost.invalid)",
          },
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          throw new AppError(
            "Le téléchargement de la fiche a expiré (délai maximal de 10 secondes dépassé).",
            "DELAI_DEPASSE",
            504,
          );
        }
        throw new AppError(
          `Impossible de contacter l'URL fournie : ${err instanceof Error ? err.message : "erreur réseau"}`,
          "ERREUR_TELECHARGEMENT",
          502,
        );
      }

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get("location")
      ) {
        if (redirectCount === URL_MAX_REDIRECTS) {
          throw new ValidationError("Trop de redirections HTTP suivies pour cette URL.");
        }
        const nextRaw = new URL(
          response.headers.get("location")!,
          currentUrl,
        ).toString();
        currentUrl = validerUrlPublique(nextRaw);
        continue;
      }

      break;
    }

    if (!response) {
      throw new AppError(
        "Aucune réponse reçue lors du téléchargement de la fiche.",
        "ERREUR_TELECHARGEMENT",
        502,
      );
    }

    if (!response.ok) {
      throw new ValidationError(
        `Échec du téléchargement de la fiche fournisseur (HTTP ${response.status}).`,
      );
    }

    const html = await lireCorpsAvecLimite(response, URL_MAX_BYTES);

    const dom = new JSDOM(html, { url: currentUrl.toString() });
    try {
      const document = dom.window.document;
      const titleFallback = document.title?.trim() || currentUrl.hostname;

      // Readability sur un clone pour conserver le DOM intact en cas de fallback
      const clonedDoc = document.cloneNode(true) as Document;
      const parsedArticle = new Readability(clonedDoc).parse();

      const readabilityText = parsedArticle?.textContent
        ? normaliserTexte(parsedArticle.textContent, URL_MAX_EXTRACTED_CHARS)
        : "";

      if (readabilityText.length >= 40) {
        return {
          titre: parsedArticle?.title?.trim() || titleFallback,
          texte: readabilityText,
        };
      }

      // Fallback : nettoyage des balises non textuelles puis textContent
      for (const node of document.querySelectorAll(
        "script, style, noscript, svg, template",
      )) {
        node.remove();
      }
      const fallbackText = normaliserTexte(
        document.body?.textContent ?? document.documentElement?.textContent ?? "",
        URL_MAX_EXTRACTED_CHARS,
      );

      if (!fallbackText) {
        throw new ValidationError(
          "Impossible d'extraire du texte exploitable depuis cette URL.",
        );
      }

      return {
        titre: parsedArticle?.title?.trim() || titleFallback,
        texte: fallbackText,
      };
    } finally {
      dom.window.close();
    }
  } finally {
    clearTimeout(timeoutId);
  }
}
