"""Local vocabulary practice API."""
import os
import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from app import commons

ROOT = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("QUIZLET_DB_PATH", ROOT.parent / "quizlet.db"))

# Original examples written for this application; levels are approximate.
ITEMS = [
    {"id": 1, "term": "curious", "kind": "word", "level": "B1", "definition": "Wanting to learn or know more about something.", "example": "Mina was curious about the little shop on her street."},
    {"id": 2, "term": "make a plan", "kind": "phrase", "level": "B1", "definition": "To decide what you want to do and how to do it.", "example": "Let's make a plan for the weekend."},
    {"id": 3, "term": "notice", "kind": "word", "level": "B1", "definition": "To see or become aware of something.", "example": "Did you notice the new flowers outside?"},
    {"id": 4, "term": "figure out", "kind": "phrase", "level": "B1", "definition": "To find an answer or understand something after thinking.", "example": "We finally figured out how to open the window."},
    {"id": 5, "term": "reliable", "kind": "word", "level": "B1", "definition": "Able to be trusted to do what is expected.", "example": "Sam is reliable and always arrives on time."},
    {"id": 6, "term": "take your time", "kind": "phrase", "level": "B1", "definition": "To do something without rushing.", "example": "Take your time choosing a book to read."},
    {"id": 7, "term": "hesitate", "kind": "word", "level": "B2", "definition": "To pause because you are uncertain about what to do.", "example": "She hesitated before sharing her idea with the group."},
    {"id": 8, "term": "come up with", "kind": "phrase", "level": "B2", "definition": "To think of an idea, answer, or plan.", "example": "Our team came up with a simpler way to travel."},
    {"id": 9, "term": "subtle", "kind": "word", "level": "B2", "definition": "Not obvious; easy to miss unless you pay attention.", "example": "There was a subtle change in his tone."},
    {"id": 10, "term": "resilient", "kind": "word", "level": "C1", "definition": "Able to recover or adapt after difficulty.", "example": "The resilient community rebuilt its garden after the storm."},
    {"id": 11, "term": "weigh the options", "kind": "phrase", "level": "C1", "definition": "To consider the advantages and disadvantages of different choices.", "example": "We weighed the options before choosing a new office."},
    {"id": 12, "term": "nuance", "kind": "word", "level": "C1", "definition": "A small difference in meaning, feeling, or expression.", "example": "The translation captured the nuance of her reply."},
]
# Preserve the original IDs and their saved-card/image associations.
for item in ITEMS:
    item["topic"] = "everyday" if item["kind"] == "phrase" else "general"

ITEMS.extend([
    {"id": 13, "term": "back up", "kind": "phrase", "level": "B1", "topic": "it", "definition": "To make an extra copy of data for safekeeping.", "example": "Back up your files before updating the laptop."},
    {"id": 14, "term": "password", "kind": "word", "level": "B1", "topic": "it", "definition": "A secret set of characters used to access an account.", "example": "Use a different password for each account."},
    {"id": 15, "term": "debug", "kind": "word", "level": "B2", "topic": "it", "definition": "To find and fix problems in software.", "example": "We debugged the app after the button stopped working."},
    {"id": 16, "term": "deploy", "kind": "word", "level": "B2", "topic": "it", "definition": "To make software available in an environment where it can run.", "example": "The team will deploy the update tomorrow."},
    {"id": 17, "term": "network", "kind": "word", "level": "B1", "topic": "it", "definition": "A group of connected devices that share information.", "example": "The printer is connected to our office network."},
    {"id": 18, "term": "training data", "kind": "phrase", "level": "B2", "topic": "ai", "definition": "Examples used to help a model learn patterns.", "example": "The team checked the training data for errors."},
    {"id": 19, "term": "prompt", "kind": "word", "level": "B1", "topic": "ai", "definition": "An instruction or input given to an AI system.", "example": "Her prompt asked the assistant to suggest a title."},
    {"id": 20, "term": "hallucination", "kind": "word", "level": "C1", "topic": "ai", "definition": "An output from an AI system that presents invented information as fact.", "example": "The made-up reference was an AI hallucination."},
    {"id": 21, "term": "model", "kind": "word", "level": "B1", "topic": "ai", "definition": "A system that uses learned patterns to make predictions or generate output.", "example": "The model suggested a reply to the message."},
    {"id": 22, "term": "evaluate", "kind": "word", "level": "B2", "topic": "ai", "definition": "To check how well a system performs on a task.", "example": "We evaluate the model using a separate set of examples."},
    {"id": 23, "term": "sounds good", "kind": "phrase", "level": "B1", "topic": "everyday", "definition": "A casual way to say that you agree with a suggestion.", "example": "Lunch at one? Sounds good!"},
    {"id": 24, "term": "no worries", "kind": "phrase", "level": "B1", "topic": "everyday", "definition": "A casual way to say that a problem is not important.", "example": "No worries, I can wait a few minutes."},
    {"id": 25, "term": "let me know", "kind": "phrase", "level": "B1", "topic": "everyday", "definition": "Tell me when you have information or have decided.", "example": "Let me know if you need any help."},
    {"id": 26, "term": "I'm running late", "kind": "phrase", "level": "B1", "topic": "everyday", "definition": "I expect to arrive later than planned.", "example": "I'm running late, but I'll be there soon."},
    {"id": 27, "term": "that makes sense", "kind": "phrase", "level": "B1", "topic": "everyday", "definition": "A way to say that you understand an explanation or find it reasonable.", "example": "That makes sense; let's try your idea."},
])
ITEMS.extend(json.loads((ROOT / "data" / "original-vocabulary.json").read_text(encoding="utf-8")))
ITEMS.extend(json.loads((ROOT / "data" / "ielts-practice.json").read_text(encoding="utf-8")))
ITEMS.extend(json.loads((ROOT / "data" / "advanced-c2.json").read_text(encoding="utf-8")))
ITEM_IDS = {item["id"] for item in ITEMS}
app = FastAPI(title="Afterword")
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")

