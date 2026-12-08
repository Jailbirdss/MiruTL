"""
server.py — FastAPI Backend REST API Server untuk Manga Translator GUI.

Menyediakan endpoint REST API untuk:
- Health check & GPU status
- Upload & translate gambar komik secara async
- Serving static output files untuk UI preview
"""

from PIL import ImageDraw
import os
import sys
import gc
import time
import uuid
import shutil
import logging
import platform
import subprocess
from pathlib import Path
from typing import Optional, List
import urllib.parse

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import asyncio
import queue
import threading
import json
import psutil
import torch  # type: ignore[import-untyped]
from fastapi import FastAPI, File, UploadFile, Form, HTTPException, Request
from fastapi.responses import PlainTextResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from PIL import Image

# Setup Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("server")

# Import pipeline functions & paths
from pipeline.core import run_pipeline
from pipeline.config import OUTPUT_DIR, FONT_CANDIDATES
from pipeline.detector import BubbleDetection
from pipeline.translator import TranslationError, TranslationResult, check_chat_status, custom_chat_endpoint
from pipeline.renderer import render_translations

BASE_DIR = Path(os.environ.get("MIRUTL_DATA_DIR") or Path(__file__).resolve().parent)
UPLOAD_DIR = BASE_DIR / "uploads"
OUTPUT_DIR_PATH = Path(OUTPUT_DIR)

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR_PATH.mkdir(parents=True, exist_ok=True)

def remove_readonly(func, path, exc_info):
    """OnError callback for shutil.rmtree to handle read-only files on Windows."""
    import stat
    try:
        os.chmod(path, stat.S_IWRITE)
        func(path)
    except Exception:
        pass

def cleanup_temp_files():
    """Removes all temporary uploads and output cache files."""
    gc.collect()
    time.sleep(0.05)
    for target_dir in [UPLOAD_DIR, OUTPUT_DIR_PATH]:
        if not target_dir.exists():
            continue
        for item in target_dir.glob("*"):
            try:
                if item.is_file() or item.is_symlink():
                    try:
                        item.unlink()
                    except Exception:
                        os.chmod(item, 0o777)
                        item.unlink()
                elif item.is_dir():
                    shutil.rmtree(item, onerror=remove_readonly)
            except Exception as e:
                logger.warning(f"[Cleanup] Failed to remove temp item {item.name}: {e}")
    logger.info("Temporary workspace cache cleaned up successfully.")

app = FastAPI(title="SKTL Manga Translator API")

# Standalone Next dev/start use 3005/3000. The launcher supplies its selected port.
gui_ports = [os.environ["MIRUTL_GUI_PORT"]] if "MIRUTL_GUI_PORT" in os.environ else ["3005", "3000"]
local_origins = {
    f"http://{host}:{port}"
    for host in ("localhost", "127.0.0.1")
    for port in [*gui_ports, "8000"]
}
if os.environ.get("MIRUTL_DESKTOP") == "1":
    local_origins.add("http://tauri.localhost")

