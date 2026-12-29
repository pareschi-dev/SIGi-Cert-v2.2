from __future__ import annotations

import base64
import binascii
import hashlib
import json
import os
import queue
import re
import shutil
import subprocess
import threading
import time
import unicodedata
from urllib import request as urllib_request
from datetime import datetime
from pathlib import Path
from typing import Callable
from urllib.parse import urlparse

from certhub.config import create_consultation_directory, get_env_var, load_certidoes_config, resolve_project_path

try:
    from playwright.sync_api import TimeoutError as PlaywrightTimeoutError
    from playwright.sync_api import sync_playwright

    _PLAYWRIGHT_IMPORT_ERROR = None
except Exception as exc:  # pragma: no cover - depends on host OS security policy
    PlaywrightTimeoutError = TimeoutError
    sync_playwright = None
    _PLAYWRIGHT_IMPORT_ERROR = exc


_SITE_FLOW_ALIASES = {
    "compras_gov": "sicaf",
    "receita_cnpj": "receita_inss_cnpj",
    "receita_cpf": "receita_inss_cpf",
    "fgts_crf": "fgts",
    "cnj_improbidade": "inelegibilidade_cnj",
    "cgu_certidoes": "ceis_cgu",
    "receita_cnpj_comprovante": "cartao_cnpj",
    "tcu_licitantes": "tcu_inidoneos",
}


SITE_FLOWS = {
    "sicaf": {
            "execution_mode": "TOKEN",
            "file_id": "compras_gov",
            "url": "https://www3.comprasnet.gov.br/sicaf-web/index.jsf",
    },
    "cadin": {
        "execution_mode": "TOKEN",
        "file_id": "cadin",
        "url": "https://cadin.pgfn.gov.br/#/home",
    },
    "receita_inss_cnpj": {
        "execution_mode": "VISÍVEL",
        "file_id": "receita_cnpj",
        "url": "https://servicos.receitafederal.gov.br/servico/certidoes/#/home/cnpj#",
        "document": ["input[placeholder*='CNPJ' i]", "input[name='niContribuinte']"],
        "consult": ["button:has-text('Consultar Certidão')"],
        "query_url": "/cnpj/consultar",
        "query_results_url": "/cnpj/consultar/resultado",
        "query_form_start_date": [
            "input[name*='dataInicial' i]",
            "input[id*='dataInicial' i]",
            "input[placeholder*='Data Inicial' i]",
            "input[aria-label*='Data Inicial' i]",
            "text=Data Inicial",
        ],
        "query_form_end_date": [
            "input[name*='dataFinal' i]",
            "input[id*='dataFinal' i]",
            "input[placeholder*='Data Final' i]",
            "input[aria-label*='Data Final' i]",
            "text=Data Final",
        ],
        "query_error": [
            "text=Não foi possível concluir a ação",
            "text=023 -",
        ],
        "query_feedback": ["[role='alert']", "[aria-live='assertive']", ".br-message"],
        "query_023_retries": 2,
        "query_023_retry_delay_ms": 60000,
        "query_try_again_retries": 1,
        "query_try_again_retry_delay_ms": 60000,
        "query_portal_error_retries": 1,
        "query_portal_error_retry_delay_ms": 2000,
        "latest_second_copy": [
            "datatable-body-row:first-child button[title='Segunda via']",
            "table tbody tr:first-child button[title='Segunda via']",
        ],
        "emit": ["button:has-text('Emitir Certidão')"],
        "valid_certificate_notice": [
            "heading:has-text('Certidão Válida Encontrada')",
            "text=Certidão Válida Encontrada",
        ],
        "emit_new": ["button:has-text('Emitir Nova Certidão')"],
        "result_notice": ["text=A certidão foi emitida com sucesso"],
        "result_download": [
            "a[download^='Certidao-']",
            "a:has-text('download do documento PDF da certidão')",
        ],
        "format_document": True,
        "captcha_recaptcha": ["div.g-recaptcha", "iframe[src*='recaptcha']"],
        "captcha_hcaptcha": ["div.h-captcha", "iframe[src*='hcaptcha']"],
    },
    "receita_inss_cpf": {
        "execution_mode": "VISÍVEL",
        "file_id": "receita_cpf",
        "url": "https://servicos.receitafederal.gov.br/servico/certidoes/#/home/cpf#",
        "document": ["input[placeholder*='CPF' i]", "input[name='cpf']", "input[id*='cpf' i]"],
        "birth_date": ["input[placeholder*='Nascimento' i]", "input[name*='nascimento' i]", "input[id*='nascimento' i]"],
        "submit": ["button:has-text('Consultar Certidão')"],
        "result_table": ["table:has-text('Relação das certidões emitidas')", "table tbody tr"],
        "latest_second_copy": ["table tbody tr:first-child td:last-child button", "table tbody tr:first-child td:last-child a"],
        "captcha_recaptcha": ["div.g-recaptcha", "iframe[src*='recaptcha']"],
    },
    "fgts": {
        "execution_mode": "VISÍVEL",
        "file_id": "fgts_crf",
        "url": "https://consulta-crf.caixa.gov.br/consulta-crf",
        "document_type_input": [
            "input#dsc-isf-0",
            "role=combobox[name='Tipo de Inscrição Tipo de Inscrição']",
        ],
        "document_type": [
            "select[id='mainForm:tipoEstabelecimento']",
            "select[name='mainForm:tipoEstabelecimento']",
        ],
        "document": [
            "input#dsc-itf-0",
            "role=textbox[name='Inscrição']",
            "input[name='mainForm:txtInscricao1']",
            "input[id='mainForm:txtInscricao1']",
            "input[name='inscricao' i]",
            "input[formcontrolname='inscricao' i]",
            "input[aria-label='Inscrição' i]",
            "input[placeholder*='12.345.678/0001-00' i]",
        ],
        "uf": ["select[name='mainForm:uf']", "select[id='mainForm:uf']"],
        "submit": [
            "dsc-button#consultar-button",
            "input[name='mainForm:btnConsultar']",
            "input[id='mainForm:btnConsultar']",
            "role=button[name='Consultar']",
            "button:has-text('Consultar')",
            "input[value='Consultar']",
        ],
        "certificate_link": [
            "a.caixa-link:has-text('Certificado de Regularidade do FGTS - CRF')",
            "a:has-text('Certificado de Regularidade do FGTS - CRF')",
            "a:has-text('Obtenha o Certificado')",
        ],
        "visualize": [
            "button.btn-visualizar",
            "input[type='button'][value='Visualizar']",
            "button:has-text('Visualizar')",
        ],
        "print": ["input[value='Imprimir']", "button:has-text('Imprimir')"],
        "digits_only": True,
    },
    "cndt": {
        "execution_mode": "VISÍVEL/CAPTCHA",
        "file_id": "cndt",
        "url": "https://cndt-certidao.tst.jus.br/",
        "entry": [
            "a[href*='gerarCertidao']",
            "a:has-text('Emitir Certidão')",
            "button:has-text('Emitir Certidão')",
            "input[value='Emitir Certidão']",
        ],
        "document": ["#cpfCnpj", "input[name='cpfCnpj']"],
        "submit": ["#botao-emitir", "input[type='submit'][value='Emitir Certidão']"],
        "success_notice": ["text=Certidão EMITIDA com sucesso", "text=Certidão emitida com sucesso"],
        "captcha_image": ["img[alt*='Captcha' i]", "img#captchaImg"],
        "captcha_input": ["#captcha-resposta", "input[name='resposta']"],
        "result_download": ["a:has-text('Baixar Certidão')", "a[href$='.pdf']", "button:has-text('Baixar Certidão')"],
    },
    "inelegibilidade_cnj": {
        "execution_mode": "VISÍVEL",
        "file_id": "cnj_improbidade",
        "url": "https://www.cnj.jus.br/improbidade_adm/consultar_requerido.php?validar=form",
        "document": [
            "#num_cpf_cnpj",
            "input[name*='cpf' i]",
            "input[id*='cpf' i]",
            "input[name*='cnpj' i]",
            "input[id*='cnpj' i]",
            "input[type='text']",
        ],
        "person_type": {
            "CNPJ": ["#tipoPessoaJuridica"],
            "CPF": ["#tipoPessoaFisica"],
        },
        # O portal só revela o botão "Gerar Certidão Negativa" depois que
        # "Pesquisar" executa a consulta e a tabela de resultados é renderizada.
        "search": [
            "input[value='Pesquisar']",
            "input[type='submit'][value*='Pesquisar' i]",
            "button:has-text('Pesquisar')",
        ],
        "submit": [
            "#btnCertidaoNegativa",
            "input[value*='Gerar Certidão Negativa' i]",
            "button:has-text('Gerar Certidão Negativa')",
        ],
        "result_url": "/certidao.php",
        "format_document": True,
        "captcha_image": ["img[src*='captcha' i]"],
        "captcha_input": ["input[name='captcha']"],
    },
    "ceis_cgu": {
        "execution_mode": "VISÍVEL/CAPTCHA",
        "file_id": "cgu_certidoes",
        "url": "https://certidoes.cgu.gov.br/",
        "entry": ["a[href='/consulta-certidao']"],
        "private_entity": ["label.custom-control-label:has-text('Ente Privado')", "input[type='radio'][value='0']"],
        "negative_certificate": ["input[type='checkbox'][value='8']", "input[type='checkbox']"],
        "document": ["#cpfCnpj", "input[id*='cpf' i]", "input[id*='cnpj' i]", "input[name='cpfCnpj']"],
        "submit": ["button:has-text('Consultar')"],
        "captcha_recaptcha": ["iframe[src*='recaptcha']", "div.g-recaptcha"],
        "result_url": "/resultado-consulta-responsabilizacao/",
        "certificate_button": ["button:has-text('Certidão')"],
    },
    "cartao_cnpj": {
        "execution_mode": "VISÍVEL/CAPTCHA",
        "file_id": "receita_cnpj_comprovante",
        "url": "https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/",
        "document": ["input[mask='AA.AAA.AAA/AAAA-AA']", "input[maxlength='18']", "input[id*='cnpj' i]", "input[name='cnpj']"],
        "submit": ["input[value='CONSULTAR']", "button:has-text('CONSULTAR')"],
        "captcha_hcaptcha": ["iframe[title*='hCaptcha' i]", "iframe[src*='hcaptcha' i]"],
        "result_url": "/comprovante",
    },
    "tcu_inidoneos": {
        "execution_mode": "VISÍVEL",
        "file_id": "tcu_licitantes",
        "url": "https://certidoes.apps.tcu.gov.br/emitir-certidao-inidoneos",
        "document": ["input[type='text']", "input[name='cpfCnpj']", "input[id*='cpfCnpj' i]"],
        "cpf_toggle": ["button[aria-label='Alternar consulta por CPF']", "button:has-text('CPF')"],
        "submit": ["button:has-text('Emitir certidão')"],
        "result_notice": ["text=Certidão emitida com sucesso"],
        "download_button": [
            "button[aria-label*='Baixar certidão em PDF' i]",
            "button:has-text('Baixar Certidão')",
        ],
    },
    "simples_nacional": {
        "execution_mode": "VISÍVEL",
        "file_id": "simples_nacional",
        "url": "https://www8.receita.fazenda.gov.br/simplesnacional/aplicacoes.aspx?id=21",
        "document": ["#Cnpj", "input[name='Cnpj']", "input[id*='cnpj' i]", "input[name*='cnpj' i]"],
        "submit": ["input[value='Consultar']", "button:has-text('Consultar')"],
        "result_notice": ["#btnMaisInfo", "#GerarPDF", "text=Situação Atual"],
        "token_error_notice": [
            "text=Impedido por proteção Captcha",
            "text=Erro na validação do Token",
        ],
        "token_error_retries": 1,
        "more_info": ["#btnMaisInfo", "button:has-text('Mais informações')", "a:has-text('Mais informações')"],
        "more_info_loading": [
            "#btnMaisInfo ~ .fa-spin",
            "#btnMaisInfo + .fa-spin",
            ".fa-spin:visible",
            ".fa-spinner:visible",
            ".glyphicon-refresh:visible",
            ".spinner-border:visible",
            "[role='progressbar']:visible",
            "[aria-busy='true']:visible",
        ],
        "generate_pdf": ["#GerarPDF", "button:has-text('Gerar PDF')", "a:has-text('Gerar PDF')"],
        "more_info_min_wait_ms": 3000,
        "more_info_timeout_ms": 30000,
        "captcha_hcaptcha": ["iframe[title*='hCaptcha' i]", "iframe[src*='hcaptcha' i]"],
    },
}


