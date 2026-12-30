use std::collections::{HashMap, HashSet};
use chrono::{Datelike, Utc};
use regex::Regex;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::error::{AppError, AppResult};
use crate::shared::enums::PlageDeMois;

struct KnownCulture {
    keywords: &'static [&'static str],
    nom: &'static str,
    unite_recolte: &'static str,
    supports: &'static [&'static str],
}

const KNOWN_CULTURES: &[KnownCulture] = &[
    KnownCulture { keywords: &["tomate cerise", "tomates cerises", "cerise"], nom: "Tomate cerise", unite_recolte: "g", supports: &["seau", "zone de bac", "godet"] },
    KnownCulture { keywords: &["tomate", "tomates"], nom: "Tomate", unite_recolte: "kg", supports: &["seau", "zone de bac"] },
    KnownCulture { keywords: &["basilic"], nom: "Basilic", unite_recolte: "g", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["laitue", "laitues", "batavia", "romaine", "feuille de chêne", "sucrine"], nom: "Laitue", unite_recolte: "pièce", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["fraise", "fraises", "fraisier"], nom: "Fraise", unite_recolte: "g", supports: &["godet", "zone de bac", "seau"] },
    KnownCulture { keywords: &["courgette", "courgettes"], nom: "Courgette", unite_recolte: "pièce", supports: &["zone de bac", "seau"] },
    KnownCulture { keywords: &["concombre", "concombres"], nom: "Concombre", unite_recolte: "pièce", supports: &["seau", "zone de bac", "godet"] },
    KnownCulture { keywords: &["poivron", "poivrons"], nom: "Poivron", unite_recolte: "pièce", supports: &["seau", "zone de bac", "godet"] },
    KnownCulture { keywords: &["piment", "piments"], nom: "Piment", unite_recolte: "g", supports: &["godet", "seau", "zone de bac"] },
    KnownCulture { keywords: &["aubergine", "aubergines"], nom: "Aubergine", unite_recolte: "pièce", supports: &["seau", "zone de bac"] },
    KnownCulture { keywords: &["épinard", "epinard", "épinards", "epinards"], nom: "Épinard", unite_recolte: "g", supports: &["zone de bac", "godet"] },
    KnownCulture { keywords: &["roquette"], nom: "Roquette", unite_recolte: "g", supports: &["zone de bac", "godet"] },
    KnownCulture { keywords: &["persil"], nom: "Persil", unite_recolte: "g", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["coriandre"], nom: "Coriandre", unite_recolte: "g", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["menthe"], nom: "Menthe", unite_recolte: "g", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["ciboulette", "ciboule"], nom: "Ciboule / ciboulette", unite_recolte: "g", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["haricot", "haricots"], nom: "Haricot nain", unite_recolte: "g", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["pois"], nom: "Pois", unite_recolte: "g", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["chou kale", "kale"], nom: "Chou kale", unite_recolte: "g", supports: &["zone de bac", "seau", "godet"] },
    KnownCulture { keywords: &["blette", "poirée", "poiree"], nom: "Poirée / blette", unite_recolte: "g", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["mâche", "mache"], nom: "Mâche", unite_recolte: "g", supports: &["zone de bac", "godet"] },
    KnownCulture { keywords: &["capucine"], nom: "Capucine", unite_recolte: "pièce", supports: &["godet", "zone de bac"] },
    KnownCulture { keywords: &["souci", "tagète", "tagete", "œillet d'inde", "oeillet d'inde"], nom: "Souci / tagète", unite_recolte: "pièce", supports: &["godet", "zone de bac"] },
];

pub fn generate_mock_json(user_prompt: &str, schema_name: &str) -> AppResult<Value> {
    match schema_name {
        "import_reference" => Ok(extraire_import_reference_heuristique(user_prompt)),
        "plan_occupation" => calculer_plan_occupation_heuristique(user_prompt),
        other => Err(AppError::validation(format!(
            "Schéma IA non pris en charge par MockAIProvider : « {other} »."
        ))),
    }
}