@app.middleware("http")
async def check_browser_origin(request: Request, call_next):
    # CORS alone can still let simple cross-origin POSTs reach the handler.
    origin = request.headers.get("origin")
    if origin is not None and origin not in local_origins:
        return PlainTextResponse("Origin not allowed", status_code=403)
    return await call_next(request)

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(local_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

FONTS_DIR_PATH = BASE_DIR / "fonts"
FONTS_DIR_PATH.mkdir(parents=True, exist_ok=True)

app.mount("/output", StaticFiles(directory=str(OUTPUT_DIR_PATH)), name="output")
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")
app.mount("/fonts", StaticFiles(directory=str(FONTS_DIR_PATH)), name="fonts")

DEFAULT_FONTS_SET = {
    "AnimeAce.ttf", "CinzelDecorative-Bold.ttf", "Cinzel-Bold.ttf",
    "EBGaramond-Bold.ttf", "ComicNeue-Bold.ttf", "Kalam-Bold.ttf",
    "Kalam-Regular.ttf", "Caveat-Bold.ttf", "Bangers-Regular.ttf", "Anton-Regular.ttf"
}

@app.get("/api/fonts/list")
def list_fonts():
    """Returns list of all available fonts (default + custom uploaded)."""
    fonts = []
    if FONTS_DIR_PATH.exists():
        for ext in ("*.ttf", "*.otf", "*.TTF", "*.OTF"):
            for font_file in FONTS_DIR_PATH.glob(ext):
                is_custom = font_file.name not in DEFAULT_FONTS_SET
                font_stem = font_file.stem.split("-")[0]
                fonts.append({
                    "name": font_stem,
                    "file": font_file.name,
                    "url": f"/fonts/{font_file.name}",
                    "is_custom": is_custom,
                })
    return {"status": "success", "fonts": fonts}

@app.post("/api/fonts/upload")
async def upload_custom_font(file: UploadFile = File(...)):
    """Uploads a custom .ttf or .otf font file."""
    if not file.filename.lower().endswith((".ttf", ".otf", ".woff", ".woff2")):
        raise HTTPException(status_code=400, detail="Only .ttf, .otf, .woff, and .woff2 font files are supported.")
    
    clean_name = os.path.basename(file.filename).replace(" ", "_")
    target_path = FONTS_DIR_PATH / clean_name
    
    content = await file.read()
    with open(target_path, "wb") as f:
        f.write(content)
        
    return list_fonts()

@app.delete("/api/fonts/{filename}")
def delete_custom_font(filename: str):
    """Deletes a custom uploaded font file."""
    safe_name = os.path.basename(filename)
    target_path = FONTS_DIR_PATH / safe_name
    if target_path.exists() and safe_name not in DEFAULT_FONTS_SET:
        try:
            target_path.unlink()
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
    return list_fonts()

SUPPORTED_LANGUAGES = {
    "jp": "Jepang (Manga)",
    "ja": "Jepang (Manga)",
    "ko": "Korea (Manhwa)",
    "zh": "Cina (Manhua)",
    "en": "Inggris",
    "id": "Indonesia",
    "auto": "Deteksi Otomatis"
}

# threading.Event-based cancellation — shared between endpoints
# Using Event (not boolean) so it's thread-safe and can be passed to pipeline
CANCEL_EVENT = threading.Event()

def get_cpu_model() -> str:
    """Retrieves exact CPU processor model name on Windows / Linux."""
    try:
        if sys.platform == "win32":
            out = subprocess.check_output("wmic cpu get name", shell=True, text=True).strip()
            lines = [l.strip() for l in out.splitlines() if l.strip()]
            if len(lines) > 1:
                return lines[1]
    except Exception:
        pass
    return platform.processor() or f"{os.cpu_count() or 4} Cores CPU"

def to_static_url(path_obj: Path) -> str:
    """Converts local Path object to static server URL."""
    if not path_obj:
        return ""
    try:
        rel = path_obj.relative_to(OUTPUT_DIR_PATH)
        return f"/output/{rel.as_posix()}"
    except Exception:
        return f"/output/{path_obj.name}"

@app.get("/api/health")
def health_check():
    """Returns GPU, CPU, RAM, OS, and server status information."""
    gpu_available = torch.cuda.is_available()
    gpu_name = torch.cuda.get_device_name(0) if gpu_available else "Tidak Terdeteksi / CPU Only"
    vram_gb = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 1) if gpu_available else 0
    cuda_version = torch.version.cuda if gpu_available else "N/A"
    
    ram_gb = round(psutil.virtual_memory().total / (1024**3), 1)
    cpu_count = os.cpu_count() or 4
    cpu_model_name = get_cpu_model()
    python_version = sys.version.split(" ")[0]
    os_name = f"{platform.system()} {platform.release()}"
    
    return {
        "status": "online",
        "device": "cuda" if gpu_available else "cpu",
        "gpu_name": gpu_name,
        "vram_gb": vram_gb,
        "ram_gb": ram_gb,
        "cuda_version": cuda_version,
        "cpu_count": cpu_count,
        "cpu_model": cpu_model_name,
        "python_version": python_version,
        "os_name": os_name,
        "supported_languages": list(SUPPORTED_LANGUAGES.keys()),
        "available_fonts": list(FONT_CANDIDATES)
    }

