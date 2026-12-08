"""
pipeline/prompts.py — System prompt untuk LLM translator (OpenRouter).

Prompt ini jadi single source of truth buat instruksi translate.
Dipakai oleh OpenRouterTranslator (dan provider lain kalau nanti ditambah).

Filosofi:
- Prioritaskan kealamian dialog di atas kesetiaan harfiah kata-per-kata.
- Pertahankan kepribadian/speech pattern tiap karakter.
- Konteks satu halaman diberikan sekaligus (batch) buat jaga konsistensi
  nama, istilah, dan nada antar bubble.
- Honorific, kinship term sebagai sapaan, istilah world-building, dan
  interjeksi khas manga WAJIB dipertahankan apa adanya.

Glossary bisa di-extend per-project lewat GLOSSARY_ENTRIES di bawah.
"""

from __future__ import annotations

from pathlib import Path


# ----------------------------------------------------------
# Glossary loader
# ----------------------------------------------------------
# Default glossary di-load dari glossary/default.json (shipped bersama project).
# Per-project glossary bisa di-pass via extra_glossary param di build_system_prompt()
# atau via --glossary CLI arg di pipeline.py.

_DEFAULT_GLOSSARY_PATH = (
    Path(__file__).parent.parent / "glossary" / "default.json"
)

# Fallback minimal jika file JSON tidak ada (biar tidak crash)
_GLOSSARY_FALLBACK: dict[str, str] = {
    "-san": "-san", "-kun": "-kun", "-chan": "-chan",
    "-sama": "-sama", "-senpai": "-senpai", "-sensei": "-sensei",
    "先生": "Sensei", "先輩": "Senpai",
    "え": "Eh", "あら": "Ara", "まあ": "Maa", "げっ": "Geh",
}


def load_glossary(extra_path: str | None = None) -> dict[str, str]:
    """
    Load glossary dari default.json + optional custom file.

    Args:
        extra_path: path ke custom glossary JSON per-project (opsional).

    Returns:
        Dict merged: default + custom (custom menang jika ada konflik).
        Entry dengan value None diabaikan (dipakai sebagai komentar kategori di JSON).
    """
    import json

    def _extract_val(v) -> str | None:
        if v is None:
            return None
        if isinstance(v, dict):
            return str(v.get("value", ""))
        return str(v)

    def _load_file(path) -> dict[str, str]:
        try:
            with open(path, encoding="utf-8") as f:
                raw = json.load(f)
            res = {}
            for k, v in raw.items():
                val = _extract_val(v)
                if val is not None:
                    res[k] = val
            return res
        except FileNotFoundError:
            return {}
        except Exception as e:
            print(f"[Glossary] WARNING: Gagal load {path}: {e}")
            return {}

    # Load default
    default = _load_file(_DEFAULT_GLOSSARY_PATH)
    if not default:
        print(f"[Glossary] default.json tidak ditemukan di {_DEFAULT_GLOSSARY_PATH}, pakai fallback.")
        default = dict(_GLOSSARY_FALLBACK)

    # Merge dengan custom (jika ada)
    if extra_path:
        custom = _load_file(extra_path)
        if custom:
            print(f"[Glossary] Loaded custom glossary: {extra_path} ({len(custom)} entries)")
        return {**default, **custom}

    return default


# Alias untuk backward-compat (siapa pun yang import GLOSSARY_ENTRIES langsung)
GLOSSARY_ENTRIES: dict[str, str] = load_glossary()



# Standarisasi Kode Bahasa ke Nama Penuh untuk Prompt LLM
# (Mendukung ISO standard & alias informal seperti ja/jp, ko/kr, zh/cn)
# ----------------------------------------------------------
LANG_NAMES = {
    "ja": "Japanese",
    "jp": "Japanese",
    "ko": "Korean",
    "kr": "Korean",
    "kor": "Korean",
    "zh": "Chinese",
    "cn": "Chinese",
    "chi": "Chinese",
    "id": "Indonesian",
    "ind": "Indonesian",
    "en": "English",
    "eng": "English",
}


def _format_glossary(entries: dict[str, str] | None = None, target_lang: str = "id") -> str:
    """Format glossary jadi blok teks buat diselipin di prompt."""
    entries = entries if entries is not None else GLOSSARY_ENTRIES
    if not entries:
        return ""

    is_indonesian = any(kw in target_lang.lower() for kw in ["indonesia", "indo", "id"])
    if not is_indonesian and entries is GLOSSARY_ENTRIES:
        return f"GLOSSARY & PRECEDENTS: Default scanlation honorifics apply for target {target_lang.upper()}."

    lines = [f"GLOSSARY & ISTILAH DENGAN PRECEDENT KOMUNITAS / WEBTOON (Target: {target_lang.upper()}):"]
    for src, canonical in entries.items():
        if target_lang == "en":
            val = src if (src.isascii() and not src.startswith("-")) else canonical
        elif target_lang in ("jp", "ko", "zh"):
            val = canonical if canonical else src
        else:
            val = canonical
        lines.append(f"  - {src} → {val}")
    return "\n".join(lines)


# ----------------------------------------------------------
# Mode 1: Universal Prompt v2 (~550 kata - Scanlation & Royalty Standard)
# ----------------------------------------------------------
def _render_template(name: str, src_name: str, tgt_name: str, glossary_block: str) -> str:
    template = (Path(__file__).with_name("prompt_templates") / f"{name}.txt").read_text(encoding="utf-8")
    return template.format(
        src_name=src_name,
        tgt_name=tgt_name,
        tgt_upper=tgt_name.upper(),
        glossary_block=glossary_block,
    )


def build_universal_v2_prompt(src_name: str, tgt_name: str, glossary_block: str) -> str:
    is_indonesian = any(kw in tgt_name.lower() for kw in ["indonesia", "indo", "id"])
    template = "universal_id" if is_indonesian else "universal_other"
    return _render_template(template, src_name, tgt_name, glossary_block).strip()


# ----------------------------------------------------------
# System prompt builder (Selector Utama)
# ----------------------------------------------------------
def build_system_prompt(
    source_lang: str,
    target_lang: str,
    extra_glossary: dict[str, str] | None = None,
    glossary_path: str | None = None,
    prompt_mode: str = "v2_universal",
    custom_prompt: str | None = None,
) -> str:
    """
    Bangun system prompt untuk LLM translator.
    """
    if prompt_mode == "custom" and custom_prompt and custom_prompt.strip():
        return custom_prompt.strip()

    src_name = LANG_NAMES.get(source_lang, source_lang)
    tgt_name = LANG_NAMES.get(target_lang, target_lang)

    merged_glossary = load_glossary(extra_path=glossary_path)
    if extra_glossary:
        merged_glossary = {**merged_glossary, **extra_glossary}
    glossary_block = _format_glossary(merged_glossary, target_lang=target_lang)

    if prompt_mode == "v1_legacy":
        return build_legacy_system_prompt(src_name, tgt_name, glossary_block)
    else:
        return build_universal_v2_prompt(src_name, tgt_name, glossary_block)


# ----------------------------------------------------------
# Mode 2: Legacy System Prompt (EXACT UNTOUCHED ORIGINAL PROMPT)
# ----------------------------------------------------------
def build_legacy_system_prompt(src_name: str, tgt_name: str, glossary_block: str) -> str:
    return _render_template("legacy", src_name, tgt_name, glossary_block)




def build_user_content(texts: list[str]) -> str:
    """
    Format list teks bubble jadi user message (JSON array).
    Dipisah dari system prompt biar reusable & testable.
    """
    import json
    return json.dumps(texts, ensure_ascii=False)
