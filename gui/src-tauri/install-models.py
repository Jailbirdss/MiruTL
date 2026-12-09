"""Download the pinned model files needed by the installed CPU backend."""

import hashlib
import http.client
import json
import os
import re
import shutil
import sys
import tarfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path


def matches(path, record):
    if not path.is_file() or path.stat().st_size != record["size"]:
        return False
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest() == record["sha256"]


def download(url, partial, label, expected_size=None):
    for attempt in range(3):
        offset = partial.stat().st_size if partial.exists() else 0
        headers = {"User-Agent": "MiruTL-Installer/0.1", "Accept-Encoding": "identity"}
        if offset:
            headers["Range"] = f"bytes={offset}-"
        try:
            request = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(request, timeout=30) as response:
                if response.status == 206:
                    match = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", response.headers.get("Content-Range", ""))
                    if not match or int(match[1]) != offset:
                        raise ValueError("Invalid resume response.")
                    total = int(match[3])
                else:
                    offset = 0
                    total = int(response.headers.get("Content-Length", 0))
                if expected_size is not None and total and total != expected_size:
                    raise ValueError("Unexpected download size.")
                if not total:
                    total = expected_size or 0
                downloaded = offset
                last_percent = -10
                with partial.open("ab" if offset else "wb") as target:
                    while block := response.read(256 * 1024):
                        target.write(block)
                        downloaded += len(block)
                        if total:
                            percent = min(100, downloaded * 100 // total)
                            if percent >= last_percent + 10 or percent == 100:
                                print(f"{label}: {percent}% ({downloaded / 2**20:.1f} MiB)", flush=True)
                                last_percent = percent
                if total and downloaded != total:
                    raise OSError("Incomplete download.")
                return
        except urllib.error.HTTPError as error:
            if error.code == 416 and offset:
                partial.unlink(missing_ok=True)
            else:
                print(f"{label}: HTTP {error.code}", flush=True)
        except (OSError, ValueError, http.client.HTTPException):
            print(f"{label}: transfer interrupted.", flush=True)
        if attempt < 2:
            time.sleep(1 + attempt)
    raise OSError(f"{label}: download failed. Run setup again to resume.")


def extract(partial, record, entries, root):
    with (zipfile.ZipFile(partial) if record["kind"] == "zip" else tarfile.open(partial, "r:*")) as archive:
        if record["kind"] == "zip":
            members = [(Path(item.filename).name, item.file_size, item) for item in archive.infolist() if not item.is_dir()]
            open_member = archive.open
        else:
            members = [(Path(item.name).name, item.size, item) for item in archive if item.isfile()]
            open_member = archive.extractfile
        for entry in entries:
            destination = root / entry["path"]
            candidates = [member for name, size, member in members if name == destination.name and size == entry["size"]]
            if len(candidates) != 1:
                raise ValueError(f"Missing or ambiguous archive member: {destination.name}")
            destination.parent.mkdir(parents=True, exist_ok=True)
            pending = destination.with_suffix(destination.suffix + ".extracting")
            with open_member(candidates[0]) as source, pending.open("wb") as target:
                shutil.copyfileobj(source, target)
            if not matches(pending, entry):
                pending.unlink(missing_ok=True)
                raise ValueError(f"Model checksum mismatch: {destination.name}")
            pending.replace(destination)


def main(root):
    manifest = json.loads(Path(__file__).with_name("models.json").read_text(encoding="utf-8"))
    partial_dir = root / ".downloads"
    partial_dir.mkdir(parents=True, exist_ok=True)
    update_status = os.getenv("MIRUTL_UPDATE_STATUS")
    for index, record in enumerate(manifest["downloads"], start=1):
        if update_status:
            try:
                Path(update_status).write_text(f"models {index} {len(manifest['downloads'])}", encoding="ascii")
            except OSError:
                pass
        label = f"[{index}/{len(manifest['downloads'])}] {record['name']}"
        entries = [entry for entry in record["files"] if not matches(root / entry["path"], entry)]
        if not entries:
            print(f"{label}: already available", flush=True)
            continue
        partial = partial_dir / f"{index}-{hashlib.sha256(record['url'].encode()).hexdigest()[:12]}.part"
        entry = entries[0]
        if record["kind"] == "file" and partial.exists() and partial.stat().st_size >= entry["size"]:
            if not matches(partial, entry):
                partial.unlink()
        if record["kind"] != "file" or not matches(partial, entry):
            download(record["url"], partial, label, entry["size"] if record["kind"] == "file" else None)
        try:
            if record["kind"] == "file":
                if not matches(partial, entry):
                    raise ValueError(f"{label}: downloaded file checksum mismatch.")
                destination = root / entry["path"]
                destination.parent.mkdir(parents=True, exist_ok=True)
                partial.replace(destination)
            else:
                extract(partial, record, entries, root)
                partial.unlink()
        except (ValueError, tarfile.TarError, zipfile.BadZipFile):
            partial.unlink(missing_ok=True)
            raise
    for path, revision in manifest["refs"].items():
        reference = root / path
        reference.parent.mkdir(parents=True, exist_ok=True)
        reference.write_text(revision, encoding="utf-8")
    print("All MiruTL models are ready.", flush=True)


if __name__ == "__main__":
    try:
        main(Path(sys.argv[1]))
    except (OSError, ValueError, tarfile.TarError, zipfile.BadZipFile) as error:
        sys.exit(str(error))