@app.post("/api/cleanup-cache")
def api_cleanup_cache():
    """Manual endpoint to clean up temporary uploads and output cache files."""
    try:
        cleanup_temp_files()
        return {"status": "success", "message": "Cache temporary berhasil dibersihkan."}
    except Exception as e:
        logger.error(f"[Cleanup] Failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

RESUME_SAME_LANG_EVENT = threading.Event()

@app.post("/api/cancel")
def cancel_translation():
    """Signals pipeline execution to stop at the next checkpoint."""
    CANCEL_EVENT.set()
    RESUME_SAME_LANG_EVENT.set()  # Unblock thread if paused
    logger.info("[Cancel] Translation cancellation requested by user.")
    return {"status": "cancelled", "message": "Proses berhasil dibatalkan."}

@app.post("/api/confirm-same-lang")
def confirm_same_lang():
    """Unblocks pipeline execution thread when user confirms typesetting mode in UI modal."""
    RESUME_SAME_LANG_EVENT.set()
    logger.info("[Resume] User confirmed same-language typesetting mode.")
    return {"status": "resumed"}

def normalize_lang_code(code: str) -> str:
    if not code: return "auto"
    s = str(code).strip().lower()
    if s in ("ja", "jp", "japanese", "japan"): return "jp"
    if s in ("ko", "kor", "korean", "korea"): return "ko"
    if s in ("zh", "cn", "chi", "chinese", "china"): return "zh"
    if s in ("en", "eng", "english"): return "en"
    if s in ("id", "ind", "indonesian", "indonesia"): return "id"
    if s in ("auto", "autodetect", "detect"): return "auto"
    return s

_ENV_KEY_MAP = {
    "openrouter":  "OPENROUTER_API_KEY",
    "mistral":     "MISTRAL_API_KEY",
    "openai":      "OPENAI_API_KEY",
    "gemini":      "GEMINI_API_KEY",
    "anthropic":   "ANTHROPIC_API_KEY",
    "custom":      "CUSTOM_API_KEY",
}

def _apply_provider_env(service: Optional[str], api_key: Optional[str], model_id: Optional[str], endpoint_url: Optional[str], processing_device: Optional[str]) -> dict:
    saved = {}
    svc = (service or "openrouter").lower().strip()
    target_env_key = _ENV_KEY_MAP.get(svc, "OPENROUTER_API_KEY")

    for k in ["ENABLE_REAL_TRANSLATE", "TRANSLATE_PROVIDER", "TRANSLATE_MODEL", "CUSTOM_ENDPOINT_URL", "FORCE_CPU", target_env_key]:
        saved[k] = os.environ.get(k)

    if api_key or svc == "custom":
        os.environ["ENABLE_REAL_TRANSLATE"] = "1"
        os.environ["TRANSLATE_PROVIDER"] = svc
        os.environ[target_env_key] = (api_key or "").strip()
        os.environ["TRANSLATE_MODEL"] = (model_id or "").strip()
        if svc == "custom":
            os.environ["CUSTOM_ENDPOINT_URL"] = (endpoint_url or "").strip()

    if processing_device:
        dev = processing_device.lower().strip()
        if dev == "cpu":
            os.environ["FORCE_CPU"] = "1"
        elif dev in ("gpu", "auto", "cuda"):
            os.environ["FORCE_CPU"] = "0"

    return saved

def _restore_provider_env(saved: dict):
    for k, v in saved.items():
        if v is None:
            os.environ.pop(k, None)
        else:
            os.environ[k] = v

def _handle_glossary_temp(glossary_input: Optional[str]) -> Optional[str]:
    if not glossary_input or not glossary_input.strip():
        return None
    try:
        if os.path.exists(glossary_input):
            return glossary_input
        data = json.loads(glossary_input)
        if isinstance(data, dict) and data:
            temp_path = UPLOAD_DIR / f"glossary_{uuid.uuid4().hex[:6]}.json"
            with open(temp_path, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
            return str(temp_path)
    except Exception:
        pass
    return None

@app.post("/api/translate")
async def translate_image(
    file: UploadFile = File(...),
    lang: str = Form("auto"),
    target: str = Form("id"),
    font: Optional[str] = Form(None),
    service: Optional[str] = Form(None),
    api_key: Optional[str] = Form(None),
    model_id: Optional[str] = Form(None),
    endpoint_url: Optional[str] = Form(None),
    prompt_mode: Optional[str] = Form("v2_universal"),
    custom_prompt: Optional[str] = Form(None),
    glossary: Optional[str] = Form(None),
    confidence: Optional[float] = Form(None),
    no_inpaint: Optional[bool] = Form(False),
    processing_device: Optional[str] = Form(None),
    memory_mode: Optional[str] = Form(None),
    text_case: Optional[str] = Form(None),
):
    """
    Main Translation Endpoint (Non-streaming):
    Receives an image file, runs the 5-step translation pipeline, and returns
    URLs for the rendered image, debug overlays, and JSON metadata.
    """
    start_time = time.time()
    
    file_ext = os.path.splitext(file.filename or "")[1].lower()
    if file_ext not in [".jpg", ".jpeg", ".png", ".webp", ".bmp"]:
        raise HTTPException(status_code=400, detail="Format file tidak didukung. Gunakan JPG, PNG, WEBP, atau BMP.")
    
    unique_id = uuid.uuid4().hex[:8]
    safe_filename = f"upload_{unique_id}{file_ext}"
    input_path = UPLOAD_DIR / safe_filename
    
    with open(input_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    saved_env = _apply_provider_env(service, api_key, model_id, endpoint_url, processing_device)
    glossary_path = _handle_glossary_temp(glossary)
    norm_lang = normalize_lang_code(lang)
    norm_target = normalize_lang_code(target)

    try:
        logger.info(f"Starting pipeline for image: {input_path.name} (Source: {norm_lang}, Target: {norm_target}, Service: {service or 'openrouter'})")
        
        pipe_res = run_pipeline(
            image_path=str(input_path),
            src_lang=norm_lang,
            tgt_lang=norm_target,
            font_family=font,
            text_case=text_case,
            confidence=confidence,
            no_inpaint=bool(no_inpaint),
            glossary=glossary_path,
            prompt_mode=prompt_mode or "v2_universal",
            custom_prompt=custom_prompt
        )

        result_img_path = pipe_res.get("output_result_image") or ""
        detection_debug_path = pipe_res.get("output_debug_detection") or ""
        inpaint_debug_path = pipe_res.get("output_debug_inpainted") or detection_debug_path
        translated_bubbles = pipe_res.get("bubbles") or []
        
        elapsed_time = round(time.time() - start_time, 2)
        logger.info(f"Pipeline finished in {elapsed_time}s")
            
        return {
            "status": "success",
            "elapsed_seconds": elapsed_time,
            "bubble_count": len(translated_bubbles),
            "original_image_url": f"/uploads/{input_path.name}",
            "result_image_url": to_static_url(Path(result_img_path)),
            "detection_debug_url": to_static_url(Path(detection_debug_path)),
            "inpaint_debug_url": to_static_url(Path(inpaint_debug_path)),
            "bubbles": translated_bubbles
        }
        
    except Exception as e:
        logger.error(f"Pipeline translation failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Pipeline error: {str(e)}")
    finally:
        _restore_provider_env(saved_env)
        if glossary_path and os.path.exists(glossary_path) and "glossary_" in glossary_path:
            try: os.unlink(glossary_path)
            except Exception: pass
        if memory_mode == "eco":
            if torch.cuda.is_available(): torch.cuda.empty_cache()
            gc.collect()


@app.post("/api/translate-stream")
async def translate_image_stream(
    file: UploadFile = File(...),
    original_filename: Optional[str] = Form(None),
    lang: str = Form("auto"),
    target: str = Form("id"),
    font: Optional[str] = Form(None),
    service: Optional[str] = Form(None),
    api_key: Optional[str] = Form(None),
    model_id: Optional[str] = Form(None),
    endpoint_url: Optional[str] = Form(None),
    prompt_mode: Optional[str] = Form("v2_universal"),
    custom_prompt: Optional[str] = Form(None),
    app_lang: Optional[str] = Form("id"),
    glossary: Optional[str] = Form(None),
    confidence: Optional[float] = Form(None),
    no_inpaint: Optional[bool] = Form(False),
    processing_device: Optional[str] = Form(None),
    memory_mode: Optional[str] = Form(None),
    text_case: Optional[str] = Form(None),
):
    """
    Streaming Translation Endpoint (SSE):
    Streams real-time pipeline progress events per stage (stage 0-4) and log messages.
    """
    file_ext = os.path.splitext(file.filename or "")[1].lower()
    if not file_ext:
        ct = (file.content_type or "").lower()
        if "webp" in ct: file_ext = ".webp"
        elif "png" in ct: file_ext = ".png"
        elif "jpeg" in ct or "jpg" in ct: file_ext = ".jpg"
        elif "bmp" in ct: file_ext = ".bmp"
        else: file_ext = ".png"

    if file_ext not in [".jpg", ".jpeg", ".png", ".webp", ".bmp"]:
        raise HTTPException(status_code=400, detail="Format file tidak didukung.")
    
    unique_id = uuid.uuid4().hex[:8]
    safe_filename = f"upload_{unique_id}{file_ext}"
    input_path = UPLOAD_DIR / safe_filename
    
    with open(input_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    saved_env = _apply_provider_env(service, api_key, model_id, endpoint_url, processing_device)
    glossary_path = _handle_glossary_temp(glossary)
    norm_lang = normalize_lang_code(lang)
    norm_target = normalize_lang_code(target)

    # Reset cancel & pause flags at the start of every new translation job
    CANCEL_EVENT.clear()
    RESUME_SAME_LANG_EVENT.clear()

    events_queue: queue.Queue = queue.Queue()

    def progress_cb(stage: int, status: str, msg: str):
        if status == "completed_lang":
            events_queue.put({"type": "detected_lang", "detected_lang": msg})
        elif status == "same_lang_pause":
            events_queue.put({"type": "same_lang_pause", "detected_lang": msg})
            # Strictly block worker thread until user clicks Confirm or Cancel in UI modal!
            logger.info("[Pipeline] Pausing pipeline for user confirmation on same-language typesetting mode...")
            while not RESUME_SAME_LANG_EVENT.is_set() and not CANCEL_EVENT.is_set():
                time.sleep(0.2)
            logger.info("[Pipeline] Unpaused pipeline worker thread.")
        else:
            events_queue.put({"type": "progress", "stage": stage, "status": status, "message": msg})

    def run_worker():
        try:
            start_time = time.time()
            pipe_res = run_pipeline(
                image_path=str(input_path),
                src_lang=norm_lang,
                tgt_lang=norm_target,
                font_family=font,
                text_case=text_case,
                confidence=confidence,
                no_inpaint=bool(no_inpaint),
                glossary=glossary_path,
                prompt_mode=prompt_mode or "v2_universal",
                custom_prompt=custom_prompt,
                progress_callback=progress_cb,
                app_lang=app_lang or "id",
                original_filename=original_filename or file.filename,
                cancel_event=CANCEL_EVENT,
            )
            result_img_path = pipe_res.get("output_result_image") or ""
            detection_debug_path = pipe_res.get("output_debug_detection") or ""
            inpaint_debug_path = pipe_res.get("output_debug_inpainted") or detection_debug_path
            translated_bubbles = pipe_res.get("bubbles") or []
            elapsed_time = round(time.time() - start_time, 2)

            res_url = to_static_url(Path(result_img_path)) if result_img_path else ""
            det_url = to_static_url(Path(detection_debug_path)) if detection_debug_path else ""
            inp_url = to_static_url(Path(inpaint_debug_path)) if inpaint_debug_path else ""

            events_queue.put({
                "type": "result",
                "result": {
                    "status": "success",
                    "elapsed_seconds": elapsed_time,
                    "bubble_count": len(translated_bubbles),
                    "original_image_url": f"/uploads/{input_path.name}",
                    "result_image_url": res_url,
                    "detection_debug_url": det_url,
                    "inpaint_debug_url": inp_url,
                    "bubbles": translated_bubbles,
                }
            })
        except InterruptedError:
            # Pipeline was cancelled at a checkpoint — notify frontend cleanly and clean up partial files
            logger.info("[Cancel] Pipeline stopped cleanly at checkpoint. Cleaning up partial upload & output files...")
            events_queue.put({"type": "cancelled", "message": "Proses berhasil dibatalkan."})

            # Clean up uploaded input file
            if input_path and input_path.exists():
                try:
                    os.unlink(input_path)
                    logger.info(f"[Cancel Clean] Deleted uploaded file: {input_path}")
                except Exception as e:
                    logger.warning(f"[Cancel Clean] Failed to delete uploaded file: {e}")

            # Clean up partial output folder
            target_out_dir = OUTPUT_DIR_PATH / input_path.stem
            if target_out_dir.exists():
                try:
                    shutil.rmtree(target_out_dir)
                    logger.info(f"[Cancel Clean] Deleted partial output directory: {target_out_dir}")
                except Exception as e:
                    logger.warning(f"[Cancel Clean] Failed to delete output directory: {e}")
        except Exception as e:
            events_queue.put({"type": "error", "error": str(e)})
        finally:
            _restore_provider_env(saved_env)
            if glossary_path and os.path.exists(glossary_path) and "glossary_" in glossary_path:
                try: os.unlink(glossary_path)
                except Exception: pass
            if memory_mode == "eco":
                if torch.cuda.is_available(): torch.cuda.empty_cache()
                gc.collect()

    thread = threading.Thread(target=run_worker)
    thread.start()

    async def event_generator():
        while True:
            try:
                evt = events_queue.get_nowait()
                yield f"data: {json.dumps(evt)}\n\n"
                if evt.get("type") in ("result", "error", "cancelled"):
                    break
            except queue.Empty:
                yield ": keepalive\n\n"
                await asyncio.sleep(0.08)

    return StreamingResponse(event_generator(), media_type="text/event-stream")


class BubbleEditItem(BaseModel):
    id: int
    bbox: List[int]
    text_translated: str
    label: Optional[str] = "text_bubble"
    font_size: Optional[int] = None
    font_family: Optional[str] = None
    is_bold: Optional[bool] = False
    is_italic: Optional[bool] = False
    offset_x: Optional[int] = 0
    offset_y: Optional[int] = 0
    text_color: Optional[str] = None
    stroke_color: Optional[str] = None
    rotation: Optional[float] = 0.0

class ReRenderRequest(BaseModel):
    image_url: str
    bubbles: List[BubbleEditItem]

@app.post("/api/cleanup-temp")
def trigger_cleanup_temp():
    """Trigger workspace temp cache cleanup when starting another comic or resetting session."""
    try:
        cleanup_temp_files()
        return {"status": "success", "message": "Temp cache cleaned up."}
    except Exception as e:
        logger.warning(f"Error during manual temp cleanup: {e}")
        return {"status": "success", "message": str(e)}

class ReInpaintRequest(BaseModel):
    image_url: str
    bubble_id: int
    bubbles: List[BubbleEditItem]

@app.post("/api/re-render")
def re_render_edited_text(req: ReRenderRequest):
    """Re-renders edited text on inpainted background image and returns updated static image URL."""
    try:
        # Parse image_url safely removing hostname/protocol (e.g. http://127.0.0.1:8000/output/...)
        parsed_path = urllib.parse.urlparse(req.image_url).path
        if "/output/" in parsed_path:
            rel_path = parsed_path.split("/output/")[-1]
        elif "/static/" in parsed_path:
            rel_path = parsed_path.split("/static/")[-1]
        else:
            rel_path = os.path.basename(parsed_path)

        # Path traversal security check
        safe_rel_path = os.path.normpath(rel_path.lstrip("/\\"))
        if safe_rel_path.startswith("..") or ".." in safe_rel_path:
            safe_rel_path = os.path.basename(safe_rel_path)

        img_path = (OUTPUT_DIR_PATH / safe_rel_path).resolve()
        out_resolved = OUTPUT_DIR_PATH.resolve()
        if not str(img_path).startswith(str(out_resolved)):
            img_path = out_resolved / os.path.basename(safe_rel_path)

        parent_dir = img_path.parent if img_path.parent.exists() else OUTPUT_DIR_PATH

        # Clean base_stem by removing _edited_XXXX suffixes
        base_stem = img_path.stem
        while "_edited_" in base_stem:
            base_stem = base_stem.rsplit("_edited_", 1)[0]
        
        # Seek clean inpainted background image specifically for this base_stem
        inpaint_candidates = (
            list(parent_dir.glob(f"{base_stem}_debug_inpainted.jpg")) +
            list(parent_dir.glob(f"{base_stem}_debug_inpainted.png")) +
            list(parent_dir.glob(f"{base_stem}_debug_inpainted.*")) +
            list(parent_dir.glob("*_debug_inpainted.*"))
        )

        if inpaint_candidates:
            bg_image_path = inpaint_candidates[0]
        else:
            bg_image_path = img_path

        if not bg_image_path.exists():
            bg_image_path = img_path

        with Image.open(bg_image_path) as img:
            image = img.convert("RGB")

        orig_candidates = (
            list(parent_dir.glob(f"{base_stem}_original.jpg")) +
            list(parent_dir.glob(f"{base_stem}_original.png")) +
            list(parent_dir.glob(f"{base_stem}_original.*")) +
            list(parent_dir.glob("*_original.*"))
        )
        orig_image = None
        if orig_candidates and orig_candidates[0].exists():
            with Image.open(orig_candidates[0]) as o_img:
                orig_image = o_img.convert("RGB")

        detections = []
        translations = []
        for b in req.bubbles:
            det_label = b.label or "text_bubble"
            det = BubbleDetection(bbox=tuple(b.bbox), label=det_label, confidence=1.0)
            det.idx = b.id
            detections.append(det)

            tr = TranslationResult(
                bubble_idx=b.id,
                original="",
                translated=b.text_translated,
                target_lang="id",
                font_size_override=b.font_size,
                font_family_override=b.font_family,
                is_bold=bool(b.is_bold),
                is_italic=bool(b.is_italic),
                offset_x=b.offset_x if b.offset_x is not None else 0,
                offset_y=b.offset_y if b.offset_y is not None else 0,
                textColor=b.text_color,
                strokeColor=b.stroke_color,
                rotation=b.rotation if b.rotation is not None else 0.0,
            )
            translations.append(tr)

        updated_img = render_translations(image, detections, translations, original_image=orig_image)

        edited_path = parent_dir / f"{base_stem}_edited_{uuid.uuid4().hex[:4]}.jpg"
        updated_img.save(edited_path, quality=95)

        rel_edited = os.path.relpath(edited_path, start=str(OUTPUT_DIR_PATH)).replace("\\", "/")
        
        # Return fitted font sizes so frontend can persist them
        fitted_sizes = {}
        for tr in translations:
            fs = getattr(tr, 'fitted_font_size', None) or getattr(tr, 'font_size_override', None)
            if fs:
                fitted_sizes[tr.bubble_idx] = fs
        
        return {
            "status": "success",
            "updated_image_url": f"/output/{rel_edited}",
            "fitted_font_sizes": fitted_sizes
        }
    except Exception as e:
        logger.error(f"Re-render failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Re-render error: {str(e)}")

@app.post("/api/re-inpaint-bubble")
def re_inpaint_single_bubble(req: ReInpaintRequest):
    """Re-runs inpainting/cleaning on a specific speech bubble bounding box."""
    try:
        parsed_path = urllib.parse.urlparse(req.image_url).path
        if "/output/" in parsed_path:
            rel_path = parsed_path.split("/output/")[-1]
        elif "/static/" in parsed_path:
            rel_path = parsed_path.split("/static/")[-1]
        else:
            rel_path = os.path.basename(parsed_path)

        img_path = OUTPUT_DIR_PATH / rel_path.lstrip("/\\")
        parent_dir = img_path.parent if img_path.parent.exists() else OUTPUT_DIR_PATH

        inpaint_candidates = (
            list(parent_dir.glob("*_debug_inpainted.jpg")) +
            list(parent_dir.glob("*_debug_inpainted.png")) +
            list(parent_dir.glob("*_debug_inpainted.*"))
        )

        bg_path = inpaint_candidates[0] if inpaint_candidates else img_path
        if not bg_path.exists():
            raise FileNotFoundError("Background image not found")

        with Image.open(bg_path) as img:
            bg_image = img.convert("RGB").copy()

        target_b = next((b for b in req.bubbles if b.id == req.bubble_id), None)
        if target_b and len(target_b.bbox) == 4:
            x1, y1, x2, y2 = target_b.bbox
            draw = ImageDraw.Draw(bg_image)
            padding = 4
            draw.rectangle([x1 + padding, y1 + padding, x2 - padding, y2 - padding], fill=(255, 255, 255))

        detections = []
        translations = []
        for b in req.bubbles:
            det = BubbleDetection(bbox=tuple(b.bbox), label="bubble", confidence=1.0)
            det.idx = b.id
            detections.append(det)

            tr = TranslationResult(
                bubble_idx=b.id,
                original="",
                translated=b.text_translated,
                target_lang="id",
                font_size_override=b.font_size,
                font_family_override=b.font_family,
                is_bold=bool(b.is_bold),
                is_italic=bool(b.is_italic),
                offset_x=b.offset_x if b.offset_x is not None else 0,
                offset_y=b.offset_y if b.offset_y is not None else 0,
                textColor=b.text_color,
                strokeColor=b.stroke_color,
            )
            translations.append(tr)

        orig_candidates = (
            list(parent_dir.glob("*_original.jpg")) +
            list(parent_dir.glob("*_original.png"))
        )
        orig_image = None
        if orig_candidates and orig_candidates[0].exists():
            with Image.open(orig_candidates[0]) as o_img:
                orig_image = o_img.convert("RGB")

        updated_img = render_translations(bg_image, detections, translations, original_image=orig_image)
        edited_path = parent_dir / f"{img_path.stem}_reinpaint_{uuid.uuid4().hex[:4]}.jpg"
        updated_img.save(edited_path, quality=95)

        rel_edited = os.path.relpath(edited_path, start=str(OUTPUT_DIR_PATH)).replace("\\", "/")
        return {
            "status": "success",
            "updated_image_url": f"/output/{rel_edited}"
        }
    except Exception as e:
        logger.error(f"Re-inpaint failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Re-inpaint error: {str(e)}")

@app.post("/api/unload-models")
def unload_models_from_memory():
    """Frees PyTorch VRAM and RAM cache when idle."""
    try:
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
            torch.cuda.ipc_collect()
        gc.collect()
        logger.info("Successfully unloaded model memory cache.")
        return {"status": "success", "message": "Models unloaded from memory"}
    except Exception as e:
        logger.error(f"Failed to unload models: {e}")
        return {"status": "error", "detail": str(e)}

class SaveToFolderRequest(BaseModel):
    image_url: str
    destination_path: str

@app.post("/api/save-to-folder")
def api_save_to_folder(req: SaveToFolderRequest):
    """Saves a translated image directly to a custom destination path on local disk."""
    try:
        parsed_path = urllib.parse.urlparse(req.image_url).path
        rel_path = parsed_path.lstrip("/output/").replace("/", os.sep)
        source_file = (OUTPUT_DIR_PATH / rel_path).resolve()

        if not source_file.exists():
            raise HTTPException(status_code=404, detail="Source image not found in output cache")

        dest = Path(req.destination_path).resolve()
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source_file, dest)

        logger.info(f"Saved translated file to: {dest}")
        return {"status": "success", "saved_path": str(dest)}
    except Exception as e:
        logger.error(f"Failed to save to folder: {e}")
        raise HTTPException(status_code=500, detail=f"Save failed: {str(e)}")

class TestKeyRequest(BaseModel):
    service: str
    api_key: str
    model_id: Optional[str] = ""
    endpoint_url: Optional[str] = ""

@app.post("/api/test-key")
def api_test_key(req: TestKeyRequest):
    """Verifies API key validity against the specified provider using real HTTP requests."""
    import requests  # type: ignore
    service = req.service.lower()
    api_key = req.api_key.strip()
    endpoint = (req.endpoint_url or "").strip()

    if not api_key and service != "custom":
        return {"status": "error", "message": "API Key tidak boleh kosong."}

    try:
        if service in ("openrouter", "custom"):
            target_url = (
                "https://openrouter.ai/api/v1/chat/completions"
                if service == "openrouter" else custom_chat_endpoint(endpoint)
            )
            model = (req.model_id or "").strip() or ("openrouter/free" if service == "openrouter" else "default")
            res = requests.post(
                target_url,
                headers={"Authorization": f"Bearer {api_key}"} if api_key else {},
                json={"model": model, "messages": [{"role": "user", "content": "Reply with OK."}]},
                timeout=20,
                allow_redirects=False,
            )
            check_chat_status(res.status_code)
            try:
                content = res.json()["choices"][0]["message"]["content"]
            except (KeyError, IndexError, ValueError, TypeError):
                content = None
            if not isinstance(content, str) or not content.strip():
                raise TranslationError("Endpoint tidak mengembalikan jawaban chat yang valid.")
            return {"status": "success", "message": "Model berhasil menjawab.", "key_label": model}

        elif service == "openai":
            res = requests.get(
                "https://api.openai.com/v1/models",
                headers={"Authorization": f"Bearer {api_key}"},
                timeout=8
            )
            if res.status_code == 200:
                return {"status": "success", "message": "OpenAI API Key Valid!", "key_label": "OpenAI"}
            else:
                return {"status": "error", "message": f"OpenAI Key Invalid (Status {res.status_code})", "status_code": res.status_code}

        elif service == "gemini":
            res = requests.get(
                f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}",
                timeout=8
            )
            if res.status_code == 200:
                return {"status": "success", "message": "Google Gemini API Key Valid!", "key_label": "Gemini"}
            else:
                return {"status": "error", "message": f"Gemini Key Invalid (Status {res.status_code})", "status_code": res.status_code}

        else:
            return {"status": "success", "message": f"Provider {service} dikonfigurasi.", "key_label": service}

    except TranslationError as error:
        return {"status": "error", "message": str(error)}
    except requests.exceptions.RequestException:
        return {"status": "error", "message": "Gagal menghubungi provider. Periksa koneksi dan URL API."}


if __name__ == "__main__":
    import uvicorn
    print("\n🚀 Starting Manga Translator FastAPI Server on http://127.0.0.1:8000...")
    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=True)