def _apply_certidoes_rules(flows: dict[str, dict]) -> dict[str, dict]:
    configured = load_certidoes_config().get("portais", [])
    if not isinstance(configured, list):
        return flows
    for portal in configured:
        if not isinstance(portal, dict):
            continue
        flow_code = _SITE_FLOW_ALIASES.get(portal.get("id"), portal.get("id"))
        flow = flows.get(flow_code)
        if flow is None:
            continue
        execution_mode = portal.get("modo")
        if execution_mode in {"INTERNO", "VISÍVEL", "VISÍVEL/CAPTCHA", "TOKEN"}:
            flow["execution_mode"] = execution_mode
        flow["implemented"] = portal.get("implementado") is True
        url = portal.get("url_inicial")
        if isinstance(url, str) and url:
            flow["url"] = url
        selectors = portal.get("seletores")
        if not isinstance(selectors, dict):
            continue
        selector_map = {
            "link_pessoa_juridica": "entry",
            "campo_cnpj": "document",
            "campo_cpf": "document",
            "campo_documento": "document",
            "campo_inscricao": "document",
            "tipo_inscricao": "document_type_input",
            "campo_uf": "uf",
            "campo_data_nascimento": "birth_date",
            "link_emitir": "entry",
            "botao_emitir": "submit",
            "botao_emitir_certidao": "emit",
            "botao_emitir_nova_certidao": "emit_new",
            "botao_consultar_certidao": "consult",
            # A consulta por período usa o mesmo botão Consultar Certidão:
            # as datas são preenchidas pelo próprio portal e não são alteradas.
            "botao_consultar_periodo": "consult",
            "segunda_via_mais_recente": "latest_second_copy",
            "segunda_via": "latest_second_copy",
            "resultado_emissao": "result_notice",
            "download_pdf": "result_download",
            "botao_pesquisar": "search",
            "botao_certidao_negativa": "submit",
            "botao_consultar": "submit",
            "link_crf": "certificate_link",
            "botao_visualizar": "visualize",
            "botao_imprimir": "print",
            "radio_privado": "private_entity",
            "link_emitir_publico": "entry",
            "checkbox_cert": "negative_certificate",
            "iframe_captcha": "captcha_recaptcha",
            "iframe_hcaptcha": "captcha_hcaptcha",
            "botao_toggle_cpf": "cpf_toggle",
            "botao_baixar": "download_button",
            "botao_mais_info": "more_info",
            "botao_gerar_pdf": "generate_pdf",
            "marcador_resultado": "result_notice",
        }
        for config_key, flow_key in selector_map.items():
            selector = selectors.get(config_key)
            if isinstance(selector, str) and selector:
                configured_selectors = [part.strip() for part in selector.split(",") if part.strip()]
                flow[flow_key] = list(dict.fromkeys([*configured_selectors, *flow.get(flow_key, [])]))
    return flows


SITE_FLOWS = _apply_certidoes_rules(SITE_FLOWS)

# Ordem oficial das certidões de CNPJ (a linha de CPF fica de fora):
# 1 SICAF, 2 CADIN, 3 RECEITA CNPJ, 4 FGTS, 5 CNDT, 6 INELEGIBILIDADE/CNJ,
# 7 CEIS/CGU, 8 CARTÃO CNPJ, 9 TCU, 10 SIMPLES NACIONAL.
CNPJ_CERTIDAO_ORDER: dict[str, int] = {
    "sicaf": 1,
    "cadin": 2,
    "receita_inss_cnpj": 3,
    "fgts": 4,
    "cndt": 5,
    "inelegibilidade_cnj": 6,
    "ceis_cgu": 7,
    "cartao_cnpj": 8,
    "tcu_inidoneos": 9,
    "simples_nacional": 10,
}


def _flow_code_for(site_code: str) -> str:
    return _SITE_FLOW_ALIASES.get(site_code, site_code)


def output_pdf_name(site_code: str, documento_tipo: str | None) -> str:
    """Nome canônico do PDF de um portal: `{n}_{file_id}.pdf` nas consultas de CNPJ.

    A numeração segue a ordem oficial das certidões de CNPJ; consultas de CPF e a
    certidão de CPF mantêm o nome `{file_id}.pdf` sem prefixo.
    """
    flow_code = _flow_code_for(site_code)
    flow = SITE_FLOWS.get(flow_code, {})
    file_id = flow.get("file_id", flow_code)
    number = CNPJ_CERTIDAO_ORDER.get(flow_code)
    if number is not None and str(documento_tipo or "").strip().upper() == "CNPJ":
        return f"{number}_{file_id}.pdf"
    return f"{file_id}.pdf"


def resolve_site_pdf(directory: Path, site_code: str, documento_tipo: str | None) -> Path | None:
    """Localiza o PDF de um portal aceitando o nome numerado e o legado `{file_id}.pdf`."""
    flow_code = _flow_code_for(site_code)
    file_id = SITE_FLOWS.get(flow_code, {}).get("file_id", flow_code)
    expected = directory / output_pdf_name(site_code, documento_tipo)
    if expected.is_file():
        return expected
    legacy = directory / f"{file_id}.pdf"
    if legacy.is_file():
        return legacy
    matches = sorted(
        (candidate for candidate in directory.glob(f"*{file_id}.pdf") if candidate.is_file()),
        key=lambda candidate: candidate.name.casefold(),
    )
    return matches[0] if matches else None


_CDP_CONNECT_TIMEOUT_MS = 20_000
_CDP_CONNECT_LOCK_TIMEOUT_SECONDS = 65
_CDP_CONNECT_LOCK = threading.Lock()
_VISIBLE_TAB_LOCK_TIMEOUT_SECONDS = 300
_VISIBLE_AUTOMATION_LOCK = threading.Lock()
_VISIBLE_TAB_LOCKS: dict[str, threading.Lock] = {}
_VISIBLE_TAB_LOCKS_GUARD = threading.Lock()

CaptchaHandler = Callable[..., str | None]
StatusHandler = Callable[[str, str, str | None], None]


class SiteAutomationError(RuntimeError):
    pass


class _RetryableReceitaQueryError(SiteAutomationError):
    def __init__(self, reason: str, message: str):
        super().__init__(message)
        self.reason = reason


def _safe_error_detail(error: Exception) -> str:
    detail = str(error)
    detail = re.sub(r"\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}", "[CNPJ]", detail)
    detail = re.sub(r"\d{3}\.\d{3}\.\d{3}-\d{2}", "[CPF]", detail)
    detail = re.sub(r"(?<!\d)\d{11,14}(?!\d)", "[documento]", detail)
    return f"{type(error).__name__}: {detail}"[:400]


def _is_cdp_available(cdp_url: str) -> bool:
    endpoint = cdp_url.rstrip("/") + "/json/version"
    try:
        with urllib_request.urlopen(endpoint, timeout=2) as response:
            return response.status == 200
    except Exception:
        return False


def _candidate_browser_paths() -> list[str]:
    explicit_path = get_env_var("CERTHUB_BROWSER_PATH", "").strip()
    candidates: list[str] = []
    if explicit_path:
        candidates.append(explicit_path)

    if os.name == "nt":
        names = [
            "msedge.exe", "microsoft-edge", "msedge",
            "chrome.exe", "google-chrome", "chrome",
            "chromium.exe", "chromium",
        ]
        prefixes = [
            os.environ.get("LOCALAPPDATA"),
            os.environ.get("PROGRAMFILES"),
            os.environ.get("PROGRAMFILES(X86)"),
        ]
        for prefix in prefixes:
            if prefix:
                candidates.extend(
                    [
                        str(Path(prefix) / "Microsoft" / "Edge" / "Application" / name)
                        for name in ("msedge.exe",)
                    ]
                )
                candidates.extend(
                    [
                        str(Path(prefix) / "Google" / "Chrome" / "Application" / name)
                        for name in ("chrome.exe",)
                    ]
                )
                candidates.extend(
                    [
                        str(Path(prefix) / "Chromium" / "Application" / name)
                        for name in ("chrome.exe",)
                    ]
                )
    else:
        names = [
            "google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
            "microsoft-edge", "msedge",
        ]
    for name in names:
        resolved = shutil.which(name)
        if resolved:
            candidates.append(resolved)
    return list(dict.fromkeys(candidates))


