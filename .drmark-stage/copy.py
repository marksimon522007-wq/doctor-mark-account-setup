import concurrent.futures
import hashlib
import json
import pathlib
import re
import subprocess
import tempfile

entries = json.loads(pathlib.Path(".drmark-stage/manifest.json").read_text())
assert len(entries) == 22 and len({r["path"] for r in entries}) == 22

def download(item):
    assert re.fullmatch(r"[A-Za-z0-9_-]{15,100}", item["id"])
    assert re.fullmatch(r"library/pdfs/(ol|as|a2)/[a-z0-9-]+\.pdf", item["path"])
    target = pathlib.Path(item["path"])
    target.parent.mkdir(parents=True, exist_ok=True)
    url = "https://drive.usercontent.google.com/download?id=" + item["id"] + "&export=download&confirm=t"
    with tempfile.TemporaryDirectory() as tmp:
        path = pathlib.Path(tmp) / "source.pdf"
        subprocess.run(["curl", "--silent", "--show-error", "--fail", "--location", "--retry", "2", "--max-time", "120", "-o", str(path), url], check=True)
        assert path.stat().st_size == item["bytes"], f"Size mismatch: {target}"
        with path.open("rb") as f:
            assert f.read(5) == b"%PDF-", f"Not a PDF: {target}"
            f.seek(0)
            digest = hashlib.sha1(f"blob {item['bytes']}\0".encode())
            for chunk in iter(lambda: f.read(1024 * 1024), b""):
                digest.update(chunk)
        assert digest.hexdigest() == item["sha"], f"Original byte check failed: {target}"
        path.replace(target)
    print(f"VERIFIED {target} {item['bytes']} bytes {item['sha']}", flush=True)

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    list(pool.map(download, entries))
print("All 22 source PDFs verified.", flush=True)