fn month_token_to_number(token: &str) -> Option<i64> {
    let t = token.trim().trim_end_matches('.').to_lowercase();
    match t.as_str() {
        "janv" | "janvier" => Some(1),
        "févr" | "fevr" | "février" | "fevrier" => Some(2),
        "mars" => Some(3),
        "avr" | "avril" => Some(4),
        "mai" => Some(5),
        "juin" => Some(6),
        "juil" | "juillet" => Some(7),
        "août" | "aout" => Some(8),
        "sept" | "septembre" => Some(9),
        "oct" | "octobre" => Some(10),
        "nov" | "novembre" => Some(11),
        "déc" | "dec" | "décembre" | "decembre" => Some(12),
        _ => None,
    }
}

fn extraire_plages_mois_pour_section(texte: &str, section_re: &Regex) -> Vec<PlageDeMois> {
    let month_pat = r"(?i)(janv(?:ier)?\.?|f[ée]vr(?:ier)?\.?|mars|avr(?:il)?\.?|mai|juin|juil(?:let)?\.?|ao[ûu]t|sept(?:embre)?\.?|oct(?:obre)?\.?|nov(?:embre)?\.?|d[ée]c(?:embre)?\.?)";
    let range_re = Regex::new(&format!(r"{month_pat}\s*(?:à|au|-|–|—|->)\s*{month_pat}")).unwrap();
    let single_re = Regex::new(month_pat).unwrap();

    let mut plages = Vec::new();
    for cap in section_re.captures_iter(texte) {
        let segment = cap.get(1).map(|m| m.as_str()).unwrap_or("");
        let mut found_range = false;
        for r in range_re.captures_iter(segment) {
            if let (Some(d), Some(f)) = (
                r.get(1).and_then(|m| month_token_to_number(m.as_str())),
                r.get(2).and_then(|m| month_token_to_number(m.as_str())),
            ) {
                plages.push(PlageDeMois { debut_mois: d, fin_mois: f });
                found_range = true;
            }
        }
        if !found_range {
            let singles: Vec<i64> = single_re
                .captures_iter(segment)
                .filter_map(|m| m.get(1).and_then(|s| month_token_to_number(s.as_str())))
                .collect();
            if singles.len() >= 2 {
                plages.push(PlageDeMois {
                    debut_mois: singles[0],
                    fin_mois: *singles.last().unwrap(),
                });
            } else if singles.len() == 1 {
                plages.push(PlageDeMois {
                    debut_mois: singles[0],
                    fin_mois: singles[0],
                });
            }
        }
    }

    let mut seen = HashSet::new();
    plages.retain(|p| seen.insert((p.debut_mois, p.fin_mois)));
    plages
}