def _start_visible_browser_for_cdp(cdp_url: str) -> bool:
    if _is_cdp_available(cdp_url):
        return True

    if get_env_var("CERTHUB_AUTO_START_BROWSER", "true").strip().lower() not in {"1", "true", "yes", "on"}:
        return False

    browser_candidates = _candidate_browser_paths()
    if not browser_candidates:
        return False

    parsed_cdp_url = urlparse(cdp_url)
    if parsed_cdp_url.hostname not in {"127.0.0.1", "localhost", "::1"}:
        return False
    port = parsed_cdp_url.port or 9222

    launched = False
    for browser_path in browser_candidates:
        try:
            browser_name = Path(browser_path).stem.lower()
            profile_dir = resolve_project_path(
                f"data/browser-profiles/sigi-visible-{browser_name}-{port}-isolated"
            )
            profile_dir.mkdir(parents=True, exist_ok=True)
            command = [
                browser_path,
                f"--remote-debugging-port={port}",
                "--remote-debugging-address=127.0.0.1",
                "--remote-allow-origins=*",
                f"--user-data-dir={profile_dir}",
                "--profile-directory=Profile 1",
                "--new-window",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-notifications",
                "--disable-translate",
                "--disable-features=Translate,TranslateUI",
                "--lang=pt-BR",
            ]
            subprocess.Popen(
                command,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                stdin=subprocess.DEVNULL,
                close_fds=True,
            )
            launched = True
            break
        except OSError:
            continue

    if not launched:
        return False

    deadline = time.monotonic() + 25
    while time.monotonic() < deadline:
        if _is_cdp_available(cdp_url):
            return True
        time.sleep(0.5)
    return False


def _connect_with_cdp_fallback(playwright, cdp_url: str):
    if not _CDP_CONNECT_LOCK.acquire(timeout=_CDP_CONNECT_LOCK_TIMEOUT_SECONDS):
        raise SiteAutomationError(
            "Outra conexão com o navegador ainda está sendo iniciada. "
            "Aguarde e tente novamente."
        )
    try:
        if not _is_cdp_available(cdp_url) and not _start_visible_browser_for_cdp(cdp_url):
            raise SiteAutomationError(
                "O navegador não está acessível via CDP e o SIGi não conseguiu iniciá-lo. "
                "Verifique se Edge/Chrome está instalado, se CERTHUB_BROWSER_PATH aponta para o "
                "executável e se o backend está na sessão interativa do operador."
            )
        try:
            return playwright.chromium.connect_over_cdp(
                cdp_url,
                timeout=_CDP_CONNECT_TIMEOUT_MS,
            )
        except Exception as error:
            if "ECONNREFUSED" in str(error).upper():
                if _start_visible_browser_for_cdp(cdp_url):
                    try:
                        return playwright.chromium.connect_over_cdp(
                            cdp_url,
                            timeout=_CDP_CONNECT_TIMEOUT_MS,
                        )
                    except Exception as retry_error:
                        raise SiteAutomationError(
                            "O navegador do SIGi foi iniciado, mas o Playwright não conseguiu conectar ao "
                            f"endpoint CDP {cdp_url}. Verifique se a janela está responsiva."
                        ) from retry_error
                raise SiteAutomationError(
                    "O navegador não estava acessível via CDP. O SIGi tentou abrir uma janela visível "
                    f"com perfil próprio no endpoint {cdp_url}, mas não conseguiu iniciar o navegador. "
                    "Verifique se Edge/Chrome está instalado e se CERTHUB_BROWSER_PATH aponta para o executável. "
                    "Em servidor sem área de trabalho, execute o backend na sessão interativa do operador."
                ) from error
            if "TIMEOUT" in str(error).upper():
                raise SiteAutomationError(
                    f"A conexão com o Chrome via CDP excedeu {_CDP_CONNECT_TIMEOUT_MS // 1000} segundos. "
                    "Verifique se o navegador está responsivo e tente novamente."
                ) from error
            raise
    finally:
        _CDP_CONNECT_LOCK.release()


def _visible_tab_lock(site_code: str) -> threading.Lock:
    with _VISIBLE_TAB_LOCKS_GUARD:
        return _VISIBLE_TAB_LOCKS.setdefault(site_code, threading.Lock())


def _mark_visible_page(page, site_code: str) -> None:
    marker = json.dumps("sigi-certidoes:" + site_code)
    page.evaluate(f"window.name = {marker}")


def _new_visible_page(context, site_code: str, flow: dict):
    marker = f"sigi-certidoes:{site_code}"
    portal_host = urlparse(flow["url"]).netloc
    available_pages = [page for page in context.pages if not page.is_closed()]

    for page in available_pages:
        try:
            if page.evaluate("window.name") == marker:
                return page
        except Exception:
            continue

    for page in available_pages:
        try:
            page_name = page.evaluate("window.name")
            page_host = urlparse(page.url).netloc
            if not page_name and page_host == portal_host:
                _mark_visible_page(page, site_code)
                return page
        except Exception:
            continue

    page = context.new_page()
    _mark_visible_page(page, site_code)
    return page


def _visible_locator(page, selectors: list[str]):
    scopes = [page]
    try:
        scopes.extend(frame for frame in page.frames if frame != page.main_frame)
    except Exception:
        pass
    for scope in scopes:
        for selector in selectors:
            locator = scope.locator(selector)
            try:
                for index in range(locator.count()):
                    candidate = locator.nth(index)
                    if candidate.is_visible():
                        return candidate
            except Exception:
                continue
    return None


def _wait_for_visible_locator(page, selectors: list[str], timeout_ms: int = 15000):
    deadline = time.monotonic() + timeout_ms / 1000
    while time.monotonic() < deadline:
        locator = _visible_locator(page, selectors)
        if locator is not None:
            return locator
        page.wait_for_timeout(250)
    return None


def _captcha_kind(page, flow: dict) -> tuple[str, str] | None:
    for kind, key in (("imagem", "captcha_image"), ("recaptcha", "captcha_recaptcha"), ("hcaptcha", "captcha_hcaptcha")):
        selectors = flow.get(key, [])
        locator = _visible_locator(page, selectors) if selectors else None
        if locator is not None:
            return kind, selectors[0]
    return None


def _has_hcaptcha_frame(page) -> bool:
    """Detect hCaptcha even when its invisible challenge iframe is not visible yet."""
    for frame in getattr(page, "frames", []):
        try:
            if "hcaptcha" in frame.url.lower():
                return True
            if frame.locator(
                "iframe[title*='hCaptcha' i], iframe[src*='hcaptcha' i], .h-captcha, .hcaptcha-box"
            ).count():
                return True
        except Exception:
            continue
    return False


def _formatted_document(document: str) -> str:
    if len(document) == 14:
        return f"{document[:2]}.{document[2:5]}.{document[5:8]}/{document[8:12]}-{document[12:]}"
    if len(document) == 11:
        return f"{document[:3]}.{document[3:6]}.{document[6:9]}-{document[9:]}"
    return document


def _wait_for_receita_state(
    page,
    flow: dict,
    expected: str,
    on_status: StatusHandler,
    on_captcha: CaptchaHandler,
    timeout_ms: int = 60000,
) -> str:
    deadline = time.monotonic() + timeout_ms / 1000
    while time.monotonic() < deadline:
        if expected == "valid_or_result":
            if _visible_locator(page, flow["valid_certificate_notice"]) is not None:
                return "valid_certificate"
            if _visible_locator(page, flow["result_notice"]) is not None:
                return "result"
        else:
            selectors = flow["result_notice"]
            if _visible_locator(page, selectors) is not None:
                return "result"
        captcha = _captcha_kind(page, flow)
        if captcha is not None:
            if flow.get("execution_mode") == "INTERNO":
                raise SiteAutomationError(
                    "Desafio inesperado em portal INTERNO; consulta interrompida sem abrir janela nem contornar CAPTCHA."
                )
            on_status("receita_inss_cnpj", "aguardando_captcha", None)
            _handle_human_captcha(page, "receita_inss_cnpj", flow, captcha, on_captcha)
            on_status("receita_inss_cnpj", "rodando", None)
        page.wait_for_timeout(200)
    if expected == "valid_or_result":
        raise SiteAutomationError(
            f"A Receita não mostrou o aviso de certidão válida nem o resultado em {timeout_ms // 1000}s."
        )
    raise SiteAutomationError(
        f"A Receita não confirmou a emissão da certidão em {timeout_ms // 1000}s."
    )


def _prepare_site_entry(page, flow: dict) -> None:
    entry_selectors = flow.get("entry", [])
    if not entry_selectors:
        return
    entry_locator = _visible_locator(page, entry_selectors)
    if entry_locator is not None:
        _click_with_retry(page, entry_locator)


def _wait_for_locator_after_refresh(page, flow: dict, selectors: list[str], timeout_ms: int = 15000):
    locator = _wait_for_visible_locator(page, selectors, timeout_ms=timeout_ms)
    if locator is not None:
        return locator

    page.goto(flow["url"], wait_until="domcontentloaded", timeout=60000)
    _dismiss_cookie_consent(page)
    _prepare_site_entry(page, flow)
    return _wait_for_visible_locator(page, selectors, timeout_ms=timeout_ms)


def _dismiss_cookie_consent(page, timeout_ms: int = 0) -> None:
    selectors = [
        "[role='dialog'] button:has-text('Aceitar')",
        "[role='dialog'] a:has-text('Aceitar')",
        "button:has-text('Aceitar cookies')",
        "a:has-text('Aceitar cookies')",
    ]
    if timeout_ms:
        selector_group = ", ".join(selectors)
        try:
            page.locator(selector_group).wait_for(state="visible", timeout=timeout_ms)
        except PlaywrightTimeoutError:
            pass
    consent = _visible_locator(
        page,
        selectors,
    )
    if consent is not None:
        _click_with_retry(page, consent)


def _route_matches_url_fragment(url: str, fragment: str) -> bool:
    route = url.split("#", 1)[-1].split("?", 1)[0].rstrip("/")
    expected = fragment.split("?", 1)[0].rstrip("/")
    return bool(expected) and route.endswith(expected)


def _click_with_retry(page, locator):
    for attempt in range(2):
        page_url = page.url
        body_text = page.locator("body").inner_text()
        try:
            locator.click()
        except PlaywrightTimeoutError as error:
            if attempt:
                raise SiteAutomationError("O clique no portal falhou após uma nova tentativa.") from error
            page.wait_for_timeout(2000)
            if (
                page.url != page_url
                or page.locator("body").inner_text() != body_text
                or not locator.is_visible()
            ):
                raise
            continue
        page.wait_for_timeout(2000)
        return


def _install_portal_dialog_handler(page, site_code: str, on_status: StatusHandler) -> None:
    def close_blocking_dialog(dialog) -> None:
        if dialog.type == "alert":
            dialog.accept()
        else:
            dialog.dismiss()
        on_status(
            site_code,
            "rodando",
            "Uma janela de diálogo do portal foi fechada para liberar a consulta.",
        )

    page.on("dialog", close_blocking_dialog)


