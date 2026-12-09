"""Disk-backed jobs for the Studio. Each page is committed independently."""

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps
from pydantic import BaseModel


IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


class Archive(BaseModel):
    id: str
    name: str


class JobOptions(BaseModel):
    source: str
    target: str
    font: str
    archives: list[Archive | None]


class StudioJobs:
    def __init__(self, directory: Path, output: Path):
        self.directory = directory
        self.output = output

    def _folder(self, job_id: UUID) -> Path:
        return self.directory / job_id.hex

    @staticmethod
    def _write(folder: Path, job: dict):
        temporary = folder / "job.tmp"
        temporary.write_text(json.dumps(job, ensure_ascii=False), encoding="utf-8")
        temporary.replace(folder / "job.json")

    def create(self, options: JobOptions, files: list[UploadFile]) -> dict:
        if not files or len(files) != len(options.archives):
            raise HTTPException(422, "Daftar halaman tidak valid.")
        folder = self._folder(uuid4())
        folder.mkdir(parents=True)
        job = {
            "id": folder.name,
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "source": options.source,
            "target": options.target,
            "font": options.font,
            "pages": [],
        }
        try:
            for index, (file, archive) in enumerate(zip(files, options.archives)):
                name = Path((file.filename or "").replace("\\", "/")).name
                extension = Path(name).suffix.lower()
                if extension not in IMAGE_EXTENSIONS:
                    raise HTTPException(415, "Format gambar tidak didukung.")
                path = folder / f"studio_{folder.name}_{index}{extension}"
                with path.open("wb") as stream:
                    shutil.copyfileobj(file.file, stream)
                job["pages"].append({
                    "name": name,
                    "archive": archive.model_dump() if archive else None,
                    "file": path.name,
                    "result": None,
                })
            self._write(folder, job)
            return job
        except Exception:
            shutil.rmtree(folder)
            raise

    def get(self, job_id: UUID) -> dict:
        try:
            return json.loads((self._folder(job_id) / "job.json").read_text(encoding="utf-8"))
        except FileNotFoundError:
            raise HTTPException(404, "Pekerjaan terjemahan tidak ditemukan.") from None

    def list(self) -> list[dict]:
        jobs = []
        for manifest in self.directory.glob("*/job.json"):
            try:
                job = json.loads(manifest.read_text(encoding="utf-8"))
            except FileNotFoundError:
                continue
            pages = job["pages"]
            jobs.append({
                "id": job["id"],
                "createdAt": job["createdAt"],
                "source": job["source"],
                "target": job["target"],
                "title": ", ".join(dict.fromkeys(
                    page["archive"]["name"] for page in pages if page["archive"]
                )) or pages[0]["name"],
                "total": len(pages),
                "finished": sum(page["result"] is not None for page in pages),
            })
        return sorted(jobs, key=lambda job: job["createdAt"], reverse=True)

    def page(self, job_id: UUID, index: int) -> tuple[dict, dict, Path]:
        job = self.get(job_id)
        if not 0 <= index < len(job["pages"]):
            raise HTTPException(404, "Halaman tidak ditemukan.")
        page = job["pages"][index]
        return job, page, self._folder(job_id) / page["file"]

    def thumbnail(self, job_id: UUID) -> bytes:
        job = self.get(job_id)
        folder = self._folder(job_id)
        sources = []
        for index, page in enumerate(job["pages"]):
            if page["result"] is not None and page["result"].get("outcome") != "no_text":
                stem = Path(page["file"]).stem
                sources.append((self.output / stem / f"{stem}_result.jpg", folder / f"thumbnail-result-{index}.jpg"))
                break
        sources.append((folder / job["pages"][0]["file"], folder / "thumbnail-original.jpg"))

        for source, cache in sources:
            temporary = folder / f"thumbnail-{uuid4().hex}.tmp"
            try:
                source_mtime = source.stat().st_mtime_ns
                if cache.is_file() and cache.stat().st_mtime_ns >= source_mtime:
                    return cache.read_bytes()
                with Image.open(source) as image:
                    image.thumbnail((192, 192))
                    ImageOps.exif_transpose(image, in_place=True)
                    image.convert("RGB").save(temporary, format="JPEG", quality=82)
                preview = temporary.read_bytes()
                temporary.replace(cache)
                return preview
            except (OSError, ValueError, Image.DecompressionBombError):
                continue
            finally:
                temporary.unlink(missing_ok=True)
        raise HTTPException(404, "Pratinjau gambar tidak tersedia.")

    def finish_page(self, job_id: UUID, job: dict, index: int, result: dict):
        job["pages"][index]["result"] = result
        self._write(self._folder(job_id), job)

    def delete(self, job_id: UUID):
        job = self.get(job_id)
        for page in job["pages"]:
            self.discard_output(Path(page["file"]).stem)
        shutil.rmtree(self._folder(job_id))

    def discard_output(self, stem: str):
        path = self.output / stem
        if path.exists():
            shutil.rmtree(path)
