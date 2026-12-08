"""
pipeline/translator.py — Step 3: Translate teks hasil OCR.

FASE 1: Implementasi stub — return teks asli dengan prefix [TR] biar pipeline
bisa ditest end-to-end tanpa butuh API key. Kalau mau test translate real,
set ENABLE_REAL_TRANSLATE=1 di .env tapi butuh API key valid.

FASE 2: Ganti stub dengan real API call ke OpenRouter.

Interface sengaja dirancang abstrak (TranslatorBase + provider-specific subclass)
biar Fase 2 tinggal tambah implementasi tanpa ubah kode yang manggil.
"""

from __future__ import annotations

import json
import os
import re
import time
from abc import ABC, abstractmethod
from pathlib import Path

from pipeline.ocr import OCRResult


# ----------------------------------------------------------
# Data class
# ----------------------------------------------------------

class TranslationResult:
    """Hasil translate untuk satu bubble."""
    def __init__(
        self,
        bubble_idx: int,
        original: str,
        translated: str,
        target_lang: str,
        font_size_override: int | None = None,
        font_family_override: str | None = None,
        is_bold: bool = False,
        is_italic: bool = False,
        offset_x: int = 0,
        offset_y: int = 0,
        textColor: str | None = None,
        strokeColor: str | None = None,
        rotation: float = 0.0,
    ):
        self.bubble_idx = bubble_idx
        self.original = original
        self.translated = translated
        self.target_lang = target_lang
        self.font_size_override = font_size_override
        self.font_family_override = font_family_override
        self.is_bold = is_bold
        self.is_italic = is_italic
        self.offset_x = offset_x
        self.offset_y = offset_y
        self.textColor = textColor
        self.strokeColor = strokeColor
        self.rotation = rotation


# ----------------------------------------------------------
# Abstract base
# ----------------------------------------------------------

class TranslatorBase(ABC):
    """Interface untuk semua translator. Fase 2 tinggal implement ini."""

    @abstractmethod
    def translate_batch(
        self,
        texts: list[str],
        source_lang: str,
        target_lang: str,
    ) -> list[str]:
        """
        Translate list of texts sekaligus (batch).
        Return list translated texts dengan panjang sama persis dengan input.
        """
        ...


# ----------------------------------------------------------
# Stub translator (Fase 1)
# ----------------------------------------------------------

class StubTranslator(TranslatorBase):
    """
    Translator placeholder untuk Fase 1.
    Return teks asli + prefix [TR] biar pipeline bisa ditest end-to-end.
    
    Kenapa tidak return teks translate sungguhan:
    - Tidak butuh API key
    - Bisa fokus validasi deteksi, OCR, inpaint, render dulu
    - Kalau ada masalah di tahap lain, nggak perlu curiga translate jadi penyebab
    """

    def translate_batch(
        self,
        texts: list[str],
        source_lang: str,
        target_lang: str,
        *,
        glossary_path: str | None = None,
        prompt_mode: str = "v2_universal",
        custom_prompt: str | None = None,
    ) -> list[str]:
        # Prefix per bahasa biar jelas ini stub output
        prefix_map = {"id": "[ID-STUB]", "en": "[EN-STUB]"}
        prefix = prefix_map.get(target_lang, "[STUB]")
        return [f"{prefix} {text}" for text in texts]


# ----------------------------------------------------------
# Real translator (Fase 2 — placeholder kosong)
# ----------------------------------------------------------

class TranslationError(RuntimeError):
    pass


def check_chat_status(status: int):
    if 200 <= status < 300:
        return
    if 300 <= status < 400:
        message = "API mengalihkan permintaan. Gunakan URL chat completions resmi provider."
    else:
        message = {
            401: "API key ditolak.",
            402: "Kredit atau batas pengeluaran tidak mencukupi.",
            403: "Akses provider atau model ditolak.",
            404: "Endpoint atau Model ID tidak ditemukan.",
            429: "Kuota atau batas laju provider tercapai. Coba lagi nanti atau pilih model lain.",
        }.get(status, "Provider gagal memproses permintaan.")
    raise TranslationError(f"HTTP {status}: {message}")


def custom_chat_endpoint(endpoint: str) -> str:
    from urllib.parse import urlsplit

    try:
        url = urlsplit(endpoint.strip())
        if url.scheme not in ("http", "https") or not url.hostname or url.username or url.password or url.fragment:
            raise ValueError
    except ValueError:
        raise TranslationError("Masukkan URL API HTTP(S) yang valid.") from None

    path = url.path.rstrip("/")
    if not path or path.endswith("/v1"):
        path += "/chat/completions"
    return url._replace(path=path).geturl()