def _run_fgts_macro(page, flow: dict, document: str, target: Path) -> None:
    portal_error = _fgts_portal_error(page)
    if portal_error:
        raise SiteAutomationError(portal_error)

    digits = re.sub(r"\D", "", document)
    if len(digits) == 11:
        document_type = "CPF"
    elif len(digits) == 14:
        document_type = "CNPJ"
    else:
        raise SiteAutomationError("FGTS: informe um CPF com 11 dígitos ou CNPJ com 14 dígitos.")

    custom_type = _wait_for_visible_locator(
        page,
        flow.get("document_type_input", []),
        timeout_ms=10000,
    )
    if custom_type is not None:
        selected_type = custom_type.input_value().strip().upper()
        if selected_type != document_type:
            _click_with_retry(page, custom_type)
            option = _wait_for_visible_locator(
                page,
                [f"role=option[name='{document_type}']"],
                timeout_ms=5000,
            )
            if option is None:
                raise SiteAutomationError(f"Opção {document_type} do FGTS não localizada.")
            _click_with_retry(page, option)
            if custom_type.input_value().strip().upper() != document_type:
                raise SiteAutomationError(f"O FGTS não selecionou {document_type}.")
    else:
        type_locator = None
        scopes = [page]
        try:
            scopes.extend(frame for frame in page.frames if frame != page.main_frame)
        except Exception:
            pass
        for scope in scopes:
            for selector in flow.get("document_type", []):
                matches = scope.locator(selector)
                try:
                    for index in range(matches.count()):
                        candidate = matches.nth(index)
                        selected_label = candidate.evaluate(
                            "element => element.options?.[element.selectedIndex]?.textContent?.trim() || ''"
                        )
                        if str(selected_label).strip().casefold() != document_type.casefold():
                            candidate.select_option(label=document_type)
                            selected_label = candidate.evaluate(
                                "element => element.options?.[element.selectedIndex]?.textContent?.trim() || ''"
                            )
                        if str(selected_label).strip().casefold() == document_type.casefold():
                            type_locator = candidate
                            break
                except Exception:
                    continue
                if type_locator is not None:
                    break
            if type_locator is not None:
                break
        if type_locator is None:
            raise SiteAutomationError("Lista Tipo de Inscrição do FGTS não localizada.")

    document_locator = _wait_for_fgts_inscription_locator(page, flow["document"])
    if document_locator is None:
        raise SiteAutomationError("Campo Inscrição do FGTS não localizado.")
    document_locator.fill(re.sub(r"\D", "", document))

    uf_locator = _visible_locator(page, flow["uf"])
    if uf_locator is not None and uf_locator.input_value():
        uf_locator.select_option("")

    consult_button = _visible_locator(page, flow["submit"])
    if consult_button is None:
        raise SiteAutomationError("Botão Consultar do FGTS não localizado.")
    _click_with_retry(page, consult_button)

    deadline = time.monotonic() + 25000 / 1000
    certificate_link = None
    while time.monotonic() < deadline:
        certificate_link = _visible_locator(page, flow["certificate_link"])
        if certificate_link is not None:
            break
        portal_error = _fgts_portal_error(page)
        if portal_error:
            raise SiteAutomationError(portal_error)
        page.wait_for_timeout(250)
    if certificate_link is None:
        raise SiteAutomationError("O FGTS não apresentou link para o Certificado de Regularidade.")
    _click_with_retry(page, certificate_link)

    visualize_button = _wait_for_visible_locator(page, flow["visualize"], timeout_ms=10000)
    if visualize_button is None:
        raise SiteAutomationError("Botão Visualizar do certificado FGTS não localizado.")
    page.evaluate("window.print = () => {}; ")
    _click_with_retry(page, visualize_button)

    print_button = _visible_locator(page, flow.get("print", []))
    if print_button is not None:
        _click_with_retry(page, print_button)
    page.pdf(path=str(target), format="A4", print_background=True, prefer_css_page_size=True)
    _validate_pdf_file(target, "FGTS")


def _wait_for_fgts_inscription_locator(page, selectors: list[str], timeout_ms: int = 15000):
    deadline = time.monotonic() + timeout_ms / 1000
    label = re.compile(r"^Inscrição(?:\s*\*)?$", re.IGNORECASE)
    while time.monotonic() < deadline:
        labeled_input = page.get_by_label(label)
        if labeled_input.count() == 1 and labeled_input.is_visible():
            return labeled_input
        locator = _visible_locator(page, selectors)
        if locator is not None:
            return locator
        page.wait_for_timeout(250)
    return None


def _wait_for_url_fragment(page, fragment: str, site_name: str, timeout_ms: int = 15000) -> None:
    deadline = time.monotonic() + timeout_ms / 1000
    while time.monotonic() < deadline:
        if fragment in page.url:
            return
        page.wait_for_timeout(200)
    raise SiteAutomationError(f"{site_name}: o portal não avançou para a etapa esperada ({fragment}).")


def _click_required(page, selectors: list[str], error_message: str):
    locator = _wait_for_visible_locator(page, selectors)
    if locator is None:
        raise SiteAutomationError(error_message)
    _click_with_retry(page, locator)
    return locator


def _required_locator(page, selectors: list[str], error_message: str):
    locator = _wait_for_visible_locator(page, selectors)
    if locator is None:
        raise SiteAutomationError(error_message)
    return locator


def _save_page_as_pdf(page, target: Path, site_name: str) -> None:
    try:
        page.pdf(path=str(target), format="A4", print_background=True)
    except Exception as error:
        raise SiteAutomationError(f"{site_name}: não foi possível gerar o PDF da página oficial.") from error
    _validate_pdf_file(target, site_name)


def _wait_for_manual_pdf(
    page, target: Path, site_code: str, site_name: str, on_status, instruction: str
) -> None:
    """Wait for an operator-saved official PDF in this consultation's folder."""
    on_status(site_code, "rodando", instruction)
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        try:
            if target.is_file() and target.stat().st_size >= 8:
                _validate_pdf_file(target, site_name)
                return
        except OSError:
            pass
        page.wait_for_timeout(500)
    raise SiteAutomationError(
        f"{site_name}: PDF manual não foi salvo em até cinco minutos. "
        f"Salve como {target.name} na pasta desta sessão."
    )


def _validate_pdf_file(target: Path, site_name: str) -> None:
    if not target.is_file() or target.stat().st_size < 8 or target.read_bytes()[:5] != b"%PDF-":
        target.unlink(missing_ok=True)
        raise SiteAutomationError(f"{site_name}: a saída não é um PDF válido.")


def _write_pdf_response(response, target: Path, site_name: str) -> bool:
    """Save an official PDF returned directly or base64-wrapped in a JSON response."""
    try:
        headers = response.headers
        content_type = headers.get("content-type", "").lower()
        body = response.body()
        if body.startswith(b"%PDF-"):
            target.write_bytes(body)
            _validate_pdf_file(target, site_name)
            return True
        if "json" not in content_type:
            return False
        payload = json.loads(body)
    except Exception:
        return False

    def find_pdf_data(value):
        if isinstance(value, dict):
            for key, item in value.items():
                if key.lower() in {"pdf", "pdf_base64", "conteudopdf", "arquivo_pdf"} and isinstance(item, str):
                    encoded = item.partition(",")[2] if item.startswith("data:") else item
                    try:
                        decoded = base64.b64decode(encoded, validate=True)
                    except (ValueError, binascii.Error):
                        continue
                    if decoded.startswith(b"%PDF-"):
                        return decoded
                nested = find_pdf_data(item)
                if nested is not None:
                    return nested
        elif isinstance(value, list):
            for item in value:
                nested = find_pdf_data(item)
                if nested is not None:
                    return nested
        return None

    pdf_bytes = find_pdf_data(payload)
    if pdf_bytes is None:
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(pdf_bytes)
    _validate_pdf_file(target, site_name)
    return True


def _is_cnj_certificate_page(candidate, source_page, initial_url: str, flow: dict, document_digits: str) -> bool:
    result_url = flow.get("result_url")
    if result_url and result_url in candidate.url:
        return True
    if candidate is source_page and candidate.url == initial_url:
        return False

    text = candidate.locator("body").inner_text()
    normalized_text = "".join(
        character
        for character in unicodedata.normalize("NFKD", text).casefold()
        if not unicodedata.combining(character)
    )
    text_digits = re.sub(r"\D", "", text)
    return (
        "cadastro nacional de condenacoes civeis" in normalized_text
        and "certidao negativa" in normalized_text
        and document_digits in text_digits
    )


def _download_from_click(page, locator, target: Path, site_name: str, timeout_ms: int = 15000) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    responses = []

    def collect_response(response):
        responses.append(response)

    page.on("response", collect_response)
    try:
        try:
            with page.expect_download(timeout=timeout_ms) as download_info:
                _click_with_retry(page, locator)
            download_info.value.save_as(target)
        except PlaywrightTimeoutError as error:
            for response in reversed(responses):
                if _write_pdf_response(response, target, site_name):
                    return
            raise SiteAutomationError(f"{site_name}: o portal não iniciou o download do PDF.") from error
        try:
            _validate_pdf_file(target, site_name)
        except SiteAutomationError:
            for response in reversed(responses):
                if _write_pdf_response(response, target, site_name):
                    return
            raise
    finally:
        try:
            page.remove_listener("response", collect_response)
        except Exception:
            pass


def _handle_visible_captcha_if_present(
    page,
    site_code: str,
    flow: dict,
    on_status: StatusHandler,
    on_captcha: CaptchaHandler,
) -> bool:
    captcha = _captcha_kind(page, flow)
    if captcha is None:
        return False
    if flow.get("execution_mode") == "INTERNO":
        if site_code == "simples_nacional" and captcha[0] == "hcaptcha":
            raise SiteAutomationError(
                "Simples Nacional: a Receita apresentou hCaptcha. A consulta headless foi interrompida; "
                "não tentamos resolver nem contornar o desafio e nenhum PDF foi emitido."
            )
        raise SiteAutomationError(
            "Desafio inesperado em portal INTERNO; consulta interrompida sem abrir janela nem contornar CAPTCHA."
        )
    on_status(site_code, "aguardando_captcha", None)
    _handle_human_captcha(page, site_code, flow, captcha, on_captcha)
    on_status(site_code, "rodando", None)
    return True


