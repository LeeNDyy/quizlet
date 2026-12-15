"""Local vocabulary practice API."""
from contextlib import contextmanager
from functools import lru_cache
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import warnings

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app import commons

ROOT = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("QUIZLET_DB_PATH", ROOT.parent / "quizlet.db"))

DATA_FILES = (
    "core-vocabulary.json",
    "original-vocabulary.json",
    "ielts-practice.json",
    "advanced-c2.json",
)
ITEMS = [
    item
    for filename in DATA_FILES
    for item in json.loads((ROOT / "data" / filename).read_text(encoding="utf-8"))
]
ITEMS_BY_ID = {item["id"]: item for item in ITEMS}
ITEM_IDS = set(ITEMS_BY_ID)

app = FastAPI(title="Afterword")
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")

_NO_STORE = {"Cache-Control": "no-store"}


@contextmanager
def database():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    try:
        with connection:
            connection.execute("CREATE TABLE IF NOT EXISTS saved_cards (item_id INTEGER PRIMARY KEY)")
            connection.execute(
                "CREATE TABLE IF NOT EXISTS commons_images "
                "(item_id INTEGER PRIMARY KEY, image BLOB NOT NULL, mime TEXT NOT NULL, metadata TEXT NOT NULL)"
            )
            yield connection
    finally:
        connection.close()


@app.get("/")
def home():
    return FileResponse(ROOT / "static" / "landing.html")


@app.get("/saved")
def saved_page():
    return FileResponse(ROOT / "static" / "saved.html")


@app.get("/setup")
@app.get("/study")
def index():
    return FileResponse(ROOT / "static" / "index.html")


@app.get("/api/items")
def items():
    return ITEMS


@app.get("/api/saved")
def saved():
    with database() as connection:
        ids = [row[0] for row in connection.execute("SELECT item_id FROM saved_cards ORDER BY item_id")]
    return {"ids": ids}


def check_id(item_id: int):
    if item_id not in ITEMS_BY_ID:
        raise HTTPException(status_code=404, detail="Card not found")


@app.put("/api/saved/{item_id}")
def save(item_id: int):
    check_id(item_id)
    with database() as connection:
        connection.execute("INSERT OR IGNORE INTO saved_cards (item_id) VALUES (?)", (item_id,))
    return {"saved": True}


@app.delete("/api/saved/{item_id}")
def unsave(item_id: int):
    check_id(item_id)
    with database() as connection:
        connection.execute("DELETE FROM saved_cards WHERE item_id = ?", (item_id,))
    return {"saved": False}


@lru_cache(maxsize=4)
def _build_s3_client(endpoint_url: str | None, region: str, access_key: str | None, secret_key: str | None):
    import boto3
    from botocore.config import Config

    return boto3.client(
        "s3",
        endpoint_url=endpoint_url,
        region_name=region,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        config=Config(
            connect_timeout=2,
            read_timeout=4,
            retries={"max_attempts": 0},
            s3={"addressing_style": "path"},
        ),
    )


# Optional S3-compatible storage. The browser never receives storage credentials.
def s3_client():
    if not os.environ.get("S3_BUCKET"):
        return None
    return _build_s3_client(
        os.environ.get("S3_ENDPOINT_URL"),
        os.environ.get("S3_REGION", "us-east-1"),
        os.environ.get("S3_ACCESS_KEY"),
        os.environ.get("S3_SECRET_KEY"),
    )


@lru_cache(maxsize=4)
def _load_prefill_manifest(manifest_path: str, mtime_ns: int) -> dict:
    return json.loads(Path(manifest_path).read_text(encoding="utf-8"))


def cached_commons(item_id: int, include_bytes: bool = True):
    cols = "image, mime, metadata" if include_bytes else "NULL, mime, metadata"
    with database() as connection:
        row = connection.execute(
            f"SELECT {cols} FROM commons_images WHERE item_id = ?", (item_id,)
        ).fetchone()
    if row:
        return {"image": row[0], "mime": row[1], "metadata": json.loads(row[2])}

    # Manually reviewed samples ship separately; existing generated artwork remains untouched.
    manifest = ROOT / "data" / "commons-prefill.json"
    image_file = ROOT / "static" / "commons-prefill" / f"{item_id}.img"
    if manifest.is_file() and image_file.is_file():
        entry = _load_prefill_manifest(str(manifest), manifest.stat().st_mtime_ns).get(str(item_id))
        if entry:
            return {"path": image_file, "mime": entry["mime"], "metadata": entry["metadata"]}
    return None