class OpenAICompatibleTranslator(TranslatorBase):
    """
    Base class untuk translator yang pakai OpenAI-compatible chat completions API.
    Dipakai OpenRouter, Mistral, OpenAI, dll — beda cuma endpoint, header, default model.

    Subclass tinggal override _endpoint, _default_model, _extra_headers().
    Logic API call (prompt, JSON parsing, fallback) dipusatkan di sini.
    """

    def __init__(self, api_key: str, model: str, endpoint: str):
        self.api_key = api_key
        self.model = model
        self.endpoint = endpoint

    def _extra_headers(self) -> dict:
        """Header tambahan selain Authorization + Content-Type (override di subclass)."""
        return {}

    def _provider_name(self) -> str:
        """Nama provider buat log (override di subclass)."""
        return "OpenAI-compatible"

    def translate_batch(
        self,
        texts: list[str],
        source_lang: str,
        target_lang: str,
        glossary_path: str | None = None,
        prompt_mode: str = "v2_universal",
        custom_prompt: str | None = None,
    ) -> list[str]:
        import requests

        if not texts:
            return []

        from pipeline.prompts import build_system_prompt, load_glossary, _format_glossary

        system_prompt = build_system_prompt(
            source_lang,
            target_lang,
            glossary_path=glossary_path,
            prompt_mode=prompt_mode,
            custom_prompt=custom_prompt
        )

        # Build numbered bubble list so AI understands reading sequence & context
        n = len(texts)
        numbered_bubbles = "\n".join(
            f"[Bubble {i + 1}/{n}]: {t}" for i, t in enumerate(texts)
        )

        if prompt_mode != "custom":
            from pipeline.prompts import LANG_NAMES, load_glossary, _format_glossary
            active_glossary = load_glossary(extra_path=glossary_path)
            glossary_summary = _format_glossary(active_glossary, target_lang=target_lang)

            tgt_full_name = LANG_NAMES.get(target_lang.lower(), target_lang.upper()).upper()

            if target_lang in ("en", "english"):
                double_lock_prefix = (
                    "[CRITICAL DIRECTIVES & GLOSSARY ENFORCER - TARGET LANGUAGE: ENGLISH]\n"
                    "1. OUTPUT MANDATE: TRANSLATE ALL TEXTS 100% INTO NATURAL, FLUID ENGLISH.\n"
                    "2. Sensei / Senpai = MUST REMAIN 'Sensei' / 'Senpai' (DO NOT change to Teacher/Sir/Senior).\n"
                    "3. Honorific suffixes (-san, -kun, -chan, -sama, -dono) = MUST keep hyphen attached to names.\n"
                    f"{glossary_summary}\n\n"
                    f"BUBBLE TEXTS TO TRANSLATE INTO ENGLISH ({n} bubbles in reading order — maintain dialog flow & character consistency):\n"
                    f"RETURN FORMAT: JSON array with exactly {n} strings in the same order.\n"
                )
            elif target_lang in ("id", "indonesia", "indonesian"):
                double_lock_prefix = (
                    "[ATURAN KRUSIAL & GLOSSARY ENFORCER - TARGET BAHASA: INDONESIA]\n"
                    "1. MANDAT KELUARAN: TERJEMAHKAN 100% KE BAHASA INDONESIA LUWES & NATURAL (GAYA SCANLATION KOMIK).\n"
                    "2. Sensei / Senpai = WAJIB tetap 'Sensei' / 'Senpai' (DILARANG KERAS diubah jadi Pak/Guru/Kak/Senior).\n"
                    "3. Sufiks -san, -kun, -chan, -sama, -dono = WAJIB pakai hyphen menempel nama.\n"
                    f"{glossary_summary}\n\n"
                    f"TEKS BUBBLE UNTUK DITERJEMAHKAN KE BAHASA INDONESIA ({n} bubble urutan baca — jaga alur dialog & konsistensi karakter):\n"
                    f"FORMAT BALIKAN: JSON array dengan tepat {n} string dalam urutan yang sama.\n"
                )
            else:
                double_lock_prefix = (
                    f"[CRITICAL DIRECTIVES & GLOSSARY ENFORCER - TARGET LANGUAGE: {tgt_full_name}]\n"
                    f"1. OUTPUT MANDATE: TRANSLATE ALL TEXTS 100% INTO NATURAL, ACCURATE {tgt_full_name}. DO NOT PREPEND TAGS OR LEAVE ORIGINAL UNTRANSLATED TEXT.\n"
                    f"{glossary_summary}\n\n"
                    f"BUBBLE TEXTS TO TRANSLATE INTO {tgt_full_name} ({n} bubbles in reading order — maintain dialog flow & character consistency):\n"
                    f"RETURN FORMAT: JSON array with exactly {n} strings in the same order.\n"
                )
            user_content = double_lock_prefix + numbered_bubbles
        else:
            user_content = numbered_bubbles


        headers = {
            "Content-Type": "application/json",
            **({"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}),
            **self._extra_headers(),
        }

        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
            "temperature": 0.1,
        }

        for attempt in range(3):
            try:
                response = requests.post(
                    self.endpoint, headers=headers, json=payload, timeout=35,
                    allow_redirects=not isinstance(self, CustomEndpointTranslator),
                )
            except requests.RequestException:
                if attempt < 2:
                    time.sleep(1.5)
                    continue
                raise TranslationError("Tidak bisa menghubungi provider. Periksa koneksi dan URL API.") from None

            if response.status_code == 429 and attempt < 2:
                time.sleep((attempt + 1) * 2)
                continue
            check_chat_status(response.status_code)
            try:
                raw_content = response.json()["choices"][0]["message"]["content"].strip()
                if raw_content.startswith("```"):
                    raw_content = raw_content.split("```")[1].strip().removeprefix("json").strip()
                try:
                    result = json.loads(raw_content)
                except json.JSONDecodeError:
                    lines = [line.strip() for line in raw_content.splitlines() if line.strip()]
                    numbered = [re.fullmatch(r"\[Bubble \d+/\d+\]:\s*(.*)", line) for line in lines]
                    result = [match[1] for match in numbered if match] if all(numbered) else None
            except (AttributeError, KeyError, IndexError, TypeError, ValueError):
                result = None
            if isinstance(result, list) and len(result) == len(texts) and all(isinstance(t, str) for t in result):
                return result
            raise TranslationError(f"Respons model tidak berisi {len(texts)} terjemahan yang valid. Coba model lain.")



class OpenRouterTranslator(OpenAICompatibleTranslator):
    """
    Translate via OpenRouter API (OpenAI-compatible format).
    Mendukung model seperti 'openrouter/free', 'google/gemini-2.5-flash:free', dll.
    """

    def __init__(self, api_key: str, model: str = "openrouter/free"):
        super().__init__(
            api_key=api_key,
            model=model,
            endpoint="https://openrouter.ai/api/v1/chat/completions",
        )

    def _extra_headers(self) -> dict:
        # OpenRouter pakai header ini buat ranking/leaderboard (opsional)
        return {
            "HTTP-Referer": "https://github.com/mangatranslator",
            "X-Title": "Manga Translator CLI",
        }

    def _provider_name(self) -> str:
        return "OpenRouter"


class MistralTranslator(OpenAICompatibleTranslator):
    """
    Translate via Mistral API (OpenAI-compatible format).
    Endpoint: https://api.mistral.ai/v1/chat/completions
    Default model: mistral-small-latest (murah, cepat, multilingual bagus).
    Alternatif: mistral-large-latest (lebih mahal, kualitas lebih tinggi).
    """

    def __init__(self, api_key: str, model: str = "mistral-small-latest"):
        super().__init__(
            api_key=api_key,
            model=model,
            endpoint="https://api.mistral.ai/v1/chat/completions",
        )

    def _provider_name(self) -> str:
        return "Mistral"


class OpenAITranslator(OpenAICompatibleTranslator):
    """
    Translate via OpenAI API.
    Default model: gpt-4o-mini (murah, cepat, multilingual).
    """

    def __init__(self, api_key: str, model: str = "gpt-4o-mini"):
        super().__init__(
            api_key=api_key,
            model=model,
            endpoint="https://api.openai.com/v1/chat/completions",
        )

    def _provider_name(self) -> str:
        return "OpenAI"


class AnthropicTranslator(TranslatorBase):
    """
    Translate via Anthropic Claude API.
    Pakai Messages API khusus Anthropic (beda format dari OpenAI).
    """

    def __init__(self, api_key: str, model: str = "claude-3-haiku-20240307"):
        self.api_key = api_key
        self.model = model
        self.endpoint = "https://api.anthropic.com/v1/messages"

    def translate_batch(
        self,
        texts: list[str],
        source_lang: str,
        target_lang: str,
        glossary_path: str | None = None,
        prompt_mode: str = "v2_universal",
        custom_prompt: str | None = None,
    ) -> list[str]:
        import requests

        if not texts:
            return []

        from pipeline.prompts import build_system_prompt

        system_prompt = build_system_prompt(
            source_lang, target_lang,
            glossary_path=glossary_path,
            prompt_mode=prompt_mode,
            custom_prompt=custom_prompt,
        )

        user_content = json.dumps(texts, ensure_ascii=False)

        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }

        payload = {
            "model": self.model,
            "max_tokens": 4096,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_content}],
        }

        try:
            print(f"[Translate API] Calling Anthropic ({self.model})...")
            response = requests.post(self.endpoint, headers=headers, json=payload, timeout=30)
            response.raise_for_status()

            res_data = response.json()
            raw_content = res_data["content"][0]["text"].strip()

            if raw_content.startswith("```"):
                raw_content = raw_content.split("```")[1]
                if raw_content.startswith("json"):
                    raw_content = raw_content[4:].strip()
                raw_content = raw_content.strip()

            translated_list = json.loads(raw_content)
            if isinstance(translated_list, list):
                res = [str(t) for t in translated_list]
                if len(res) < len(texts):
                    res.extend(texts[len(res):])
                return res[:len(texts)]
            return texts

        except Exception as e:
            print(f"[Translate API] ERROR Anthropic: {e} — fallback")
            return [f"[{target_lang.upper()}] {text}" for text in texts]


