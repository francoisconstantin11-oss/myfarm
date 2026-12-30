pub mod mock;
pub mod url_extractor;

use serde_json::{json, Value};

use crate::error::{AppError, AppResult};

pub enum AIProvider {
    Mock,
    Gemini {
        api_key: String,
        model: String,
    },
    OpenAI {
        api_key: String,
        model: String,
        base_url: String,
    },
    Ollama {
        base_url: String,
        model: String,
    },
}

impl AIProvider {
    pub fn name(&self) -> &'static str {
        match self {
            AIProvider::Mock => "mock",
            AIProvider::Gemini { .. } => "gemini",
            AIProvider::OpenAI { .. } => "openai",
            AIProvider::Ollama { .. } => "ollama",
        }
    }

    pub fn from_env() -> Self {
        let configured = std::env::var("AI_PROVIDER")
            .unwrap_or_else(|_| "mock".to_string())
            .trim()
            .to_lowercase();

        match configured.as_str() {
            "gemini" => {
                let api_key = std::env::var("GEMINI_API_KEY").unwrap_or_default().trim().to_string();
                if api_key.is_empty() {
                    return AIProvider::Mock;
                }
                let model = std::env::var("GEMINI_MODEL")
                    .ok()
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "gemini-2.5-flash".to_string());
                AIProvider::Gemini { api_key, model }
            }
            "openai" => {
                let api_key = std::env::var("OPENAI_API_KEY").unwrap_or_default().trim().to_string();
                if api_key.is_empty() {
                    return AIProvider::Mock;
                }
                let model = std::env::var("OPENAI_MODEL")
                    .ok()
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "gpt-4o-mini".to_string());
                let base_url = std::env::var("OPENAI_BASE_URL")
                    .ok()
                    .map(|s| s.trim().trim_end_matches('/').to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "https://api.openai.com".to_string());
                AIProvider::OpenAI { api_key, model, base_url }
            }
            "ollama" => {
                let base_url = std::env::var("OLLAMA_BASE_URL")
                    .ok()
                    .map(|s| s.trim().trim_end_matches('/').to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "http://localhost:11434".to_string());
                let model = std::env::var("OLLAMA_MODEL")
                    .ok()
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "llama3.1".to_string());
                AIProvider::Ollama { base_url, model }
            }
            _ => AIProvider::Mock,
        }
    }

    pub async fn generate_structured_json(
        &self,
        system_prompt: &str,
        user_prompt: &str,
        schema_name: &str,
    ) -> AppResult<Value> {
        match self {
            AIProvider::Mock => mock::generate_mock_json(user_prompt, schema_name),
            AIProvider::Gemini { api_key, model } => {
                let endpoint = format!(
                    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
                );
                let client = reqwest::Client::new();
                let resp = client
                    .post(&endpoint)
                    .json(&json!({
                        "systemInstruction": { "parts": [{ "text": system_prompt }] },
                        "contents": [{ "role": "user", "parts": [{ "text": user_prompt }] }],
                        "generationConfig": {
                            "responseMimeType": "application/json",
                            "temperature": 0.2
                        }
                    }))
                    .send()
                    .await
                    .map_err(|e| AppError::ai_provider(format!("Erreur réseau Gemini : {e}")))?;

                if !resp.status().is_success() {
                    let status = resp.status().as_u16();
                    let body = resp.text().await.unwrap_or_default();
                    let snippet: String = body.chars().take(200).collect();
                    return Err(AppError::ai_provider(format!(
                        "Erreur API Gemini (HTTP {status}){}",
                        if snippet.is_empty() { String::new() } else { format!(" : {snippet}") }
                    )));
                }

                let payload: Value = resp
                    .json()
                    .await
                    .map_err(|e| AppError::ai_provider(format!("Réponse JSON Gemini invalide : {e}")))?;
                let text = payload["candidates"][0]["content"]["parts"][0]["text"]
                    .as_str()
                    .unwrap_or("");
                extract_json_from_text(text, "gemini")
            }
            AIProvider::OpenAI { api_key, model, base_url } => {
                let endpoint = format!("{base_url}/v1/chat/completions");
                let client = reqwest::Client::new();
                let resp = client
                    .post(&endpoint)
                    .bearer_auth(api_key)
                    .json(&json!({
                        "model": model,
                        "temperature": 0.2,
                        "response_format": { "type": "json_object" },
                        "messages": [
                            { "role": "system", "content": system_prompt },
                            { "role": "user", "content": user_prompt }
                        ]
                    }))
                    .send()
                    .await
                    .map_err(|e| AppError::ai_provider(format!("Erreur réseau OpenAI : {e}")))?;

                if !resp.status().is_success() {
                    let status = resp.status().as_u16();
                    let body = resp.text().await.unwrap_or_default();
                    let snippet: String = body.chars().take(200).collect();
                    return Err(AppError::ai_provider(format!(
                        "Erreur API OpenAI (HTTP {status}){}",
                        if snippet.is_empty() { String::new() } else { format!(" : {snippet}") }
                    )));
                }

                let payload: Value = resp
                    .json()
                    .await
                    .map_err(|e| AppError::ai_provider(format!("Réponse JSON OpenAI invalide : {e}")))?;
                let content = payload["choices"][0]["message"]["content"]
                    .as_str()
                    .unwrap_or("");
                extract_json_from_text(content, "openai")
            }
            AIProvider::Ollama { base_url, model } => {
                let endpoint = format!("{base_url}/api/chat");
                let client = reqwest::Client::new();
                let resp = client
                    .post(&endpoint)
                    .json(&json!({
                        "model": model,
                        "stream": false,
                        "format": "json",
                        "messages": [
                            { "role": "system", "content": system_prompt },
                            { "role": "user", "content": user_prompt }
                        ]
                    }))
                    .send()
                    .await
                    .map_err(|e| AppError::ai_provider(format!("Erreur réseau Ollama : {e}")))?;

                if !resp.status().is_success() {
                    let status = resp.status().as_u16();
                    let body = resp.text().await.unwrap_or_default();
                    let snippet: String = body.chars().take(200).collect();
                    return Err(AppError::ai_provider(format!(
                        "Erreur API Ollama (HTTP {status}){}",
                        if snippet.is_empty() { String::new() } else { format!(" : {snippet}") }
                    )));
                }

                let payload: Value = resp
                    .json()
                    .await
                    .map_err(|e| AppError::ai_provider(format!("Réponse JSON Ollama invalide : {e}")))?;
                let content = payload["message"]["content"].as_str().unwrap_or("");
                extract_json_from_text(content, "ollama")
            }
        }
    }
}

pub fn extract_json_from_text(raw: &str, provider_name: &str) -> AppResult<Value> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::validation(format!(
            "Réponse vide reçue du fournisseur IA ({provider_name})."
        )));
    }

    let candidate = if trimmed.starts_with("```") {
        let inner = trimmed
            .trim_start_matches("```json")
            .trim_start_matches("```JSON")
            .trim_start_matches("```")
            .trim_end_matches("```")
            .trim();
        inner
    } else {
        trimmed
    };

    if let Ok(v) = serde_json::from_str::<Value>(candidate) {
        return Ok(v);
    }

    if let (Some(first), Some(last)) = (candidate.find('{'), candidate.rfind('}')) {
        if last > first {
            if let Ok(v) = serde_json::from_str::<Value>(&candidate[first..=last]) {
                return Ok(v);
            }
        }
    }

    Err(AppError::validation(format!(
        "La réponse du fournisseur IA ({provider_name}) n'est pas un JSON valide."
    )))
}