@contextmanager
def database():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    try:
        with connection:
            connection.execute("CREATE TABLE IF NOT EXISTS saved_cards (item_id INTEGER PRIMARY KEY)")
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
    if item_id not in ITEM_IDS:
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

# Optional S3-compatible storage. The browser never receives storage credentials.
def s3_client():
    if not os.environ.get("S3_BUCKET"):
        return None
    import boto3
    from botocore.config import Config
    return boto3.client("s3", endpoint_url=os.environ.get("S3_ENDPOINT_URL"),
                        region_name=os.environ.get("S3_REGION", "us-east-1"),
                        aws_access_key_id=os.environ.get("S3_ACCESS_KEY"),
                        aws_secret_access_key=os.environ.get("S3_SECRET_KEY"),
                        config=Config(connect_timeout=2, read_timeout=4, retries={"max_attempts": 0}, s3={"addressing_style": "path"}))

def cached_commons(item_id: int):
    with database() as connection:
        connection.execute("CREATE TABLE IF NOT EXISTS commons_images (item_id INTEGER PRIMARY KEY, image BLOB NOT NULL, mime TEXT NOT NULL, metadata TEXT NOT NULL)")
        row = connection.execute("SELECT image, mime, metadata FROM commons_images WHERE item_id = ?", (item_id,)).fetchone()
    if row:
        return {"image": row[0], "mime": row[1], "metadata": json.loads(row[2])}
    # Manually reviewed samples ship separately; existing generated artwork remains untouched.
    manifest = ROOT / "data" / "commons-prefill.json"
    image_file = ROOT / "static" / "commons-prefill" / f"{item_id}.img"
    if manifest.is_file() and image_file.is_file():
        entry = json.loads(manifest.read_text(encoding="utf-8")).get(str(item_id))
        if entry:
            return {"image": image_file.read_bytes(), "mime": entry["mime"], "metadata": entry["metadata"]}
    return None

@app.get("/api/commons/search/{item_id}")
def search_commons(item_id: int):
    check_id(item_id)
    term = next(item["term"] for item in ITEMS if item["id"] == item_id)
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
        connection.execute("CREATE TABLE IF NOT EXISTS commons_images (item_id INTEGER PRIMARY KEY, image BLOB NOT NULL, mime TEXT NOT NULL, metadata TEXT NOT NULL)")
        connection.execute("INSERT OR REPLACE INTO commons_images (item_id, image, mime, metadata) VALUES (?, ?, ?, ?)", (item_id, content, mime, json.dumps(metadata)))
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
    cached = cached_commons(item_id)
    if cached:
        return {"available": True, "source": "commons", "attribution": cached["metadata"]}
    return {"available": False}

@app.get("/api/images/{item_id}")
def image(item_id: int):
    from fastapi.responses import StreamingResponse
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
            return StreamingResponse(chunks(), media_type="image/jpeg", headers={"Cache-Control": "no-store"})
    except Exception:
        pass  # Storage is optional; the local illustration remains usable.
    bundled = ROOT / "static" / "card-images" / f"{item_id}.jpg"
    if bundled.is_file():
        return FileResponse(bundled, media_type="image/jpeg", headers={"Cache-Control": "no-store"})
    cached = cached_commons(item_id)
    if cached:
        return Response(cached["image"], media_type=cached["mime"], headers={"Cache-Control": "no-store"})
    return FileResponse(ROOT / "static" / "illustration.svg", media_type="image/svg+xml", headers={"Cache-Control": "no-store"})

@app.put("/api/images/{item_id}")
async def upload_image(item_id: int, request: Request):
    import tempfile
    from PIL import Image, UnidentifiedImageError
    import warnings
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
                warnings.simplefilter('error', Image.DecompressionBombWarning)
                with Image.open(image_file) as image:
                    if image.format != 'JPEG':
                        raise ValueError('Not a JPEG')
                    image.load()
        try:
            await run_in_threadpool(validate)
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
            raise HTTPException(status_code=400, detail="Invalid JPEG image")
        image_file.seek(0)
        try:
            await run_in_threadpool(client.upload_fileobj, image_file, os.environ["S3_BUCKET"], f"cards/{item_id}.jpg", ExtraArgs={"ContentType": "image/jpeg"})
        except Exception:
            raise HTTPException(status_code=503, detail="Image storage is unavailable")
    return {"uploaded": True}