class GeminiTranslator(TranslatorBase):
    """
    Translate via Google Gemini REST API (generateContent).
    Default model: gemini-1.5-flash (cepat, murah, bagus untuk terjemahan).
    """

    def __init__(self, api_key: str, model: str = "gemini-1.5-flash"):
        self.api_key = api_key
        self.model = model

    def translate_batch(
        self,
        texts: list[str],
        source_lang: str,
        target_lang: str,
        glossary_path: str | None = None,
        prompt_mode: str = "v2_universal",
        custom_prompt: str | None = None,
    ) -> list[str]:
        import requests

        if not texts:
            return []

        from pipeline.prompts import build_system_prompt

        system_prompt = build_system_prompt(
            source_lang, target_lang,
            glossary_path=glossary_path,
            prompt_mode=prompt_mode,
            custom_prompt=custom_prompt,
        )

        user_content = json.dumps(texts, ensure_ascii=False)
        full_prompt = f"{system_prompt}\n\n{user_content}"

        endpoint = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:generateContent?key={self.api_key}"
        )

        payload = {
            "contents": [{"parts": [{"text": full_prompt}]}],
            "generationConfig": {"temperature": 0.1},
        }

        try:
            print(f"[Translate API] Calling Gemini ({self.model})...")
            response = requests.post(endpoint, json=payload, timeout=30)
            response.raise_for_status()

            res_data = response.json()
            raw_content = res_data["candidates"][0]["content"]["parts"][0]["text"].strip()

            if raw_content.startswith("```"):
                raw_content = raw_content.split("```")[1]
                if raw_content.startswith("json"):
                    raw_content = raw_content[4:].strip()
                raw_content = raw_content.strip()

            translated_list = json.loads(raw_content)
            if isinstance(translated_list, list):
                res = [str(t) for t in translated_list]
                if len(res) < len(texts):
                    res.extend(texts[len(res):])
                return res[:len(texts)]
            return texts

        except Exception as e:
            print(f"[Translate API] ERROR Gemini: {e} — fallback")
            return [f"[{target_lang.upper()}] {text}" for text in texts]