def _run_receita_cpf_macro(
    page,
    flow: dict,
    document: str,
    birth_date: str,
    target: Path,
) -> None:
    document_locator = _wait_for_visible_locator(page, flow["document"])
    birth_date_locator = _wait_for_visible_locator(page, flow["birth_date"])
    if document_locator is None or birth_date_locator is None:
        raise SiteAutomationError("Receita CPF: campo CPF/data de nascimento não localizado.")
    document_locator.fill(_formatted_document(re.sub(r"\D", "", document)))
    parsed_birth_date = datetime.strptime(birth_date, "%Y-%m-%d")
    birth_date_type = (birth_date_locator.get_attribute("type") or "text").casefold()
    birth_date_value = (
        parsed_birth_date.strftime("%Y-%m-%d")
        if birth_date_type == "date"
        else parsed_birth_date.strftime("%d/%m/%Y")
    )
    birth_date_locator.fill(birth_date_value)
    if birth_date_locator.input_value() != birth_date_value:
        raise SiteAutomationError(
            "Receita CPF: o campo não aceitou a data de nascimento; "
            "a consulta foi interrompida antes da emissão."
        )

    initial_consult = _wait_for_visible_locator(page, flow["submit"])
    if initial_consult is None:
        raise SiteAutomationError("Receita CPF: botão Consultar Certidão não localizado na tela inicial.")
    _click_with_retry(page, initial_consult)
    _wait_for_url_fragment(page, "/cpf/consultar", "Receita CPF", timeout_ms=30000)

    consult_period = _wait_for_visible_locator(page, flow["submit"])
    if consult_period is None:
        raise SiteAutomationError("Receita CPF: botão Consultar Certidão do período não localizado.")
    _click_with_retry(page, consult_period)
    _wait_for_url_fragment(page, "/cpf/consultar/resultado", "Receita CPF", timeout_ms=30000)

    download_button = _wait_for_visible_locator(page, flow["latest_second_copy"], timeout_ms=30000)
    if download_button is None:
        raise SiteAutomationError("Receita CPF: ação 2ª Via da certidão mais recente não encontrada.")
    _download_from_click(page, download_button, target, "Receita CPF")


def _run_receita_cnpj_macro(
    page,
    flow: dict,
    document: str,
    target: Path,
    on_status: StatusHandler | None = None,
    on_captcha: CaptchaHandler | None = None,
    operator_assisted: bool = False,
) -> None:
    """Run the Receita CNPJ query flow without falling through to a different issuance path."""
    captcha_handled = False

    def query_date_form_is_visible(page) -> bool:
        start_date = _visible_locator(page, flow.get("query_form_start_date", []))
        end_date = _visible_locator(page, flow.get("query_form_end_date", []))
        return start_date is not None and end_date is not None

    def wait_for_query_stage(
        page,
        fragment: str,
        timeout_ms: int,
        timeout_message: str,
        stage_is_visible,
    ) -> None:
        nonlocal captcha_handled

        def retryable_portal_error(message: str) -> _RetryableReceitaQueryError | None:
            normalized_message = message.casefold()
            safe_feedback = _safe_error_detail(RuntimeError(message)).partition(": ")[2]
            route = str(page.url).split("#", 1)[-1].split("?", 1)[0].rstrip("/")
            safe_route = _safe_error_detail(RuntimeError(route)).partition(": ")[2]
            if "023" in normalized_message:
                return _RetryableReceitaQueryError(
                    "023",
                    "Receita CNPJ: portal oficial retornou erro 023. "
                    f"Mensagem oficial: {safe_feedback}. Nenhum PDF foi emitido.",
                )
            if "please try again" not in normalized_message and (
                "não foi possível concluir" not in normalized_message
                and "nao foi possivel concluir" not in normalized_message
            ):
                return None
            reason = "try_again" if "please try again" in normalized_message else "portal_error"
            return _RetryableReceitaQueryError(
                reason,
                "Receita CNPJ: o portal oficial solicitou tentar novamente. "
                f"Mensagem oficial: {safe_feedback}. Rota atual: {safe_route or '(sem rota)'}. "
                "Nenhuma data foi alterada e nenhuma emissão alternativa foi iniciada.",
            )

        deadline = time.monotonic() + timeout_ms / 1000
        pending_retryable_error = None
        while time.monotonic() < deadline:
            _dismiss_cookie_consent(page)
            if not captcha_handled and on_captcha is not None:
                captcha_handled = _handle_visible_captcha_if_present(
                    page, "receita_inss_cnpj", flow, on_status or (lambda *_args: None), on_captcha
                )
            if _route_matches_url_fragment(page.url, fragment) or stage_is_visible(page):
                return
            error_notice = _visible_locator(page, flow.get("query_error", []))
            if error_notice is not None:
                try:
                    error_text = error_notice.inner_text()
                except Exception:
                    error_text = ""
                retryable_error = retryable_portal_error(error_text)
                if retryable_error is not None:
                    raise retryable_error
                raise SiteAutomationError(
                    "Receita CNPJ: o portal oficial informou que não foi possível concluir a consulta. "
                    "Nenhum PDF foi emitido."
                )
            feedback = _visible_locator(page, flow.get("query_feedback", []))
            if feedback is not None:
                try:
                    feedback_text = " ".join(feedback.inner_text().split())
                except Exception:
                    feedback_text = ""
                if feedback_text:
                    retryable_error = retryable_portal_error(feedback_text)
                    if retryable_error is not None:
                        pending_retryable_error = retryable_error
                        page.wait_for_timeout(250)
                        continue
                    safe_feedback = _safe_error_detail(RuntimeError(feedback_text)).partition(": ")[2]
                    route = str(page.url).split("#", 1)[-1].split("?", 1)[0].rstrip("/")
                    safe_route = _safe_error_detail(RuntimeError(route)).partition(": ")[2]
                    raise SiteAutomationError(
                        "Receita CNPJ: o portal oficial não avançou para /cnpj/consultar. "
                        f"Mensagem oficial: {safe_feedback}. Rota atual: {safe_route or '(sem rota)'}. "
                        "Nenhuma data foi alterada e nenhuma emissão alternativa foi iniciada."
                    )
            page.wait_for_timeout(250)
        if pending_retryable_error is not None:
            raise pending_retryable_error
        raise SiteAutomationError(timeout_message)

    _dismiss_cookie_consent(page, timeout_ms=1500)
    document_locator = _wait_for_locator_after_refresh(
        page,
        flow,
        flow["document"],
        timeout_ms=flow.get("document_timeout_ms", 15000),
    )
    if document_locator is None:
        raise SiteAutomationError(
            "Receita CNPJ: campo CNPJ não localizado mesmo após atualizar a página; "
            "verifique se uma janela de diálogo está bloqueando o portal ou se o formulário mudou."
        )
    _dismiss_cookie_consent(page)
    document_locator.fill(_formatted_document(re.sub(r"\D", "", document)))

    if operator_assisted:
        page.bring_to_front()

        def click_and_wait_for_assisted_stage(
            fragment: str,
            timeout_ms: int,
            timeout_message: str,
            stage_is_visible,
            stage_name: str,
        ) -> None:
            retries = {
                "023": max(0, int(flow.get("query_023_retries", 2))),
                "try_again": max(0, int(flow.get("query_try_again_retries", 1))),
                "portal_error": max(0, int(flow.get("query_portal_error_retries", 1))),
            }
            delays_ms = {
                "023": max(0, int(flow.get("query_023_retry_delay_ms", 60000))),
                "try_again": max(0, int(flow.get("query_try_again_retry_delay_ms", 60000))),
                "portal_error": max(0, int(flow.get("query_portal_error_retry_delay_ms", 2000))),
            }
            attempts = {reason: 0 for reason in retries}
            while True:
                consult_button = _wait_for_visible_locator(page, flow["consult"], timeout_ms=15000)
                if consult_button is None:
                    raise SiteAutomationError(
                        f"Receita CNPJ: botão Consultar Certidão não localizado na etapa {stage_name}."
                    )
                _dismiss_cookie_consent(page)
                _click_with_retry(page, consult_button)
                try:
                    wait_for_query_stage(
                        page, fragment, timeout_ms, timeout_message, stage_is_visible
                    )
                    return
                except _RetryableReceitaQueryError as error:
                    if attempts[error.reason] >= retries[error.reason]:
                        raise SiteAutomationError(
                            f"{error} O portal não concluiu a consulta após "
                            f"{attempts[error.reason] + 1} tentativa(s); "
                            "nenhuma data foi alterada e nenhuma emissão alternativa foi iniciada."
                        ) from error
                    attempts[error.reason] += 1
                    if on_status is not None:
                        on_status(
                            "receita_inss_cnpj",
                            "rodando",
                            f"Portal Receita solicitou nova tentativa; clique "
                            f"{attempts[error.reason] + 1}/{retries[error.reason] + 1} "
                            f"em {delays_ms[error.reason] // 1000} segundos.",
                        )
                    page.wait_for_timeout(delays_ms[error.reason])

        click_and_wait_for_assisted_stage(
            flow.get("query_url", "/cnpj/consultar"),
            timeout_ms=flow.get("query_form_timeout_ms", 30000),
            timeout_message=(
                "Receita CNPJ: após o primeiro clique em Consultar Certidão, o portal não abriu "
                "a etapa do período; nenhuma data foi alterada."
            ),
            stage_is_visible=query_date_form_is_visible,
            stage_name="inicial",
        )
        # Preserve the portal-provided initial and final dates exactly as displayed.
        click_and_wait_for_assisted_stage(
            flow.get("query_results_url", "/cnpj/consultar/resultado"),
            timeout_ms=flow.get("query_results_timeout_ms", 30000),
            timeout_message=(
                "Receita CNPJ: após o segundo clique em Consultar Certidão, o portal não abriu "
                "os resultados; nenhuma data foi alterada."
            ),
            stage_is_visible=lambda current_page: _visible_locator(
                current_page, flow["latest_second_copy"]
            ) is not None,
            stage_name="período",
        )
    else:
        retries = {
            "023": max(0, int(flow.get("query_023_retries", 2))),
            "try_again": max(0, int(flow.get("query_try_again_retries", 1))),
            "portal_error": max(0, int(flow.get("query_portal_error_retries", 1))),
        }
        retry_delays_ms = {
            "023": max(0, int(flow.get("query_023_retry_delay_ms", 60000))),
            "try_again": max(0, int(flow.get("query_try_again_retry_delay_ms", 60000))),
            "portal_error": max(0, int(flow.get("query_portal_error_retry_delay_ms", 2000))),
        }
        attempts = {reason: 0 for reason in retries}
        while True:
            consult_button = _wait_for_visible_locator(page, flow["consult"], timeout_ms=15000)
            if consult_button is None:
                raise SiteAutomationError("Receita CNPJ: botão Consultar Certidão não localizado.")
            _dismiss_cookie_consent(page)
            _click_with_retry(page, consult_button)

            try:
                wait_for_query_stage(
                    page,
                    flow.get("query_url", "/cnpj/consultar"),
                    timeout_ms=flow.get("query_form_timeout_ms", 30000),
                    timeout_message=(
                        "Receita CNPJ: após a primeira consulta, o portal não abriu a rota /cnpj/consultar "
                        "nem apresentou os campos de período. Nenhuma data foi alterada e nenhuma emissão "
                        "alternativa foi iniciada."
                    ),
                    stage_is_visible=query_date_form_is_visible,
                )

                # O portal já carrega Data Inicial/Data Final preenchidas por padrão;
                # não preencher nem alterar esses campos. Apenas consultar.
                consult_again = _wait_for_visible_locator(page, flow["consult"], timeout_ms=15000)
                if consult_again is None:
                    raise SiteAutomationError(
                        "Receita CNPJ: botão da segunda consulta não localizado na etapa /cnpj/consultar."
                    )
                _click_with_retry(page, consult_again)

                wait_for_query_stage(
                    page,
                    flow.get("query_results_url", "/cnpj/consultar/resultado"),
                    timeout_ms=flow.get("query_results_timeout_ms", 30000),
                    timeout_message=(
                        "Receita CNPJ: após a segunda consulta, o portal não abriu "
                        "/cnpj/consultar/resultado; nenhuma emissão alternativa foi iniciada."
                    ),
                    stage_is_visible=lambda current_page: _visible_locator(
                        current_page, flow["latest_second_copy"]
                    ) is not None,
                )
                break
            except _RetryableReceitaQueryError as error:
                if attempts[error.reason] >= retries[error.reason]:
                    if error.reason == "023" and retries[error.reason]:
                        raise SiteAutomationError(
                            f"Receita CNPJ: portal oficial retornou erro 023 após "
                            f"{attempts[error.reason] + 1} tentativa(s); "
                            "o serviço não concluiu a consulta. Nenhum PDF foi emitido."
                        ) from error
                    if error.reason == "try_again":
                        raise SiteAutomationError(
                            f"{error} O portal não concluiu a consulta após "
                            f"{attempts[error.reason] + 1} tentativa(s); nenhum PDF foi emitido."
                        ) from error
                    raise
                attempts[error.reason] += 1
                retry_delay_ms = retry_delays_ms[error.reason] * attempts[error.reason]
                if on_status is not None:
                    if error.reason == "023":
                        status_message = (
                            f"Portal Receita retornou erro 023; tentativa "
                            f"{attempts[error.reason] + 1}/{retries[error.reason] + 1} "
                            f"em {retry_delay_ms // 1000} segundos."
                        )
                    else:
                        status_message = (
                            f"Portal Receita solicitou nova tentativa; tentativa "
                            f"{attempts[error.reason] + 1}/{retries[error.reason] + 1} "
                            f"em {retry_delay_ms // 1000} segundos."
                        )
                    on_status("receita_inss_cnpj", "rodando", status_message)
                page.wait_for_timeout(retry_delay_ms)
                page.goto(flow["url"], wait_until="domcontentloaded", timeout=60000)

    download_button = _wait_for_visible_locator(page, flow["latest_second_copy"], timeout_ms=15000)
    if download_button is None:
        raise SiteAutomationError("Receita CNPJ: ação '2ª Via' da certidão mais recente não localizada.")
    _download_from_click(page, download_button, target, "Receita CNPJ")


