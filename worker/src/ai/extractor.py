import json
import logging
import re
from typing import Literal
from pydantic import BaseModel, Field

from src.config import settings

logger = logging.getLogger(__name__)


class ExtractedRelease(BaseModel):
    is_rom_related: bool = Field(
        description="True only if post announces a custom ROM, update, recovery, firmware, kernel, or discontinuation."
    )
    announcement_type: Literal[
        "new_release",
        "rom_update",
        "changelog",
        "recovery",
        "firmware",
        "gapps",
        "kernel",
        "bug_fix",
        "discontinued",
        "maintenance",
        "other",
    ] = "other"
    rom_name: str | None = None
    device_name: str | None = None
    codenames: list[str] = Field(
        default_factory=list,
        description="Lowercase device codenames explicitly mentioned, e.g. ['veux', 'peux'].",
    )
    android_version: str | None = None
    rom_version: str | None = None
    build_date: str | None = Field(
        default=None, description="YYYY-MM-DD format if explicitly stated, else null."
    )
    official_status: Literal["official", "unofficial", "unknown"] = "unknown"
    maintainer_name: str | None = None
    variant: Literal["vanilla", "gapps", "both", "unknown"] = "unknown"
    download_url: str | None = None
    recovery_url: str | None = None
    changelog_url: str | None = None
    sha256: str | None = None
    firmware_req: str | None = None
    gapps_req: str | None = None
    install_notes: str | None = None
    changelog: str | None = None
    known_bugs: str | None = None
    kernel_info: str | None = None
    selinux_status: str | None = None
    categories: list[str] = Field(default_factory=list)


SYSTEM_PROMPT = """You are an expert Android Custom ROM metadata extractor.
Extract structured ROM release information from the post below.
STRICT RULES:
1. NEVER invent or guess missing fields. If a field is not explicitly present, return null (or "unknown" for enums).
2. Never label a build "official" unless the post or official source clearly states Official.
3. Extract exact device codenames in lowercase (e.g. "veux", "peux") only if mentioned.
4. Keep download_url, recovery_url, changelog_url strictly as exact URLs from the text.
"""


async def extract_with_gemini(raw_text: str, source_name: str) -> ExtractedRelease | None:
    if not settings.gemini_api_key:
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.gemini_api_key)
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"Source: {source_name}\n\nPost:\n{raw_text[:6000]}",
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                response_mime_type="application/json",
                response_schema=ExtractedRelease,
                temperature=0.1,
            ),
        )
        if response.text:
            return ExtractedRelease.model_validate_json(response.text)
    except Exception as e:
        logger.warning("Gemini extraction failed: %s", e)
    return None