class CustomEndpointTranslator(OpenAICompatibleTranslator):
    """
    Translate via Custom OpenAI-compatible endpoint (misalnya: LM Studio, Ollama, dll).
    User mendefinisikan endpoint URL, model, dan optional API key sendiri.
    """

    def __init__(self, api_key: str, model: str, endpoint: str):
        super().__init__(api_key=api_key, model=model, endpoint=custom_chat_endpoint(endpoint))

    def _extra_headers(self) -> dict:
        return {}

    def _provider_name(self) -> str:
        return f"Custom ({self.endpoint[:40]}...)" if len(self.endpoint) > 40 else f"Custom ({self.endpoint})"


# ----------------------------------------------------------
# Factory function
# ----------------------------------------------------------

def get_translator() -> TranslatorBase:
    """
    Buat translator instance berdasarkan env vars.
    Default: StubTranslator (aman untuk Fase 1).

    Untuk enable real translate:
    Set ENABLE_REAL_TRANSLATE=1 dan TRANSLATE_PROVIDER=openrouter|mistral|openai|gemini|anthropic|custom di .env
    """
    if os.getenv("ENABLE_REAL_TRANSLATE", "0") != "1":
        print("[Translate] Mode: STUB (set ENABLE_REAL_TRANSLATE=1 untuk enable real API)")
        return StubTranslator()

    provider = os.getenv("TRANSLATE_PROVIDER", "openrouter").lower()
    model = os.getenv("TRANSLATE_MODEL", "")

    if provider == "openrouter":
        api_key = os.getenv("OPENROUTER_API_KEY", "")
        if not api_key:
            print("[Translate] WARNING: OPENROUTER_API_KEY kosong — fallback ke stub")
            return StubTranslator()
        return OpenRouterTranslator(api_key=api_key, model=model or "openrouter/free")

    elif provider == "mistral":
        api_key = os.getenv("MISTRAL_API_KEY", "")
        if not api_key:
            print("[Translate] WARNING: MISTRAL_API_KEY kosong — fallback ke stub")
            return StubTranslator()
        return MistralTranslator(api_key=api_key, model=model or "mistral-small-latest")

    elif provider == "openai":
        api_key = os.getenv("OPENAI_API_KEY", "")
        if not api_key:
            print("[Translate] WARNING: OPENAI_API_KEY kosong — fallback ke stub")
            return StubTranslator()
        return OpenAITranslator(api_key=api_key, model=model or "gpt-4o-mini")

    elif provider == "gemini":
        api_key = os.getenv("GEMINI_API_KEY", "")
        if not api_key:
            print("[Translate] WARNING: GEMINI_API_KEY kosong — fallback ke stub")
            return StubTranslator()
        return GeminiTranslator(api_key=api_key, model=model or "gemini-1.5-flash")

    elif provider == "anthropic":
        api_key = os.getenv("ANTHROPIC_API_KEY", "")
        if not api_key:
            print("[Translate] WARNING: ANTHROPIC_API_KEY kosong — fallback ke stub")
            return StubTranslator()
        return AnthropicTranslator(api_key=api_key, model=model or "claude-3-haiku-20240307")

    elif provider == "custom":
        api_key = os.getenv("CUSTOM_API_KEY", "")
        endpoint = os.getenv("CUSTOM_ENDPOINT_URL", "")
        if not endpoint:
            raise TranslationError("Isi URL API untuk Custom Endpoint di pengaturan MiruTL.")
        return CustomEndpointTranslator(api_key=api_key, model=model or "default", endpoint=endpoint)

    else:
        print(f"[Translate] Provider tidak dikenal: {provider} — fallback ke stub")
        return StubTranslator()