def _run_cndt_macro(page, flow: dict, document: str, target: Path, on_status, on_captcha) -> None:
    document_locator = _wait_for_visible_locator(
        page,
        flow["document"],
        timeout_ms=flow.get("document_timeout_ms", 30000),
    )
    if document_locator is None:
        raise SiteAutomationError(
            "CNDT: o formulário do serviço oficial não respondeu em cndt-certidao.tst.jus.br "
            "ou o campo CPF/CNPJ mudou; nenhuma emissão foi iniciada."
        )
    document_locator.fill(_formatted_document(re.sub(r"\D", "", document)))

    downloads: queue.Queue = queue.Queue()

    def collect_download(download) -> None:
        downloads.put(download)

    page.on("download", collect_download)
    try:
        page.bring_to_front()
        on_status(
            "cndt",
            "aguardando_captcha",
            "Documento preenchido. Resolva o CAPTCHA e clique em 'Emitir Certidão'; "
            "o download oficial será salvo automaticamente nesta consulta.",
        )
        deadline = time.monotonic() + 300
        while time.monotonic() < deadline:
            try:
                download = downloads.get_nowait()
            except queue.Empty:
                page.wait_for_timeout(250)
                continue
            try:
                download.save_as(target)
            except Exception as error:
                raise SiteAutomationError(
                    "CNDT: não foi possível salvar o download oficial na pasta da consulta."
                ) from error
            _validate_pdf_file(target, "CNDT")
            return
        raise SiteAutomationError(
            "CNDT: nenhum download foi recebido em até cinco minutos. "
            "Resolva o CAPTCHA, clique em 'Emitir Certidão' e aguarde o download."
        )
    finally:
        page.remove_listener("download", collect_download)


def _run_cgu_macro(page, flow: dict, document: str, target: Path, on_status, on_captcha) -> None:
    try:
        login_required = "Para continuar, é necessário fazer o login" in page.locator("body").inner_text()
    except Exception:
        login_required = False
    if login_required or "/signin" in page.url:
        raise SiteAutomationError("CGU: o portal oficial exige sessão autenticada. Entre no portal e execute novamente; não foram enviados dados nem emitida certidão.")
    _click_required(page, flow["private_entity"], "CGU: opção Ente Privado não encontrada.")
    checkbox = _visible_locator(page, flow["negative_certificate"])
    if checkbox is None:
        raise SiteAutomationError("CGU: seleção da Certidão Negativa Correcional não encontrada.")
    label = page.locator("label:has-text('Certidão Negativa Correcional')").first
    if label.count() and label.is_visible():
        _click_with_retry(page, label)
    else:
        checkbox.check()
    document_locator = _wait_for_visible_locator(page, flow["document"])
    if document_locator is None:
        raise SiteAutomationError("CGU: campo CPF/CNPJ não localizado.")
    document_locator.fill(re.sub(r"\D", "", document))
    _click_required(page, flow["submit"], "CGU: botão Consultar não localizado.")
    _handle_visible_captcha_if_present(page, "ceis_cgu", flow, on_status, on_captcha)
    _wait_for_url_fragment(page, flow["result_url"], "CGU", timeout_ms=20000)
    certificate_button = _visible_locator(page, flow["certificate_button"])
    if certificate_button is None:
        raise SiteAutomationError("CGU: botão Certidão não encontrado na página de resultados.")
    page.bring_to_front()
    on_status("ceis_cgu", "rodando", "Na aba oficial da CGU, clique em Certidão e salve manualmente o PDF na pasta da sessão.")
    _wait_for_manual_pdf(
        page,
        target,
        "ceis_cgu",
        "CGU",
        on_status,
        f"Salve a certidão oficial da CGU como {target.name} na pasta mostrada no card 'Pasta da sessão'.",
    )


def _run_cartao_cnpj_macro(page, flow: dict, document: str, target: Path, on_status, on_captcha) -> None:
    document_locator = _wait_for_visible_locator(page, flow["document"])
    if document_locator is None:
        raise SiteAutomationError("Comprovante CNPJ: campo CNPJ não localizado.")
    document_locator.fill(re.sub(r"\D", "", document))
    _handle_visible_captcha_if_present(page, "cartao_cnpj", flow, on_status, on_captcha)
    _click_required(page, flow["submit"], "Comprovante CNPJ: botão CONSULTAR não localizado.")
    if _handle_visible_captcha_if_present(page, "cartao_cnpj", flow, on_status, on_captcha):
        _click_required(page, flow["submit"], "Comprovante CNPJ: botão CONSULTAR sumiu após resolver o CAPTCHA.")
    _wait_for_url_fragment(page, flow["result_url"], "Comprovante CNPJ", timeout_ms=20000)
    page.bring_to_front()
    _wait_for_manual_pdf(
        page,
        target,
        "cartao_cnpj",
        "Comprovante CNPJ",
        on_status,
        f"Na página oficial do comprovante, use a opção de baixar/imprimir e salve como {target.name} na pasta mostrada no card 'Pasta da sessão'.",
    )


def _run_tcu_macro(page, flow: dict, document: str, document_type: str, target: Path) -> None:
    if document_type == "CPF":
        _click_required(page, flow["cpf_toggle"], "TCU: opção CPF não localizada.")
    document_locator = _wait_for_visible_locator(page, flow["document"])
    if document_locator is None:
        raise SiteAutomationError("TCU: campo CPF/CNPJ não localizado.")
    document_locator.fill(re.sub(r"\D", "", document))
    _click_required(page, flow["submit"], "TCU: botão Emitir certidão não localizado.")
    if _wait_for_visible_locator(page, flow.get("result_notice", []), timeout_ms=20000) is None:
        raise SiteAutomationError("TCU: a confirmação de certidão emitida não apareceu.")
    download_button = _wait_for_visible_locator(page, flow["download_button"], timeout_ms=20000)
    if download_button is None:
        raise SiteAutomationError("TCU: botão Baixar Certidão não apareceu após a consulta.")
    _download_from_click(page, download_button, target, "TCU")


