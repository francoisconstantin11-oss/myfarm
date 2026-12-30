use std::net::{Ipv4Addr, Ipv6Addr};
use std::time::Duration;
use regex::Regex;
use scraper::{Html, Selector};
use url::{Host, Url};

use crate::error::{AppError, AppResult};

pub const URL_FETCH_TIMEOUT_MS: u64 = 10_000;
pub const URL_MAX_BYTES: usize = 2 * 1024 * 1024;
pub const URL_MAX_REDIRECTS: usize = 5;
pub const URL_MAX_EXTRACTED_CHARS: usize = 12_000;

const BLOCKED_EXACT_HOSTNAMES: &[&str] = &[
    "localhost",
    "localhost.localdomain",
    "ip6-localhost",
    "ip6-loopback",
    "metadata",
    "metadata.google.internal",
    "instance-data",
];

const BLOCKED_SUFFIXES: &[&str] = &[
    ".localhost",
    ".local",
    ".internal",
    ".localdomain",
    ".home.arpa",
];

fn is_private_or_reserved_ipv4(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    if a == 0 || a == 10 || a == 127 || a >= 224 {
        return true;
    }
    if a == 100 && (64..=127).contains(&b) {
        return true;
    }
    if a == 169 && b == 254 {
        return true;
    }
    if a == 172 && (16..=31).contains(&b) {
        return true;
    }
    if a == 192 && b == 0 && (c == 0 || c == 2) {
        return true;
    }
    if a == 192 && b == 168 {
        return true;
    }
    if a == 198 && (b == 18 || b == 19) {
        return true;
    }
    if a == 198 && b == 51 && c == 100 {
        return true;
    }
    if a == 203 && b == 0 && c == 113 {
        return true;
    }
    false
}

fn is_private_or_reserved_ipv6(ip: Ipv6Addr) -> bool {
    let seg = ip.segments();
    if ip.is_unspecified() || ip.is_loopback() || ip.is_multicast() {
        return true;
    }
    if let Some(mapped) = ip.to_ipv4_mapped() {
        return is_private_or_reserved_ipv4(mapped);
    }
    // 64:ff9b::/96 (NAT64)
    if seg[0] == 0x0064 && seg[1] == 0xff9b && seg[2] == 0 && seg[3] == 0 && seg[4] == 0 && seg[5] == 0 {
        let embedded = Ipv4Addr::new(
            (seg[6] >> 8) as u8,
            (seg[6] & 0xff) as u8,
            (seg[7] >> 8) as u8,
            (seg[7] & 0xff) as u8,
        );
        return is_private_or_reserved_ipv4(embedded);
    }
    // fc00::/7 (ULA)
    if (seg[0] & 0xfe00) == 0xfc00 {
        return true;
    }
    // fe80::/10 (Link-Local) & fec0::/10 (Site-Local)
    if (seg[0] & 0xffc0) == 0xfe80 || (seg[0] & 0xffc0) == 0xfec0 {
        return true;
    }
    // 2001:db8::/32 (Documentation)
    if seg[0] == 0x2001 && seg[1] == 0x0db8 {
        return true;
    }
    false
}

pub fn valider_url_publique(raw_url: &str) -> AppResult<Url> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return Err(AppError::validation("L'URL fournie est vide."));
    }

    let parsed = Url::parse(trimmed)
        .map_err(|_| AppError::validation(format!("URL invalide : « {raw_url} ».")))?;

    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err(AppError::validation(format!(
            "Protocole d'URL non autorisé ({}:) : seuls http:// et https:// sont acceptés.",
            parsed.scheme()
        )));
    }

    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(AppError::validation(
            "Les identifiants intégrés dans l'URL ne sont pas autorisés.",
        ));
    }

    if let Some(port) = parsed.port() {
        if port != 80 && port != 443 {
            return Err(AppError::validation(format!(
                "Port réseau non autorisé ({port}) : seuls les ports HTTP/HTTPS standards (80, 443) sont acceptés."
            )));
        }
    }

    let host = parsed
        .host()
        .ok_or_else(|| AppError::validation("Nom d'hôte manquant dans l'URL."))?;

    match host {
        Host::Ipv4(ip) => {
            if is_private_or_reserved_ipv4(ip) {
                return Err(AppError::validation(format!(
                    "Adresse IPv4 privée ou réservée interdite : « {ip} » (protection anti-SSRF)."
                )));
            }
        }
        Host::Ipv6(ip) => {
            if is_private_or_reserved_ipv6(ip) {
                return Err(AppError::validation(format!(
                    "Adresse IPv6 privée ou réservée interdite : « {ip} » (protection anti-SSRF)."
                )));
            }
        }
        Host::Domain(dom) => {
            let hostname = dom.to_lowercase().trim_end_matches('.').to_string();
            if hostname.is_empty() {
                return Err(AppError::validation("Nom d'hôte manquant dans l'URL."));
            }
            if BLOCKED_EXACT_HOSTNAMES.contains(&hostname.as_str())
                || BLOCKED_SUFFIXES.iter().any(|s| hostname.ends_with(s))
            {
                return Err(AppError::validation(format!(
                    "Accès refusé à l'hôte interne ou local « {hostname} » (protection anti-SSRF)."
                )));
            }
            if !hostname.contains('.') {
                return Err(AppError::validation(format!(
                    "Hôte sans domaine public complet interdit : « {hostname} » (protection anti-SSRF)."
                )));
            }
        }
    }

    Ok(parsed)
}