# ----------------------------------------------------------
# Main processor
# ----------------------------------------------------------

def run_translation(
    ocr_results: list[OCRResult],
    target_lang: str = "id",
    translator: TranslatorBase | None = None,
    glossary_path: str | None = None,
    prompt_mode: str = "v2_universal",
    custom_prompt: str | None = None,
) -> list[TranslationResult]:
    if translator is None:
        translator = get_translator()

    if not ocr_results:
        return []

    source_lang = ocr_results[0].lang
    texts = [r.raw_text for r in ocr_results]

    print(f"[Translate] {len(texts)} bubble | {source_lang} -> {target_lang} (Mode: {prompt_mode})")

    kwargs = {}
    if glossary_path:
        kwargs["glossary_path"] = glossary_path
    if prompt_mode:
        kwargs["prompt_mode"] = prompt_mode
    if custom_prompt:
        kwargs["custom_prompt"] = custom_prompt

    translated_texts = translator.translate_batch(
        texts, source_lang, target_lang, **kwargs
    )

    results = []
    for ocr, translated in zip(ocr_results, translated_texts):
        results.append(TranslationResult(
            bubble_idx=ocr.bubble_idx,
            original=ocr.raw_text,
            translated=translated,
            target_lang=target_lang,
        ))
        try:
            print(f"[Translate] #{ocr.bubble_idx}: \"{translated[:60]}{'...' if len(translated) > 60 else ''}\"")
        except Exception:
            print(f"[Translate] #{ocr.bubble_idx}: [OK]")

    return results


def save_translation_results(results: list[TranslationResult], output_path: str | Path):
    """Simpan hasil translate ke JSON sebagai intermediate debug output."""
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    data = [
        {
            "bubble_idx": r.bubble_idx,
            "original": r.original,
            "translated": r.translated,
            "target_lang": r.target_lang,
        }
        for r in results
    ]

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"[Translate] Saved: {output_path}")