def _run_cnj_macro(page, flow: dict, document: str, target: Path) -> None:
    document_digits = re.sub(r"\D", "", document)
    document_type = "CPF" if len(document_digits) == 11 else "CNPJ" if len(document_digits) == 14 else None
    if document_type is None:
        raise SiteAutomationError("CNJ: o documento deve conter 11 dígitos para CPF ou 14 para CNPJ.")
    _click_required(
        page,
        flow["person_type"][document_type],
        f"CNJ: opção {document_type} não localizada.",
    )

    document_locator = _wait_for_locator_after_refresh(
        page,
        flow,
        flow["document"],
        timeout_ms=flow.get("document_timeout_ms", 15000),
    )
    if document_locator is None:
        raise SiteAutomationError("CNJ: campo CPF/CNPJ não localizado.")
    document_locator.fill(_formatted_document(document_digits))

    search_locator = _wait_for_visible_locator(page, flow["search"])
    if search_locator is None:
        raise SiteAutomationError("CNJ: botão Pesquisar não localizado.")
    _click_with_retry(page, search_locator)

    certificate_button = _wait_for_visible_locator(page, flow["submit"])
    if certificate_button is None:
        raise SiteAutomationError("CNJ: botão Gerar Certidão Negativa não apareceu após a pesquisa.")

    downloads = []
    responses = []
    popup_pages = []
    invalid_download = False

    def collect_download(download):
        downloads.append(download)

    def collect_response(response):
        responses.append(response)

    def collect_popup(popup):
        popup_pages.append(popup)
        popup.on("download", collect_download)
        popup.on("response", collect_response)

    initial_url = page.url
    page.on("download", collect_download)
    page.on("response", collect_response)
    page.on("popup", collect_popup)
    try:
        deadline = time.monotonic() + 20000 / 1000
        saved_downloads = 0
        certificate_page = None
        clicked = False
        try:
            with page.expect_download(timeout=8000) as download_info:
                _click_with_retry(page, certificate_button)
                clicked = True
        except PlaywrightTimeoutError:
            if not clicked:
                raise SiteAutomationError(
                    "CNJ: não foi possível clicar em Gerar Certidão Negativa."
                )
        else:
            try:
                download_info.value.save_as(target)
                _validate_pdf_file(target, "CNJ")
                return
            except SiteAutomationError:
                invalid_download = True
        saved_downloads = len(downloads)
        while time.monotonic() < deadline:
            for response in reversed(responses):
                if _write_pdf_response(response, target, "CNJ"):
                    return
            while saved_downloads < len(downloads):
                download = downloads[saved_downloads]
                saved_downloads += 1
                try:
                    download.save_as(target)
                    _validate_pdf_file(target, "CNJ")
                    return
                except SiteAutomationError:
                    invalid_download = True
            certificate_page = next(
                (
                    candidate
                    for candidate in [*popup_pages, page]
                    if _is_cnj_certificate_page(
                        candidate,
                        page,
                        initial_url,
                        flow,
                        document_digits,
                    )
                ),
                None,
            )
            if certificate_page is not None:
                break
            page.wait_for_timeout(250)

        if certificate_page is None:
            for response in reversed(responses):
                if _write_pdf_response(response, target, "CNJ"):
                    return
            while saved_downloads < len(downloads):
                download = downloads[saved_downloads]
                saved_downloads += 1
                try:
                    download.save_as(target)
                    _validate_pdf_file(target, "CNJ")
                    return
                except SiteAutomationError:
                    invalid_download = True
        if certificate_page is None and not invalid_download and page.url == flow["url"]:
            raise SiteAutomationError("CNJ: o portal não abriu a certidão após clicar em Gerar Certidão Negativa.")
        if certificate_page is None:
            if invalid_download:
                raise SiteAutomationError(
                    "CNJ: o download do portal não é PDF e a página oficial da certidão para impressão não apareceu."
                )
            raise SiteAutomationError("CNJ: o portal não apresentou a página oficial da certidão.")
        page_text = certificate_page.locator("body").inner_text()
        if "apresentou um erro ao processar sua solicitação" in page_text.casefold():
            raise SiteAutomationError("CNJ: o portal informou erro ao gerar a certidão.")
        _save_page_as_pdf(certificate_page, target, "CNJ")
    finally:
        page.remove_listener("download", collect_download)
        page.remove_listener("response", collect_response)
        page.remove_listener("popup", collect_popup)
        for popup in popup_pages:
            popup.remove_listener("download", collect_download)
            popup.remove_listener("response", collect_response)


def _run_simples_nacional_macro(page, flow: dict, document: str, target: Path, on_status, on_captcha) -> None:
    document_locator = _wait_for_visible_locator(page, flow["document"])
    if document_locator is None:
        raise SiteAutomationError("Simples Nacional: campo CNPJ não localizado.")
    document_locator.fill(re.sub(r"\D", "", document))
    _handle_visible_captcha_if_present(page, "simples_nacional", flow, on_status, on_captcha)
    captcha_handled = False
    result_found = False
    token_error_retries = max(0, int(flow.get("token_error_retries", 1)))
    token_error_attempts = 0
    while True:
        _click_required(page, flow["submit"], "Simples Nacional: botão Consultar não localizado.")
        captcha_handled = _handle_visible_captcha_if_present(
            page, "simples_nacional", flow, on_status, on_captcha
        ) or captcha_handled
        retry_requested = False
        result_deadline = time.monotonic() + flow.get("result_timeout_ms", 20000) / 1000
        while time.monotonic() < result_deadline:
            if _visible_locator(page, flow["result_notice"]) is not None:
                result_found = True
                break
            token_error = _visible_locator(page, flow.get("token_error_notice", []))
            if token_error is not None:
                if token_error_attempts >= token_error_retries:
                    raise SiteAutomationError(
                        "Simples Nacional: a Receita rejeitou novamente o token do CAPTCHA "
                        "após consultar. Nenhum PDF foi emitido."
                    )
                token_error_attempts += 1
                if on_status is not None:
                    on_status(
                        "simples_nacional",
                        "rodando",
                        "A Receita rejeitou o token do CAPTCHA; tentando Consultar novamente.",
                    )
                retry_requested = True
                break
            if not captcha_handled:
                captcha_handled = _handle_visible_captcha_if_present(
                    page, "simples_nacional", flow, on_status, on_captcha
                )
            if not captcha_handled and _has_hcaptcha_frame(page):
                if flow.get("execution_mode") == "INTERNO":
                    raise SiteAutomationError(
                        "Simples Nacional: a Receita carregou um iframe hCaptcha durante a consulta "
                        "headless; a consulta foi interrompida sem tentar resolver ou contornar o desafio."
                    )
            page.wait_for_timeout(250)
        if result_found:
            break
        if retry_requested:
            continue
        break
    if not result_found:
        if captcha_handled and _has_hcaptcha_frame(page):
            raise SiteAutomationError(
                "Simples Nacional: o portal manteve o hCaptcha após a confirmação humana e não apresentou "
                "o resultado dentro do prazo. Nenhum PDF foi emitido."
            )
        raise SiteAutomationError(
            "Simples Nacional: o portal não mostrou 'Situação Atual' após Consultar. "
            "A consulta não avançou para o resultado e nenhum PDF foi emitido."
        )
    more_info = _visible_locator(page, flow["more_info"])
    if more_info is not None:
        _click_with_retry(page, more_info)
        page.wait_for_timeout(flow.get("more_info_min_wait_ms", 3000))
        loading_deadline = time.monotonic() + flow.get("more_info_timeout_ms", 30000) / 1000
        loading_cleared_at = None
        while time.monotonic() < loading_deadline:
            if _visible_locator(page, flow.get("more_info_loading", [])) is None:
                if loading_cleared_at is None:
                    loading_cleared_at = time.monotonic()
                elif time.monotonic() - loading_cleared_at >= 1:
                    break
            else:
                loading_cleared_at = None
            page.wait_for_timeout(250)
        else:
            if _visible_locator(page, flow.get("more_info_loading", [])) is not None:
                raise SiteAutomationError(
                    "Simples Nacional: 'Mais informações' continuou carregando após "
                    f"{flow.get('more_info_timeout_ms', 30000) // 1000} segundos; "
                    "a geração do PDF foi interrompida."
                )
    generate_pdf = _visible_locator(page, flow["generate_pdf"])
    if generate_pdf is None:
        _save_page_as_pdf(page, target, "Resultado oficial do Simples Nacional")
        return
    _download_from_click(page, generate_pdf, target, "Simples Nacional")


def _run_sicaf_token_flow(page, document: str, target: Path, on_status, on_captcha) -> None:
    on_status("sicaf", "aguardando_captcha", "Autentique com certificado digital/token e deixe a certidão aberta para impressão.")
    answer = on_captcha("sicaf", "token", None, None)
    if answer is None:
        raise SiteAutomationError("SICAF: autenticação por certificado/token não foi concluída em cinco minutos.")
    on_status("sicaf", "rodando", None)
    try:
        page_text = page.locator("body").inner_text().lower()
    except Exception as error:
        raise SiteAutomationError("SICAF: não foi possível validar a página após a autenticação.") from error
    page_digits = re.sub(r"\D", "", page_text)
    if "certid" not in page_text or re.sub(r"\D", "", document) not in page_digits:
        raise SiteAutomationError("SICAF: autenticação confirmada, mas nenhuma tela de certidão está aberta; não será exportado o painel inicial.")
    _save_page_as_pdf(page, target, "SICAF")


def _fgts_portal_error(page) -> str | None:
    try:
        title = page.title()
        body = page.locator("body").inner_text()
    except Exception:
        return None

    title_lower = title.lower()
    body_lower = body.lower()

    if "shieldsquare" in title_lower or "shieldsquare" in body_lower or "bot protection" in body_lower:
        return (
            "Portal FGTS bloqueado pela proteção anti-bot do site da Caixa (ShieldSquare). "
            "Use o navegador do operador conectado via CDP e acesse a página manualmente; "
            "não é possível continuar em headless."
        )

    if "azion" not in title_lower or not re.search(r"Status Code\s*504", body, re.IGNORECASE):
        return None
    request_id = re.search(r"Request ID\s*([a-f0-9]+)", body, re.IGNORECASE)
    request_detail = f" Solicitação: {request_id.group(1)}." if request_id else ""
    return f"Portal FGTS indisponível: a Azion retornou HTTP 504.{request_detail}"


def _prepare_site_submission(
    page, flow: dict, site_code: str
):
    if site_code == "inelegibilidade_cnj":
        # Fluxo do portal: preencher o documento → Pesquisar → aguardar a tabela
        # de resultados, que é quem libera o botão Gerar Certidão Negativa.
        search_selectors = flow.get("search", [])
        search_locator = _visible_locator(page, search_selectors) if search_selectors else None
        if search_locator is not None:
            _click_with_retry(page, search_locator)
        submit_locator = _wait_for_visible_locator(page, flow["submit"])
        if submit_locator is None:
            raise SiteAutomationError("O CNJ não disponibilizou o botão Gerar Certidão Negativa.")
        return submit_locator

    submit_locator = _visible_locator(page, flow["submit"])
    if submit_locator is None:
        raise SiteAutomationError("Botão de emissão não localizado; o portal pode ter alterado o formulário.")
    return submit_locator


def _handle_human_captcha(
    page,
    site_code: str,
    flow: dict,
    captcha: tuple[str, str],
    captcha_handler: CaptchaHandler,
) -> None:
    kind, _selector = captcha
    image_base64 = None
    input_selector = None

    page.bring_to_front()
    answer = captcha_handler(site_code, kind, image_base64, input_selector)
    if answer is None:
        raise SiteAutomationError("O captcha não foi resolvido dentro do prazo.")

    if kind == "token":
        return

    if kind == "imagem":
        input_locator = _visible_locator(page, flow.get("captcha_input", []))
        if input_locator is None or not input_locator.input_value().strip():
            raise SiteAutomationError("Confirme o CAPTCHA somente depois de resolvê-lo na aba oficial do portal.")
        return

    # reCAPTCHA/hCaptcha are completed in the visible portal window; tokens are never injected.
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        response_selectors = [
            "textarea[name='g-recaptcha-response']",
            "textarea[name='h-captcha-response']",
            "textarea[name='altcha-response']",
        ]
        scopes = [page]
        try:
            scopes.extend(frame for frame in page.frames if frame != page.main_frame)
        except Exception:
            pass
        response_present = False
        for scope in scopes:
            for selector in response_selectors:
                try:
                    fields = scope.locator(selector)
                    for index in range(fields.count()):
                        if fields.nth(index).input_value().strip():
                            response_present = True
                            break
                except Exception:
                    continue
                if response_present:
                    break
            if response_present:
                break
        if response_present:
            return
        page.wait_for_timeout(500)
    raise SiteAutomationError("O desafio interativo não foi concluído no portal.")


