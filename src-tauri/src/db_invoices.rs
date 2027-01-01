use crate::db::DbState;
use regex::Regex;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientRow {
    pub id: i64,
    pub name: String,
    pub short_name: String,
    pub cnpj: String,
    pub city_state: String,
    pub default_tax_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvoiceRow {
    pub id: i64,
    pub client_id: Option<i64>,
    pub access_key: String,
    pub number: String,
    pub issue_date: String,
    pub competence_date: String,
    pub model: String,
    pub company_name: String,
    pub company_cnpj: String,
    pub gross_value: f64,
    pub tax_rate: f64,
    pub tax_value: f64,
    pub net_value: f64,
    #[serde(default)] pub federal_tax: f64,
    #[serde(default)] pub state_tax: f64,
    #[serde(default)] pub municipal_tax: f64,
    #[serde(default)] pub paid: bool,
    #[serde(default)] pub receipt_path: String,
    pub description: String,
    pub pdf_path: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedInvoice {
    pub source_path: String,
    pub access_key: String,
    pub number: String,
    pub issue_date: String,
    pub competence_date: String,
    pub company_name: String,
    pub company_cnpj: String,
    pub city_state: String,
    pub gross_value: f64,
    pub tax_rate: f64,
    pub tax_value: f64,
    pub net_value: f64,
    pub federal_tax: f64,
    pub state_tax: f64,
    pub municipal_tax: f64,
    pub description: String,
    pub model: String,
}

fn parse_br_currency(raw: &str) -> f64 {
    raw.trim()
        .replace("R$", "")
        .replace(' ', "")
        .replace('.', "")
        .replace(',', ".")
        .parse::<f64>()
        .unwrap_or(0.0)
}

fn br_date_to_iso(raw: &str) -> String {
    let parts: Vec<&str> = raw.trim().split('/').collect();
    if parts.len() == 3 {
        format!("{}-{:0>2}-{:0>2}", parts[2], parts[1], parts[0])
    } else {
        raw.trim().to_string()
    }
}

fn parse_approx_tributes(text: &str, fallback_municipal: f64) -> (f64, f64, f64) {
    let section_re = Regex::new(r"(?is)TOTAIS APROXIMADOS DOS TRIBUTOS(.{0,320})").unwrap();
    let Some(cap) = section_re.captures(text) else { return (0.0, 0.0, fallback_municipal); };
    let slice = &cap[1];
    let val_of = |label: &str| -> Option<f64> {
        let re = Regex::new(&format!(r"(?is)\b{label}\b\s*[:\-–—]?\s*(R\$\s*[\d.]+,\d{{2}}|-+)")).ok()?;
        let m = re.captures(slice)?;
        if m[1].starts_with('-') { Some(0.0) } else { Some(parse_br_currency(&m[1])) }
    };
    let (fed, est) = (val_of("FEDERAIS").unwrap_or(0.0), val_of("ESTADUAIS").unwrap_or(0.0));
    let mun = val_of("MUNICIPAIS").unwrap_or(0.0);
    if fed == 0.0 && est == 0.0 && mun == 0.0 { (0.0, 0.0, fallback_municipal) } else { (fed, est, mun) }
}

fn parse_danfese_text(source_path: String, text: &str) -> ParsedInvoice {
    let key_re = Regex::new(r"\b(\d{50})\b").unwrap();
    let cnpj_re = Regex::new(r"\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}").unwrap();
    let date_re = Regex::new(r"\b(\d{2}/\d{2}/\d{4})\b").unwrap();
    let money_re = Regex::new(r"R\$\s*([\d.]+,\d{2})").unwrap();

    let access_key = key_re.captures(text).map(|c| c[1].to_string()).unwrap_or_default();
    let number = if access_key.len() == 50 {
        let extracted = access_key[23..36].trim_start_matches('0').to_string();
        if extracted.is_empty() { "0".to_string() } else { extracted }
    } else {
        Regex::new(r"(?i)N[úu]mero da NFS-e\s*[\r\n]+\s*(\d+)")
            .ok()
            .and_then(|r| r.captures(text).map(|c| c[1].to_string()))
            .unwrap_or_default()
    };

    let dates: Vec<String> = date_re.captures_iter(text).map(|c| br_date_to_iso(&c[1])).collect();
    let competence_date = dates.first().cloned().unwrap_or_default();
    let issue_date = dates.get(1).cloned().unwrap_or_else(|| competence_date.clone());

    // 1st CNPJ = Emitente, 2nd CNPJ = Tomador (Cliente)
    let cnpjs: Vec<String> = cnpj_re.find_iter(text).map(|m| m.as_str().to_string()).collect();
    let company_cnpj = cnpjs.get(1).cloned().or_else(|| cnpjs.first().cloned()).unwrap_or_default();

    let lines: Vec<&str> = text.lines().map(|l| l.trim()).filter(|l| !l.is_empty()).collect();
    let mut company_name = String::new();
    let mut city_state = String::new();
    let mut description = String::new();

    for (i, line) in lines.iter().enumerate() {
        let upper = line.to_uppercase();
        if upper.contains("TOMADOR DO SERVI") && company_name.is_empty() {
            for j in (i.saturating_sub(10))..i {
                let cand = lines[j];
                if cand.to_uppercase().contains("LTDA") || cand.to_uppercase().contains("S/A") || cand.to_uppercase().contains("EIRELI") || cand.to_uppercase().contains("ME") {
                    if !cand.to_uppercase().contains("EM MANUTENCAO") {
                        company_name = cand.to_string();
                        break;
                    }
                }
            }
            if let Some(next) = lines.get(i + 1) {
                if next.contains(" - ") {
                    city_state = next.to_string();
                }
            }
        }
        if upper.starts_with("DESCRIÇÃO DO SERVI") || upper.starts_with("DESCRICAO DO SERVI") {
            if let Some(next) = lines.get(i + 1) {
                description = next.to_string();
            }
        }
    }

    let values: Vec<f64> = money_re.captures_iter(text).map(|c| parse_br_currency(&c[1])).collect();
    let gross_value = values.first().copied().unwrap_or(0.0);
    let tax_value = values.iter().skip(2).find(|&&v| v > 0.0 && v < gross_value).copied().unwrap_or(0.0);
    let tax_rate = if gross_value > 0.0 && tax_value > 0.0 {
        ((tax_value / gross_value) * 10000.0).round() / 100.0
    } else {
        5.0
    };
    let net_value = ((gross_value - tax_value) * 100.0).round() / 100.0;
    let (federal_tax, state_tax, municipal_tax) = parse_approx_tributes(text, tax_value);
    let model = if description.to_lowercase().contains("hora extra") {
        "HR.EXTRA".to_string()
    } else {
        "HR.MENSAL".to_string()
    };

    ParsedInvoice {
        source_path,
        access_key,
        number,
        issue_date,
        competence_date,
        company_name,
        company_cnpj,
        city_state,
        gross_value,
        tax_rate,
        tax_value,
        net_value,
        federal_tax,
        state_tax,
        municipal_tax,
        description,
        model,
    }
}

#[tauri::command]
pub fn db_load_clients(state: State<'_, DbState>) -> Result<Vec<ClientRow>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, short_name, cnpj, city_state, default_tax_rate FROM clients ORDER BY name ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(ClientRow {
                id: r.get(0)?, name: r.get(1)?, short_name: r.get(2)?,
                cnpj: r.get(3)?, city_state: r.get(4)?, default_tax_rate: r.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string());
    rows
}

#[tauri::command]
pub fn db_save_clients(state: State<'_, DbState>, items: Vec<ClientRow>) -> Result<(), String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM clients", []).map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare("INSERT OR REPLACE INTO clients (id, name, short_name, cnpj, city_state, default_tax_rate) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
            .map_err(|e| e.to_string())?;
        for c in items {
            stmt.execute(params![c.id, c.name, c.short_name, c.cnpj, c.city_state, c.default_tax_rate])
                .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn db_load_invoices(state: State<'_, DbState>) -> Result<Vec<InvoiceRow>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, client_id, access_key, number, issue_date, competence_date, model, company_name, company_cnpj, gross_value, tax_rate, tax_value, net_value, federal_tax, state_tax, municipal_tax, paid, receipt_path, description, pdf_path FROM invoices ORDER BY issue_date DESC, id DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(InvoiceRow {
                id: r.get(0)?, client_id: r.get(1)?, access_key: r.get(2)?, number: r.get(3)?,
                issue_date: r.get(4)?, competence_date: r.get(5)?, model: r.get(6)?,
                company_name: r.get(7)?, company_cnpj: r.get(8)?, gross_value: r.get(9)?,
                tax_rate: r.get(10)?, tax_value: r.get(11)?, net_value: r.get(12)?,
                federal_tax: r.get(13)?, state_tax: r.get(14)?, municipal_tax: r.get(15)?,
                paid: r.get::<_, i64>(16)? != 0, receipt_path: r.get(17)?,
                description: r.get(18)?, pdf_path: r.get(19)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string());
    rows
}

#[tauri::command]
pub fn db_save_invoices(state: State<'_, DbState>, items: Vec<InvoiceRow>) -> Result<(), String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM invoices", []).map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare("INSERT OR REPLACE INTO invoices (id, client_id, access_key, number, issue_date, competence_date, model, company_name, company_cnpj, gross_value, tax_rate, tax_value, net_value, federal_tax, state_tax, municipal_tax, paid, receipt_path, description, pdf_path) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)")
            .map_err(|e| e.to_string())?;
        for inv in items {
            stmt.execute(params![
                inv.id, inv.client_id, inv.access_key, inv.number, inv.issue_date, inv.competence_date,
                inv.model, inv.company_name, inv.company_cnpj, inv.gross_value, inv.tax_rate,
                inv.tax_value, inv.net_value, inv.federal_tax, inv.state_tax, inv.municipal_tax,
                if inv.paid { 1_i64 } else { 0_i64 }, inv.receipt_path, inv.description, inv.pdf_path
            ])
            .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn invoice_pick_and_parse_pdf() -> Result<ParsedInvoice, String> {
    let picked = rfd::FileDialog::new()
        .add_filter("PDF (*.pdf)", &["pdf"])
        .pick_file()
        .ok_or_else(|| "CANCELLED".to_string())?;
    let text = pdf_extract::extract_text(&picked).map_err(|e| format!("Erro ao ler PDF: {e}"))?;
    Ok(parse_danfese_text(picked.to_string_lossy().to_string(), &text))
}

#[tauri::command]
pub fn invoice_copy_pdf_to_storage(state: State<'_, DbState>, source_path: String, year: String, number: String) -> Result<String, String> {
    let src = Path::new(&source_path);
    if !src.exists() {
        return Err("Arquivo PDF de origem não encontrado.".to_string());
    }
    let safe_year: String = year.chars().filter(|c| c.is_ascii_digit()).take(4).collect();
    let safe_num: String = number.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-').take(24).collect();
    let folder = state.db_path.parent().unwrap_or(&state.db_path).join("notas_fiscais").join(if safe_year.is_empty() { "sem_ano" } else { &safe_year });
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let dest = folder.join(format!("NF_{}.pdf", if safe_num.is_empty() { "sem_num" } else { &safe_num }));
    fs::copy(src, &dest).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
pub fn invoice_read_pdf_bytes(path: String) -> Result<Vec<u8>, String> {
    if !Path::new(&path).exists() {
        return Err("Arquivo PDF não encontrado no disco.".to_string());
    }
    fs::read(&path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn invoice_open_pdf(path: String) -> Result<(), String> {
    if !Path::new(&path).exists() {
        return Err("Arquivo PDF não encontrado no disco.".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