fn extraire_import_reference_heuristique(user_prompt: &str) -> Value {
    let lower = user_prompt.to_lowercase();

    let explicit_culture_re = Regex::new(r"(?im)(?:^|\n)\s*culture\s*[:\-]\s*([^\n.;,]+)").unwrap();
    let matched_known = KNOWN_CULTURES
        .iter()
        .find(|c| c.keywords.iter().any(|kw| lower.contains(kw)));

    let culture_nom = explicit_culture_re
        .captures(user_prompt)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| matched_known.map(|k| k.nom.to_string()))
        .unwrap_or_else(|| "Culture générique".to_string());

    let unite_recolte = matched_known.map(|k| k.unite_recolte).unwrap_or("g");

    // 2. Variété
    let explicit_var_re = Regex::new(r"(?im)(?:^|\n)\s*vari[ée]t[ée]\s*[:\-]\s*([^\n.;]+)").unwrap();
    let quoted_re = Regex::new(r#"[«"]([^»"\n]{2,60})[»"]"#).unwrap();
    let strip_tail_re = Regex::new(r"(?i)\b(?:semis|r[ée]colte|germination|temp[ée]rature)\b.*$").unwrap();

    let mut variete_nom: Option<String> = explicit_var_re
        .captures(user_prompt)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string())
        .filter(|s| !s.is_empty());

    if variete_nom.is_none() {
        variete_nom = quoted_re
            .captures(user_prompt)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().trim().to_string())
            .filter(|s| !s.is_empty());
    }

    if variete_nom.is_none() {
        if let Some(known) = matched_known {
            let escaped = regex::escape(known.nom);
            if let Ok(re) = Regex::new(&format!(r"{escaped}\s+([A-ZÀ-ÖØ-Þ][\wÀ-ÿ'\- ]{{1,45}})")) {
                if let Some(cap) = re.captures(user_prompt).and_then(|c| c.get(1)) {
                    let cleaned = strip_tail_re.replace(cap.as_str(), "").trim().to_string();
                    if cleaned.len() >= 2 {
                        variete_nom = Some(cleaned);
                    }
                }
            }
        }
    }

    let variete_nom = variete_nom
        .filter(|s| s.len() >= 2)
        .unwrap_or_else(|| format!("{culture_nom} standard"));

    // 3. Périodes
    let semis_re = Regex::new(r"(?i)(?:p[ée]riode\s+de\s+)?semis[^\n.;]*?[:\-]?\s*([^\n.;]+)").unwrap();
    let recolte_re = Regex::new(r"(?i)(?:p[ée]riode\s+de\s+)?r[ée]colte[^\n.;]*?[:\-]?\s*([^\n.;]+)").unwrap();
    let mut periode_semis = extraire_plages_mois_pour_section(user_prompt, &semis_re);
    let mut periode_recolte = extraire_plages_mois_pour_section(user_prompt, &recolte_re);
    if periode_semis.is_empty() {
        periode_semis.push(PlageDeMois { debut_mois: 3, fin_mois: 5 });
    }
    if periode_recolte.is_empty() {
        periode_recolte.push(PlageDeMois { debut_mois: 6, fin_mois: 9 });
    }

    // 4. Température
    let temp_range_re = Regex::new(r"(?i)(?:temp[ée]rature|germination|lev[ée]e)[^\n.]{0,60}?(-?\d+(?:[.,]\d+)?)\s*(?:°\s*c)?\s*(?:à|-|–)\s*(-?\d+(?:[.,]\d+)?)\s*°\s*c").unwrap();
    let temp_single_re = Regex::new(r"(?i)(?:temp[ée]rature|germination|lev[ée]e)[^\n.]{0,50}?(-?\d+(?:[.,]\d+)?)\s*°\s*c").unwrap();
    let (temp_min, temp_max) = if let Some(cap) = temp_range_re.captures(user_prompt) {
        let t1: f64 = cap[1].replace(',', ".").parse().unwrap_or(0.0);
        let t2: f64 = cap[2].replace(',', ".").parse().unwrap_or(0.0);
        (Some(t1.min(t2)), Some(t1.max(t2)))
    } else if let Some(cap) = temp_single_re.captures(user_prompt) {
        let t: f64 = cap[1].replace(',', ".").parse().unwrap_or(0.0);
        (Some(t), Some(t))
    } else {
        (None, None)
    };

    // 5. Durée germination
    let duree_range_re = Regex::new(r"(?i)(?:dur[ée]e\s+de\s+germination|germination|lev[ée]e)[^\n.]{0,60}?(\d{1,2})\s*(?:à|-|–)\s*(\d{1,2})\s*(?:jours?|j\b)").unwrap();
    let duree_single_re = Regex::new(r"(?i)(?:dur[ée]e\s+de\s+germination|germination|lev[ée]e)[^\n.]{0,50}?(\d{1,2})\s*(?:jours?|j\b)").unwrap();
    let (duree_min, duree_max) = if let Some(cap) = duree_range_re.captures(user_prompt) {
        let d1: i64 = cap[1].parse().unwrap_or(0);
        let d2: i64 = cap[2].parse().unwrap_or(0);
        (Some(d1.min(d2)), Some(d1.max(d2)))
    } else if let Some(cap) = duree_single_re.captures(user_prompt) {
        let d: i64 = cap[1].parse().unwrap_or(0);
        (Some(d), Some(d))
    } else {
        (None, None)
    };

    // 6. Éclairage
    let ecl_lum_re = Regex::new(r"(?i)(?:germination|lev[ée]e)[^\n.]{0,50}?(?:lumi[èe]re|lumineux)").unwrap();
    let ecl_noir_re = Regex::new(r"(?i)(?:germination|lev[ée]e)[^\n.]{0,50}?(?:obscurit[ée]|noir|sans\s+lumi[èe]re)").unwrap();
    let eclairage: Option<bool> = if ecl_lum_re.is_match(user_prompt) {
        Some(true)
    } else if ecl_noir_re.is_match(user_prompt) {
        Some(false)
    } else {
        None
    };

    // 7. Emplacements adaptés
    let mut supports_detectes: Vec<&str> = Vec::new();
    let mut push_support = |s: &'static str| {
        if !supports_detectes.contains(&s) {
            supports_detectes.push(s);
        }
    };
    if Regex::new(r"(?i)\b(?:seau|seaux)\b").unwrap().is_match(user_prompt) {
        push_support("seau");
    }
    if Regex::new(r"(?i)\b(?:godet|godets|tour|tours)\b").unwrap().is_match(user_prompt) {
        push_support("godet");
    }
    if Regex::new(r"(?i)\b(?:zone\s+de\s+bac|bac|bacs)\b").unwrap().is_match(user_prompt) {
        push_support("zone de bac");
    }
    let supports_finaux: Vec<&str> = if !supports_detectes.is_empty() {
        supports_detectes
    } else if let Some(k) = matched_known {
        k.supports.to_vec()
    } else {
        vec!["godet", "zone de bac"]
    };

    let emplacements_adaptes: Vec<Value> = supports_finaux
        .iter()
        .enumerate()
        .map(|(i, t)| json!({ "typeEmplacement": t, "preference": (i + 1) as i64 }))
        .collect();

    // 8. Associations symbiotiques
    let mut associations: Vec<Value> = Vec::new();
    let assoc_re1 = Regex::new(r"(?i)(?:bonnes?\s+associations?|associations?(?:\s+symbiotiques?)?|symbioses?|compagnons?)\s*[:\-]\s*([^\n.]+)").unwrap();
    let assoc_re2 = Regex::new(r"(?i)(?:associe(?:r)?|symbiose|compagnonnage?)\s+[^\n.]{0,25}?\b(?:avec|de|du|des)\s+([^\n.]+)").unwrap();
    if let Some(seg) = assoc_re1
        .captures(user_prompt)
        .or_else(|| assoc_re2.captures(user_prompt))
        .and_then(|c| c.get(1))
    {
        let seg_low = seg.as_str().to_lowercase();
        for known in KNOWN_CULTURES {
            if known.nom.to_lowercase() == culture_nom.to_lowercase() {
                continue;
            }
            if known.keywords.iter().any(|kw| seg_low.contains(kw)) {
                associations.push(json!({
                    "cultureAssociee": known.nom,
                    "benefice": format!("Association bénéfique mentionnée avec {culture_nom}.")
                }));
            }
        }
    }

    json!({
        "culture": {
            "nom": culture_nom,
            "uniteRecolte": unite_recolte,
        },
        "variete": {
            "nom": variete_nom,
            "periodeSemis": periode_semis,
            "periodeRecolte": periode_recolte,
            "temperatureGerminationMin": temp_min,
            "temperatureGerminationMax": temp_max,
            "eclairageGermination": eclairage,
            "dureeGerminationMin": duree_min,
            "dureeGerminationMax": duree_max,
        },
        "emplacementsAdaptes": emplacements_adaptes,
        "associationsSymbiotiques": associations,
        "resumeExtraction": format!(
            "Extraction déterministe (mock) pour {culture_nom} — {variete_nom}. Vérifiez et ajustez les valeurs avant enregistrement."
        ),
    })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MockPlanContext {
    emplacements: Vec<MockEmplacement>,
    varietes: Vec<MockVariete>,
    #[serde(default)]
    associations_symbiotiques: Vec<MockAssoc>,
    #[serde(default)]
    occupations_actuelles: Vec<MockOccupation>,
    #[serde(default)]
    instructions: Vec<MockInstruction>,
    instructions_texte: Option<String>,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MockEmplacement {
    id: i64,
    #[serde(rename = "type")]
    emp_type: String,
    tour_id: Option<i64>,
    label: String,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MockVariete {
    id: i64,
    nom: String,
    culture_id: i64,
    culture_nom: String,
    emplacements_adaptes: Vec<MockEmpAdapte>,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MockEmpAdapte {
    type_emplacement: String,
    preference: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MockAssoc {
    culture_a_id: i64,
    culture_b_id: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MockOccupation {
    emplacement_id: i64,
    date_debut: String,
    date_fin: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MockInstruction {
    variete_id: i64,
    emplacement_impose_id: Option<i64>,
    quantite_cible: i64,
    date_debut: String,
    date_fin: String,
}

fn periodes_se_chevauchent(a_d: &str, a_f: &str, b_d: &str, b_f: &str) -> bool {
    a_d <= b_f && b_d <= a_f
}

fn calculer_plan_occupation_heuristique(user_prompt: &str) -> AppResult<Value> {
    let marker = "CONTEXTE_JSON:";
    let json_part = match user_prompt.find(marker) {
        Some(idx) => user_prompt[idx + marker.len()..].trim(),
        None => user_prompt,
    };

    let ctx: MockPlanContext = serde_json::from_str(json_part).map_err(|_| {
        AppError::validation(
            "Impossible de parser le contexte JSON du plan d'occupation dans MockAIProvider.",
        )
    })?;

    let emplacements_croissance: Vec<MockEmplacement> = ctx
        .emplacements
        .into_iter()
        .filter(|e| e.emp_type != "alvéole")
        .collect();

    let varietes_by_id: HashMap<i64, MockVariete> =
        ctx.varietes.iter().cloned().map(|v| (v.id, v)).collect();
    let emplacements_by_id: HashMap<i64, MockEmplacement> = emplacements_croissance
        .iter()
        .cloned()
        .map(|e| (e.id, e))
        .collect();

    let mut godet_reservations: HashMap<i64, Vec<(String, String)>> = HashMap::new();
    for occ in &ctx.occupations_actuelles {
        if let Some(emp) = emplacements_by_id.get(&occ.emplacement_id) {
            if emp.emp_type == "godet" {
                godet_reservations
                    .entry(emp.id)
                    .or_default()
                    .push((occ.date_debut.clone(), occ.date_fin.clone()));
            }
        }
    }

    let mut symbioses_par_culture: HashMap<i64, HashSet<i64>> = HashMap::new();
    for a in &ctx.associations_symbiotiques {
        symbioses_par_culture.entry(a.culture_a_id).or_default().insert(a.culture_b_id);
        symbioses_par_culture.entry(a.culture_b_id).or_default().insert(a.culture_a_id);
    }

    let mut affectations: Vec<Value> = Vec::new();
    let mut tours_par_variete: HashMap<i64, HashSet<i64>> = HashMap::new();
    let mut cultures_par_tour: HashMap<i64, HashSet<i64>> = HashMap::new();
    let mut count_par_emp: HashMap<i64, usize> = HashMap::new();

    let est_godet_libre = |res: &HashMap<i64, Vec<(String, String)>>, emp_id: i64, dd: &str, df: &str| -> bool {
        res.get(&emp_id)
            .map(|list| !list.iter().any(|(d, f)| periodes_se_chevauchent(d, f, dd, df)))
            .unwrap_or(true)
    };

    let mut enregistrer = |variete_id: i64,
                           culture_id: i64,
                           emp_id: i64,
                           dd: &str,
                           df: &str,
                           justif: String,
                           godet_res: &mut HashMap<i64, Vec<(String, String)>>,
                           tours_pv: &mut HashMap<i64, HashSet<i64>>,
                           cult_pt: &mut HashMap<i64, HashSet<i64>>,
                           cnt_pe: &mut HashMap<i64, usize>| {
        affectations.push(json!({
            "varieteId": variete_id,
            "emplacementId": emp_id,
            "dateDebut": dd,
            "dateFin": df,
            "justification": justif,
        }));
        if let Some(emp) = emplacements_by_id.get(&emp_id) {
            if emp.emp_type == "godet" {
                godet_res.entry(emp_id).or_default().push((dd.to_string(), df.to_string()));
            }
            if let Some(tid) = emp.tour_id {
                tours_pv.entry(variete_id).or_default().insert(tid);
                cult_pt.entry(tid).or_default().insert(culture_id);
            }
        }
        *cnt_pe.entry(emp_id).or_insert(0) += 1;
    };

    let choisir_candidats = |var_info: &MockVariete,
                             dd: &str,
                             df: &str,
                             godet_res: &HashMap<i64, Vec<(String, String)>>,
                             tours_pv: &HashMap<i64, HashSet<i64>>,
                             cult_pt: &HashMap<i64, HashSet<i64>>,
                             cnt_pe: &HashMap<i64, usize>| -> Vec<MockEmplacement> {
        let mut pref_par_type: HashMap<&str, i64> = HashMap::new();
        for ea in &var_info.emplacements_adaptes {
            pref_par_type.insert(ea.type_emplacement.as_str(), ea.preference);
        }

        let mut candidats: Vec<MockEmplacement> = emplacements_croissance
            .iter()
            .filter(|emp| {
                if !var_info.emplacements_adaptes.is_empty()
                    && !pref_par_type.contains_key(emp.emp_type.as_str())
                {
                    return false;
                }
                if emp.emp_type == "godet" && !est_godet_libre(godet_res, emp.id, dd, df) {
                    return false;
                }
                true
            })
            .cloned()
            .collect();

        let tours_meme_var = tours_pv.get(&var_info.id);
        let cult_sym = symbioses_par_culture.get(&var_info.culture_id);

        candidats.sort_by(|a, b| {
            let pa = *pref_par_type.get(a.emp_type.as_str()).unwrap_or(&99);
            let pb = *pref_par_type.get(b.emp_type.as_str()).unwrap_or(&99);
            if pa != pb {
                return pa.cmp(&pb);
            }
            let ga = if a.tour_id.is_some_and(|t| tours_meme_var.is_some_and(|s| s.contains(&t))) { 0 } else { 1 };
            let gb = if b.tour_id.is_some_and(|t| tours_meme_var.is_some_and(|s| s.contains(&t))) { 0 } else { 1 };
            if ga != gb {
                return ga.cmp(&gb);
            }
            let sa = if a.tour_id.is_some_and(|t| {
                cult_pt.get(&t).is_some_and(|cs| cs.iter().any(|cid| cult_sym.is_some_and(|sy| sy.contains(cid))))
            }) { 0 } else { 1 };
            let sb = if b.tour_id.is_some_and(|t| {
                cult_pt.get(&t).is_some_and(|cs| cs.iter().any(|cid| cult_sym.is_some_and(|sy| sy.contains(cid))))
            }) { 0 } else { 1 };
            if sa != sb {
                return sa.cmp(&sb);
            }
            let la = *cnt_pe.get(&a.id).unwrap_or(&0);
            let lb = *cnt_pe.get(&b.id).unwrap_or(&0);
            if la != lb {
                return la.cmp(&lb);
            }
            a.id.cmp(&b.id)
        });
        candidats
    };

    for instr in &ctx.instructions {
        let Some(var_info) = varietes_by_id.get(&instr.variete_id) else {
            continue;
        };
        let mut restant = instr.quantite_cible.max(1);

        if let Some(emp_imp_id) = instr.emplacement_impose_id {
            if let Some(emp_imp) = emplacements_by_id.get(&emp_imp_id) {
                let support_ok = var_info.emplacements_adaptes.is_empty()
                    || var_info.emplacements_adaptes.iter().any(|a| a.type_emplacement == emp_imp.emp_type);
                let libre_ok = emp_imp.emp_type != "godet"
                    || est_godet_libre(&godet_reservations, emp_imp.id, &instr.date_debut, &instr.date_fin);
                if support_ok && libre_ok {
                    enregistrer(
                        var_info.id,
                        var_info.culture_id,
                        emp_imp.id,
                        &instr.date_debut,
                        &instr.date_fin,
                        format!("Emplacement imposé respecté pour {} ({}).", var_info.nom, emp_imp.label),
                        &mut godet_reservations,
                        &mut tours_par_variete,
                        &mut cultures_par_tour,
                        &mut count_par_emp,
                    );
                    restant -= 1;
                }
            }
        }

        while restant > 0 {
            let candidats = choisir_candidats(
                var_info,
                &instr.date_debut,
                &instr.date_fin,
                &godet_reservations,
                &tours_par_variete,
                &cultures_par_tour,
                &count_par_emp,
            );
            let Some(choisi) = candidats.first() else { break };

            let raison_sym = choisi.tour_id.is_some_and(|t| {
                cultures_par_tour.get(&t).is_some_and(|cs| {
                    cs.iter().any(|cid| {
                        symbioses_par_culture
                            .get(&var_info.culture_id)
                            .is_some_and(|sy| sy.contains(cid))
                    })
                })
            });
            let raison_reg = choisi.tour_id.is_some_and(|t| {
                tours_par_variete.get(&var_info.id).is_some_and(|s| s.contains(&t))
            });

            let mut parts = vec![format!("Support adapté ({}) pour {}", choisi.emp_type, var_info.nom)];
            if raison_reg {
                parts.push("regroupement sur la même tour".to_string());
            }
            if raison_sym {
                parts.push("voisinage symbiotique".to_string());
            }
            enregistrer(
                var_info.id,
                var_info.culture_id,
                choisi.id,
                &instr.date_debut,
                &instr.date_fin,
                format!("{}.", parts.join(", ")),
                &mut godet_reservations,
                &mut tours_par_variete,
                &mut cultures_par_tour,
                &mut count_par_emp,
            );
            restant -= 1;
        }
    }

    if ctx.instructions.is_empty() && !ctx.varietes.is_empty() {
        let annee = Utc::now().year();
        let dd = format!("{annee}-04-01");
        let df = format!("{annee}-07-31");
        let texte_low = ctx.instructions_texte.unwrap_or_default().to_lowercase();

        let mut vars = ctx.varietes.clone();
        vars.sort_by(|a, b| {
            let ma = if texte_low.contains(&a.nom.to_lowercase()) || texte_low.contains(&a.culture_nom.to_lowercase()) { 0 } else { 1 };
            let mb = if texte_low.contains(&b.nom.to_lowercase()) || texte_low.contains(&b.culture_nom.to_lowercase()) { 0 } else { 1 };
            ma.cmp(&mb).then_with(|| a.id.cmp(&b.id))
        });

        for var_info in vars.iter().take(3) {
            let candidats = choisir_candidats(
                var_info,
                &dd,
                &df,
                &godet_reservations,
                &tours_par_variete,
                &cultures_par_tour,
                &count_par_emp,
            );
            let Some(choisi) = candidats.first() else { continue };
            enregistrer(
                var_info.id,
                var_info.culture_id,
                choisi.id,
                &dd,
                &df,
                format!("Proposition initiale sur support adapté ({}) pour {}.", choisi.label, var_info.nom),
                &mut godet_reservations,
                &mut tours_par_variete,
                &mut cultures_par_tour,
                &mut count_par_emp,
            );
        }
    }

    Ok(json!({
        "affectations": affectations,
        "justification": format!(
            "Plan d'occupation généré de façon déterministe (mock) : {} affectation(s) calculée(s) en respectant la compatibilité des supports, la capacité des godets (1 plant sans chevauchement), le regroupement et les symbioses.",
            affectations.len()
        )
    }))
}