def run_site(
    consultation_id: str,
    site_code: str,
    document: str,
    on_status: StatusHandler,
    on_captcha: CaptchaHandler,
    output_root: Path | str | None = None,
    headless: bool | None = None,
    additional_data: dict | None = None,
) -> dict:
    if sync_playwright is None:
        raise SiteAutomationError(
            "Playwright indisponível no ambiente atual: a automação do navegador foi bloqueada pelo Windows "
            "(dependência nativa greenlet/playwright). A API pode iniciar, mas a execução dos portais precisa "
            "do módulo liberado antes de usar a consulta automatizada."
        ) from _PLAYWRIGHT_IMPORT_ERROR

    flow = SITE_FLOWS.get(site_code)
    if flow is None:
        raise SiteAutomationError(f"Portal não configurado: {site_code}")
    execution_mode = flow.get("execution_mode", "INTERNO")

    target_root = (
        create_consultation_directory(re.sub(r"\D", "", document))[0]
        if output_root is None
        else resolve_project_path(output_root)
    )
    target_root.mkdir(parents=True, exist_ok=True)
    target = target_root / output_pdf_name(
        site_code,
        "CNPJ" if len(re.sub(r"\D", "", document)) == 14 else "CPF",
    )
    target.parent.mkdir(parents=True, exist_ok=True)
    browser = None
    context = None
    page = None
    owns_browser = execution_mode == "INTERNO"
    visible_automation_lock = None
    visible_tab_lock = None

    try:
        if execution_mode == "VISÍVEL":
            on_status(
                site_code,
                "rodando",
                "Aguardando a liberação do Chrome para evitar conflito entre portais.",
            )
            if not _VISIBLE_AUTOMATION_LOCK.acquire(
                timeout=_VISIBLE_TAB_LOCK_TIMEOUT_SECONDS
            ):
                raise SiteAutomationError(
                    "A fila de automação visível do Chrome permaneceu ocupada por mais de "
                    f"{_VISIBLE_TAB_LOCK_TIMEOUT_SECONDS // 60} minutos. Tente novamente."
                )
            visible_automation_lock = _VISIBLE_AUTOMATION_LOCK
        if execution_mode in {"VISÍVEL", "VISÍVEL/CAPTCHA", "TOKEN"}:
            visible_tab_lock = _visible_tab_lock(site_code)
            if not visible_tab_lock.acquire(timeout=_VISIBLE_TAB_LOCK_TIMEOUT_SECONDS):
                raise SiteAutomationError(
                    f"O portal {site_code} continua ocupado em sua aba fixa há mais de "
                    f"{_VISIBLE_TAB_LOCK_TIMEOUT_SECONDS // 60} minutos. Tente novamente."
                )
        with sync_playwright() as playwright:
            if execution_mode in {"VISÍVEL", "VISÍVEL/CAPTCHA", "TOKEN"}:
                cdp_url = get_env_var("CERTHUB_CDP_URL", "") or "http://127.0.0.1:9222"
                try:
                    browser = _connect_with_cdp_fallback(playwright, cdp_url)
                except Exception as error:
                    if "ECONNREFUSED" in str(error).upper():
                        raise SiteAutomationError(
                            "Chrome do operador não está acessível via CDP. Inicie o Chrome com "
                            "--remote-debugging-port=9222 ou ajuste CERTHUB_CDP_URL para a porta configurada; "
                            "depois tente novamente."
                        ) from error
                    raise
                if not browser.contexts:
                    raise SiteAutomationError("O navegador conectado por CDP não possui um contexto ativo.")
                context = browser.contexts[0]
                page = _new_visible_page(context, site_code, flow)
            else:
                browser = playwright.chromium.launch(headless=True)
                context = browser.new_context(accept_downloads=True, locale="pt-BR")
                page = context.new_page()
            on_status(site_code, "rodando", None)
            pdf_responses = []

            def collect_pdf_response(response):
                pdf_responses.append(response)

            if site_code in {"receita_inss_cnpj", "inelegibilidade_cnj"}:
                _install_portal_dialog_handler(page, site_code, on_status)
            page.on("response", collect_pdf_response)
            page.goto(flow["url"], wait_until="domcontentloaded", timeout=60000)
            if execution_mode in {"VISÍVEL", "VISÍVEL/CAPTCHA", "TOKEN"}:
                _mark_visible_page(page, site_code)
            _dismiss_cookie_consent(page)
            _prepare_site_entry(page, flow)

            if site_code == "sicaf":
                _run_sicaf_token_flow(page, document, target, on_status, on_captcha)
                return _build_pdf_result(site_code, flow, target)

            if site_code == "receita_inss_cpf":
                birth_date = (additional_data or {}).get("data_nascimento", "")
                if not birth_date:
                    raise SiteAutomationError("Receita CPF: a data de nascimento é obrigatória.")
                _run_receita_cpf_macro(page, flow, document, birth_date, target)
                return _build_pdf_result(site_code, flow, target)

            if site_code == "receita_inss_cnpj":
                _run_receita_cnpj_macro(
                    page,
                    flow,
                    document,
                    target,
                    on_status,
                    on_captcha,
                    operator_assisted=bool((additional_data or {}).get("operator_assisted")),
                )
                return _build_pdf_result(site_code, flow, target)

            if site_code == "cndt":
                _run_cndt_macro(page, flow, document, target, on_status, on_captcha)
                return _build_pdf_result(site_code, flow, target)

            if site_code == "ceis_cgu":
                _run_cgu_macro(page, flow, document, target, on_status, on_captcha)
                return _build_pdf_result(site_code, flow, target)

            if site_code == "cartao_cnpj":
                _run_cartao_cnpj_macro(page, flow, document, target, on_status, on_captcha)
                return _build_pdf_result(site_code, flow, target)

            if site_code == "tcu_inidoneos":
                _run_tcu_macro(page, flow, document, (additional_data or {}).get("tipo", "CNPJ"), target)
                return _build_pdf_result(site_code, flow, target)

            if site_code == "inelegibilidade_cnj":
                _run_cnj_macro(page, flow, document, target)
                return _build_pdf_result(site_code, flow, target)

            if site_code == "simples_nacional":
                _run_simples_nacional_macro(page, flow, document, target, on_status, on_captcha)
                return _build_pdf_result(site_code, flow, target)

            if site_code == "fgts":
                _run_fgts_macro(page, flow, document, target)
                _validate_pdf_file(target, "FGTS")
                return _build_pdf_result(site_code, flow, target)

            document_locator = _wait_for_locator_after_refresh(
                page,
                flow,
                flow["document"],
                timeout_ms=flow.get("document_timeout_ms", 15000),
            )
            if document_locator is None:
                raise SiteAutomationError(
                    "Campo CPF/CNPJ não localizado mesmo após atualizar a página; "
                    "verifique se uma janela de diálogo está bloqueando o portal ou se o formulário mudou."
                )
            document_value = re.sub(r"\D", "", document) if flow.get("digits_only") else _formatted_document(document) if flow.get("format_document") else document
            document_locator.fill(document_value)

            captcha = _captcha_kind(page, flow)
            if captcha:
                if execution_mode == "INTERNO":
                    raise SiteAutomationError(
                        "Desafio inesperado em portal INTERNO; consulta interrompida sem abrir janela nem contornar CAPTCHA."
                    )
                _handle_human_captcha(page, site_code, flow, captcha, on_captcha)

            submit_locator = _prepare_site_submission(
                page, flow, site_code
            )

            downloaded = None
            for submit_attempt in range(2):
                try:
                    with page.expect_download(timeout=12000) as download_info:
                        _click_with_retry(page, submit_locator)
                    downloaded = download_info.value
                    break
                except PlaywrightTimeoutError:
                    captcha = _captcha_kind(page, flow)
                    if captcha is None:
                        break
                    if execution_mode == "INTERNO":
                        raise SiteAutomationError(
                            "Desafio inesperado em portal INTERNO; consulta interrompida sem abrir janela nem contornar CAPTCHA."
                        )
                    on_status(site_code, "aguardando_captcha", None)
                    _handle_human_captcha(page, site_code, flow, captcha, on_captcha)
                    on_status(site_code, "rodando", None)
                    submit_locator = _visible_locator(page, flow["submit"])
                    if submit_locator is None:
                        break

            suggested_filename = None
            if downloaded is not None:
                downloaded.save_as(target)
                suggested_filename = downloaded.suggested_filename
            else:
                for response in pdf_responses:
                    try:
                        content_type = response.headers.get("content-type", "").lower()
                        if "pdf" not in content_type:
                            continue
                        content = response.body()
                        if content.startswith(b"%PDF-"):
                            target.write_bytes(content)
                            suggested_filename = Path(response.url.split("?", 1)[0]).name or f"{site_code}.pdf"
                            break
                    except Exception:
                        continue
            if suggested_filename is None:
                raise SiteAutomationError("O portal não iniciou o download de uma certidão PDF.")
            if not target.is_file() or target.stat().st_size < 8 or target.read_bytes()[:5] != b"%PDF-":
                target.unlink(missing_ok=True)
                raise SiteAutomationError("O arquivo baixado não é um PDF válido.")

            result = {
                "site_codigo": site_code,
                "site_url": flow["url"],
                "pdf_path": str(target.resolve()),
                "pdf_sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
                "arquivo": target.name,
            }
            return result
    except SiteAutomationError:
        raise
    except Exception as error:
        raise SiteAutomationError(f"Falha ao consultar o portal: {_safe_error_detail(error)}") from error
    finally:
        if owns_browser and context is not None:
            try:
                context.close()
            except Exception:
                pass
        if owns_browser and browser is not None:
            try:
                browser.close()
            except Exception:
                pass
        if visible_tab_lock is not None:
            visible_tab_lock.release()
        if visible_automation_lock is not None:
            visible_automation_lock.release()


def _build_pdf_result(site_code: str, flow: dict, target: Path) -> dict:
    _validate_pdf_file(target, site_code)
    content = target.read_bytes()
    return {
        "site_codigo": site_code,
        "site_url": flow["url"],
        "pdf_path": str(target.resolve()),
        "pdf_sha256": hashlib.sha256(content).hexdigest(),
        "arquivo": target.name,
    }