@app.get("/api/commons/search/{item_id}")
def search_commons(item_id: int):
    check_id(item_id)
    term = ITEMS_BY_ID[item_id]["term"]
    try:
        return {"query": term, "results": commons.search(term)}
    except commons.CommonsError:
        raise HTTPException(status_code=503, detail="Wikimedia Commons is unavailable. Try again when online.")


class CommonsSelection(BaseModel):
    title: str = Field(min_length=6, max_length=300)


@app.post("/api/commons/select/{item_id}")
def select_commons(item_id: int, selection: CommonsSelection):
    check_id(item_id)
    try:
        metadata, content, mime = commons.fetch_selected(selection.title)
    except commons.CommonsError as error:
        raise HTTPException(status_code=502, detail=str(error))
    # Separate storage ensures a user upload or local illustration is never overwritten.
    with database() as connection:
        connection.execute(
            "INSERT OR REPLACE INTO commons_images (item_id, image, mime, metadata) VALUES (?, ?, ?, ?)",
            (item_id, content, mime, json.dumps(metadata)),
        )
    return {"saved": True}


@app.get("/api/images/{item_id}/availability")
def image_availability(item_id: int):
    check_id(item_id)
    try:
        client = s3_client()
        if client:
            client.head_object(Bucket=os.environ["S3_BUCKET"], Key=f"cards/{item_id}.jpg")
            return {"available": True, "source": "upload"}
    except Exception:
        pass
    if (ROOT / "static" / "card-images" / f"{item_id}.jpg").is_file():
        return {"available": True, "source": "bundled"}
    cached = cached_commons(item_id, include_bytes=False)
    if cached:
        return {"available": True, "source": "commons", "attribution": cached["metadata"]}
    return {"available": False}


@app.get("/api/images/{item_id}")
def image(item_id: int):
    check_id(item_id)
    try:
        client = s3_client()
        if client:
            obj = client.get_object(Bucket=os.environ["S3_BUCKET"], Key=f"cards/{item_id}.jpg")
            body = obj["Body"]

            def chunks():
                try:
                    yield from body.iter_chunks(chunk_size=65536)
                finally:
                    body.close()

            return StreamingResponse(chunks(), media_type="image/jpeg", headers=_NO_STORE)
    except Exception:
        pass  # Storage is optional; the local illustration remains usable.
    bundled = ROOT / "static" / "card-images" / f"{item_id}.jpg"
    if bundled.is_file():
        return FileResponse(bundled, media_type="image/jpeg", headers=_NO_STORE)
    cached = cached_commons(item_id)
    if cached:
        if "path" in cached:
            return FileResponse(cached["path"], media_type=cached["mime"], headers=_NO_STORE)
        return Response(cached["image"], media_type=cached["mime"], headers=_NO_STORE)
    return FileResponse(ROOT / "static" / "illustration.svg", media_type="image/svg+xml", headers=_NO_STORE)


@app.put("/api/images/{item_id}")
async def upload_image(item_id: int, request: Request):
    check_id(item_id)
    if request.headers.get("content-type", "").split(";")[0] != "image/jpeg":
        raise HTTPException(status_code=415, detail="Only JPEG images are supported")
    try:
        client = await run_in_threadpool(s3_client)
    except Exception:
        client = None
    if not client:
        raise HTTPException(status_code=503, detail="Image storage is not configured")
    with tempfile.TemporaryFile() as image_file:
        size = 0
        async for chunk in request.stream():
            size += len(chunk)
            if size > 5 * 1024 * 1024:
                raise HTTPException(status_code=413, detail="Image exceeds 5 MB")
            image_file.write(chunk)
        image_file.seek(0)

        def validate():
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                with Image.open(image_file) as img:
                    if img.format != "JPEG":
                        raise ValueError("Not a JPEG")
                    img.load()

        try:
            await run_in_threadpool(validate)
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
            raise HTTPException(status_code=400, detail="Invalid JPEG image")
        image_file.seek(0)
        try:
            await run_in_threadpool(
                client.upload_fileobj,
                image_file,
                os.environ["S3_BUCKET"],
                f"cards/{item_id}.jpg",
                ExtraArgs={"ContentType": "image/jpeg"},
            )
        except Exception:
            raise HTTPException(status_code=503, detail="Image storage is unavailable")
    return {"uploaded": True}