async def extract_with_groq(raw_text: str, source_name: str) -> ExtractedRelease | None:
    if not settings.groq_api_key:
        return None
    try:
        from groq import Groq

        client = Groq(api_key=settings.groq_api_key)
        schema_hint = json.dumps(ExtractedRelease.model_json_schema())
        chat = client.chat.completions.create(
            model="qwen/qwen3-32b",
            messages=[
                {
                    "role": "system",
                    "content": f"{SYSTEM_PROMPT}\nReturn ONLY valid JSON matching schema: {schema_hint}",
                },
                {"role": "user", "content": f"Source: {source_name}\n\nPost:\n{raw_text[:5000]}"},
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
        )
        content = chat.choices[0].message.content
        if content:
            return ExtractedRelease.model_validate_json(content)
    except Exception as e:
        logger.warning("Groq extraction failed: %s", e)
    return None


def extract_structured_fallback(
    raw_text: str,
    source_name: str,
    known_codenames: list[str] | None = None,
) -> ExtractedRelease | None:
    """
    Deterministic regex fallback for structured external sources (SourceForge RSS,
    GitHub Releases) when Gemini/Groq API keys are not configured or rate-limited.
    Never invents fields; leaves unknown fields as null.
    """
    if re.search(r"#kernel\b", raw_text, re.I) and not re.search(r"#(?:rom|port|official|unofficial|community)\b", raw_text, re.I):
        return None
    urls = re.findall(r"https?://[^\s<>\"')]+", raw_text)
    # Prefer direct ROM file/release links; fallback to Download-labeled SourceForge folder or release post
    zip_url = next(
        (
            u
            for u in urls
            if (
                ".zip" in u.lower()
                or "/releases/download/" in u.lower()
                or any(
                    host in u.lower()
                    for host in (
                        "pixeldrain.com/u/",
                        "drive.google.com/file/",
                        "mega.nz/file/",
                        "gofile.io/d/",
                        "sourceforge.net/projects/spidey/files/",
                    )
                )
            )
            and not any(
                skip in u.lower()
                for skip in (".img", "boot.img", "dtbo", "vendor_boot", "/recovery", "t.me/", "midori", "kernelsu")
            )
        ),
        None,
    )
    if not zip_url:
        # Check for "Download ... (https://t.me/.../123)" in Telegram announcements
        dl_tg = re.search(r"Download[^\n]*?\((https?://t\.me/[a-zA-Z0-9_]+/\d+)\)", raw_text, re.I)
        if dl_tg:
            zip_url = dl_tg.group(1)
    if not zip_url:
        return None

    # Match ROM name from title/first lines first so mentions like "Added Lunaris Dolby" don't misclassify
    header_text = "\n".join(raw_text.splitlines()[:6]).lower()
    lower_all = (raw_text + " " + source_name).lower()
    rom_name = None
    for search_space in (header_text, lower_all):
        norm_space = search_space.replace(" ", "").replace("-", "")
        for candidate in (
            "Evolution X",
            "crDroid",
            "LineageOS",
            "PixelOS",
            "PixelExperience",
            "RisingOS",
            "DerpFest",
            "Project Infinity-X",
            "Project Infinity",
            "Project Matrixx",
            "Project Blaze",
            "AlphaDroid",
            "VoltageOS",
            "AxionOS",
            "MistOS",
            "Lunaris",
            "OxygenOS",
            "ColorOS",
            "ResurrectedRemix",
            "GenesisOS",
            "CherishOS",
            "Paranoid Android",
            "SuperiorOS",
            "Xiaomi.eu",
            "HyperOS",
            "YAAP",
        ):
            if candidate.lower().replace(" ", "").replace("-", "") in norm_space:
                rom_name = candidate
                break
        if rom_name:
            break
    if not rom_name:
        return None

    candidate_codes = [c.lower().strip() for c in (known_codenames or ["veux", "peux"]) if c and c.strip()]
    codenames: list[str] = []
    for code in dict.fromkeys(candidate_codes):
        if re.search(rf"(?<![a-z0-9]){re.escape(code)}(?![a-z0-9])", lower_all):
            codenames.append(code)

    android_ver = None
    am = re.search(
        r"(?:Android[-_ ]+|(?<!20\d\d-)A)(1[2-7])(?:\.0)?\b|[-/](1[2-7])(?:\.0)?(?:_vanilla)?[-/]",
        raw_text,
        re.I,
    )
    if am:
        android_ver = am.group(1) or am.group(2)
    if not android_ver:
        word_map = {"twelve": "12", "thirteen": "13", "fourteen": "14", "fifteen": "15", "sixteen": "16", "seventeen": "17"}
        for word, num in word_map.items():
            if re.search(rf"\b{word}\b", raw_text, re.I):
                android_ver = num
                break

    build_date = None
    dm = re.search(r"\b(202\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b", raw_text)
    if dm:
        build_date = f"{dm.group(1)}-{dm.group(2)}-{dm.group(3)}"
    else:
        dm2 = re.search(r"(?<!\d)(202\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)", raw_text)
        if dm2:
            build_date = f"{dm2.group(1)}-{dm2.group(2)}-{dm2.group(3)}"
        else:
            # DD.MM.YYYY (e.g. Project Infinity-X 07.08.2026)
            dm3 = re.search(r"\b(\d{2})\.(\d{2})\.(202\d)\b", raw_text)
            if dm3:
                build_date = f"{dm3.group(3)}-{dm3.group(2)}-{dm3.group(1)}"
            else:
                # DD/MM/'YY (e.g. 16/12/'26)
                dm4 = re.search(r"\b(\d{1,2})\s*/\s*(\d{1,2})\s*/\s*'(\d{2})\b", raw_text)
                if dm4:
                    build_date = f"20{dm4.group(3)}-{int(dm4.group(2)):02d}-{int(dm4.group(1)):02d}"

    rom_ver = None
    if rom_name == "DerpFest":
        dv = re.search(r"DerpFest[-_]v?(\d+\.\d+)", raw_text, re.I)
        if dv:
            rom_ver = dv.group(1)
            android_ver = android_ver or dv.group(1).split(".")[0]
    if not rom_ver:
        for v in re.findall(r"(?<![a-zA-Z0-9])v?(\d+\.\d+(?:\.\d+)?)\b", raw_text, re.I):
            if v not in ("12.0", "13.0", "14.0", "15.0", "16.0") and not v.startswith("202") and not re.match(r"^\d{2}\.\d{2}$", v):
                rom_ver = v
                break
    if rom_name == "PixelOS" and rom_ver and not android_ver:
        major = rom_ver.split(".")[0]
        if major.isdigit() and 12 <= int(major) <= 17:
            android_ver = major

    sha_m = re.search(r"\b([a-fA-F0-9]{64})\b", raw_text)

    # Extract kernel, known bugs, and install notes from announcement text
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    bug_lines = [
        ln for ln in lines
        if any(k in ln.lower() for k in ("bug", "issue", "not working", "doesn't work", "does not include", "no torch", "broken"))
    ]
    kernel_lines = [
        ln for ln in lines
        if any(k in ln.lower() for k in ("kernel", "ksu", "midorisu", "positron", "nebula", "vector"))
    ]
    install_lines = [
        ln for ln in lines
        if any(k in ln.lower() for k in ("clean flash", "dirty flash", "hotfix", "mandatory", "recovery", "firmware", "settle"))
    ]

    # Strip channel/group footer handles like @PocoX4ProOfficial before checking official status
    cleaned_for_status = re.sub(r"(?:@|t\.me/)[a-zA-Z0-9_]*official[a-zA-Z0-9_]*", "", lower_all)
    if any(w in cleaned_for_status for w in ("unofficial", "community", "#port", "| port")):
        official_status = "unofficial"
    elif re.search(r"\bofficial\b", cleaned_for_status):
        official_status = "official"
    else:
        official_status = "unknown"

    if "vanilla" in lower_all and "gapps" in lower_all:
        variant = "both"
    elif "vanilla" in lower_all:
        variant = "vanilla"
    elif "gapps" in lower_all or "evolution" in lower_all:
        variant = "gapps"
    else:
        variant = "unknown"

    return ExtractedRelease(
        is_rom_related=True,
        announcement_type="new_release",
        rom_name=rom_name,
        codenames=codenames,
        android_version=android_ver,
        rom_version=rom_ver,
        build_date=build_date,
        official_status=official_status,
        variant=variant,
        download_url=zip_url,
        sha256=sha_m.group(1) if sha_m else None,
        kernel_info="; ".join(kernel_lines[:2])[:200] if kernel_lines else None,
        known_bugs="\n".join(bug_lines[:5])[:500] if bug_lines else None,
        install_notes="\n".join(install_lines[:5])[:500] if install_lines else None,
        changelog=raw_text.strip()[:3000],
    )


async def extract_release_info(
    raw_text: str,
    source_name: str,
    known_codenames: list[str] | None = None,
    use_ai: bool = True,
) -> ExtractedRelease | None:
    """Tries Gemini Flash first, then Groq free tier, then deterministic structured fallback."""
    if use_ai:
        result = await extract_with_gemini(raw_text, source_name)
        if result is not None:
            return result
        result = await extract_with_groq(raw_text, source_name)
        if result is not None:
            return result
    return extract_structured_fallback(raw_text, source_name, known_codenames=known_codenames)
