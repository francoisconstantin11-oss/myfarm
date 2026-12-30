use chrono::{Datelike, Days, NaiveDate, Utc};
use std::cmp::Ordering;
use unicode_normalization::UnicodeNormalization;

use crate::error::{AppError, AppResult};

pub fn today_iso() -> String {
    Utc::now().format("%Y-%m-%d").to_string()
}

pub fn now_iso_utc() -> String {
    Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string()
}

pub fn parse_iso_date(value: &str) -> AppResult<NaiveDate> {
    if value.len() != 10 {
        return Err(AppError::validation(format!(
            "Format de date attendu : YYYY-MM-DD (reçu : {value})"
        )));
    }
    let bytes = value.as_bytes();
    if bytes[4] != b'-' || bytes[7] != b'-' {
        return Err(AppError::validation(format!(
            "Format de date attendu : YYYY-MM-DD (reçu : {value})"
        )));
    }
    NaiveDate::parse_from_str(value, "%Y-%m-%d")
        .map_err(|_| AppError::validation(format!("Date calendaire invalide : {value}")))
}

pub fn validate_iso_date(value: &str) -> AppResult<()> {
    parse_iso_date(value).map(|_| ())
}

pub fn ajouter_jours_iso(date_iso: &str, jours: i64) -> AppResult<String> {
    let dt = parse_iso_date(date_iso)?;
    let next = if jours >= 0 {
        dt.checked_add_days(Days::new(jours as u64))
    } else {
        dt.checked_sub_days(Days::new((-jours) as u64))
    }
    .ok_or_else(|| AppError::validation("Dépassement de date lors du calcul."))?;
    Ok(next.format("%Y-%m-%d").to_string())
}

pub fn ajouter_mois_iso(date_iso: &str, mois: i32) -> AppResult<String> {
    let dt = parse_iso_date(date_iso)?;
    let total_months = dt.year() * 12 + (dt.month() as i32 - 1) + mois;
    let target_year = total_months.div_euclid(12);
    let target_month = (total_months.rem_euclid(12) + 1) as u32;
    let last_day = last_day_of_month(target_year, target_month);
    let day = dt.day().min(last_day);
    let next = NaiveDate::from_ymd_opt(target_year, target_month, day)
        .ok_or_else(|| AppError::validation("Date résultante invalide."))?;
    Ok(next.format("%Y-%m-%d").to_string())
}

pub fn ajouter_annees_iso(date_iso: &str, annees: i32) -> AppResult<String> {
    ajouter_mois_iso(date_iso, annees * 12)
}

fn last_day_of_month(year: i32, month: u32) -> u32 {
    let (next_year, next_month) = if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    };
    NaiveDate::from_ymd_opt(next_year, next_month, 1)
        .and_then(|d| d.pred_opt())
        .map(|d| d.day())
        .unwrap_or(28)
}

pub fn diff_jours_iso(date_prevue: &str, date_reelle: &str) -> i64 {
    let d1 = NaiveDate::parse_from_str(date_prevue, "%Y-%m-%d");
    let d2 = NaiveDate::parse_from_str(date_reelle, "%Y-%m-%d");
    match (d1, d2) {
        (Ok(a), Ok(b)) => (b - a).num_days(),
        _ => 0,
    }
}

/// Natural numeric comparison (e.g. "T2" < "T10", "B1" < "B2").
pub fn compare_numero_naturel(a: &str, b: &str) -> Ordering {
    let a_low = a.to_lowercase();
    let b_low = b.to_lowercase();
    let mut ai = a_low.chars().peekable();
    let mut bi = b_low.chars().peekable();

    loop {
        match (ai.peek(), bi.peek()) {
            (None, None) => return Ordering::Equal,
            (None, Some(_)) => return Ordering::Less,
            (Some(_), None) => return Ordering::Greater,
            (Some(ac), Some(bc)) => {
                if ac.is_ascii_digit() && bc.is_ascii_digit() {
                    let mut an = String::new();
                    while let Some(&c) = ai.peek() {
                        if c.is_ascii_digit() {
                            an.push(c);
                            ai.next();
                        } else {
                            break;
                        }
                    }
                    let mut bn = String::new();
                    while let Some(&c) = bi.peek() {
                        if c.is_ascii_digit() {
                            bn.push(c);
                            bi.next();
                        } else {
                            break;
                        }
                    }
                    let av: u64 = an.parse().unwrap_or(0);
                    let bv: u64 = bn.parse().unwrap_or(0);
                    match av.cmp(&bv) {
                        Ordering::Equal => continue,
                        ord => return ord,
                    }
                } else {
                    let ac = ai.next().unwrap();
                    let bc = bi.next().unwrap();
                    match ac.cmp(&bc) {
                        Ordering::Equal => continue,
                        ord => return ord,
                    }
                }
            }
        }
    }
}

/// Lowercase + strip combining diacritical marks (NFD) + collapse spaces.
pub fn normaliser_texte(texte: &str) -> String {
    let stripped: String = texte
        .trim()
        .to_lowercase()
        .nfd()
        .filter(|c| !('\u{0300}'..='\u{036f}').contains(c))
        .collect();
    stripped.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn normaliser_cle(nom: &str) -> String {
    nom.trim().to_lowercase()
}