pub struct ResultatExtractionUrl {
    pub titre: String,
    pub texte: String,
}

fn normaliser_texte_extrait(texte: &str, max_chars: usize) -> String {
    let ws_re = Regex::new(r"[ \t\x0c\x0b]+").unwrap();
    let nl_re = Regex::new(r"\n{3,}").unwrap();
    let s = texte.replace("\r\n", "\n").replace('\r', "\n");
    let s = ws_re.replace_all(&s, " ");
    let s = nl_re.replace_all(&s, "\n\n");
    let cleaned = s.trim();

    if cleaned.chars().count() <= max_chars {
        cleaned.to_string()
    } else {
        let truncated: String = cleaned.chars().take(max_chars).collect();
        format!("{}…", truncated.trim_end())
    }
}

pub async fn extraire_texte_depuis_url(raw_url: &str) -> AppResult<ResultatExtractionUrl> {
    let mut current_url = valider_url_publique(raw_url)?;

    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_millis(URL_FETCH_TIMEOUT_MS))
        .user_agent("SerreAquaponiqueMyFarm/1.0 (+https://localhost.invalid)")
        .build()
        .map_err(|e| AppError::internal(format!("Impossible de créer le client HTTP : {e}")))?;

    let mut response = None;
    for redirect_count in 0..=URL_MAX_REDIRECTS {
        let resp = client
            .get(current_url.as_str())
            .header("Accept", "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5")
            .send()
            .await
            .map_err(|e| {
                if e.is_timeout() {
                    AppError::timeout(
                        "Le téléchargement de la fiche a expiré (délai maximal de 10 secondes dépassé).",
                    )
                } else {
                    AppError::download(format!(
                        "Impossible de contacter l'URL fournie : {e}"
                    ))
                }
            })?;

        if resp.status().is_redirection() {
            if let Some(loc) = resp.headers().get("location").and_then(|v| v.to_str().ok()) {
                if redirect_count == URL_MAX_REDIRECTS {
                    return Err(AppError::validation(
                        "Trop de redirections HTTP suivies pour cette URL.",
                    ));
                }
                let next = current_url
                    .join(loc)
                    .map_err(|_| AppError::validation("URL de redirection invalide."))?;
                current_url = valider_url_publique(next.as_str())?;
                continue;
            }
        }
        response = Some(resp);
        break;
    }

    let resp = response.ok_or_else(|| {
        AppError::download("Aucune réponse reçue lors du téléchargement de la fiche.")
    })?;

    if !resp.status().is_success() {
        return Err(AppError::validation(format!(
            "Échec du téléchargement de la fiche fournisseur (HTTP {}).",
            resp.status().as_u16()
        )));
    }

    if let Some(len) = resp.content_length() {
        if len as usize > URL_MAX_BYTES {
            return Err(AppError::validation(
                "La page dépasse la taille maximale autorisée (2 Mo).",
            ));
        }
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| AppError::download(format!("Erreur de lecture de la page : {e}")))?;
    if bytes.len() > URL_MAX_BYTES {
        return Err(AppError::validation(
            "La page dépasse la taille maximale autorisée (2 Mo).",
        ));
    }

    let html = String::from_utf8_lossy(&bytes).to_string();
    let doc = Html::parse_document(&html);

    let title_sel = Selector::parse("title").unwrap();
    let titre = doc
        .select(&title_sel)
        .next()
        .map(|el| el.text().collect::<String>().trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| current_url.host_str().unwrap_or("").to_string());

    // Prefer main / article content if substantial, else body text skipping script/style/noscript/svg/template
    let extract_from_selector = |sel_str: &str| -> String {
        let Ok(sel) = Selector::parse(sel_str) else { return String::new() };
        let mut out = String::new();
        for el in doc.select(&sel) {
            for desc in el.descendants() {
                if let Some(text) = desc.value().as_text() {
                    let mut skip = false;
                    let mut cur = desc.parent();
                    while let Some(p) = cur {
                        if let Some(pe) = p.value().as_element() {
                            if matches!(pe.name(), "script" | "style" | "noscript" | "svg" | "template") {
                                skip = true;
                                break;
                            }
                        }
                        cur = p.parent();
                    }
                    if !skip {
                        out.push_str(text);
                        out.push(' ');
                    }
                }
            }
        }
        normaliser_texte_extrait(&out, URL_MAX_EXTRACTED_CHARS)
    };

    let main_text = extract_from_selector("article, main");
    let texte = if main_text.chars().count() >= 40 {
        main_text
    } else {
        extract_from_selector("body")
    };

    if texte.is_empty() {
        return Err(AppError::validation(
            "Impossible d'extraire du texte exploitable depuis cette URL.",
        ));
    }

    Ok(ResultatExtractionUrl { titre, texte })
}
