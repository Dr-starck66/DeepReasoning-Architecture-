"""ASTRA DNS RESILIENCE: verified, pinned source recovery (stdlib only)."""
import argparse
import base64
import hashlib
import json
import os
import re
import tempfile
from pathlib import Path, PurePosixPath
from urllib.request import urlopen

SHA = re.compile(r"[0-9a-f]{40}")
REPO = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+")

def blob_sha(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()

def identity(repo, commit, path, sha):
    p = PurePosixPath(path)
    if not REPO.fullmatch(repo) or any(x in (".", "..") for x in repo.split("/")) or not SHA.fullmatch(commit) or not SHA.fullmatch(sha):
        raise ValueError("Pinned repository, commit and blob required")
    if not path or p.is_absolute() or any(x in ("", ".", "..") for x in path.split("/")) or not re.fullmatch(r"[A-Za-z0-9_./-]+", path):
        raise ValueError("Unsafe path")
    return p

def verify(data, expected):
    if not isinstance(data, bytes) or len(data) > 8 * 1024 * 1024:
        raise ValueError("Invalid or oversized blob")
    if blob_sha(data) != expected:
        raise ValueError("Git blob integrity mismatch")
    return data

def direct(repo, commit, path):
    with urlopen(f"https://raw.githubusercontent.com/{repo}/{commit}/{path}", timeout=5) as r:
        data = r.read(8 * 1024 * 1024 + 1)
    if len(data) > 8 * 1024 * 1024:
        raise ValueError("File too large")
    return data

def recover(repo, commit, path, sha, cache, snapshot=None, fetch=direct):
    p = identity(repo, commit, path, sha)
    cache = Path(cache) / repo / commit / p
    trace = []
    sources = [("direct_https", lambda: fetch(repo, commit, path))]
    if snapshot is not None:
        def connector():
            record = snapshot[path]
            if record["repo"] != repo or record["commit"] != commit or record["sha"] != sha:
                raise ValueError("Snapshot provenance mismatch")
            encoding = record.get("encoding", "utf-8")
            if encoding == "utf-8":
                return record["content"].encode("utf-8")
            if encoding == "base64":
                encoded = record["content"]
                if not isinstance(encoded, str) or len(encoded) > 12 * 1024 * 1024:
                    raise ValueError("Invalid or oversized base64")
                return base64.b64decode("".join(encoded.split()), validate=True)
            raise ValueError("Unsupported snapshot encoding")
        sources.append(("authorized_connector_snapshot", connector))
    sources.append(("verified_local_cache", cache.read_bytes))
    for name, load in sources:
        try:
            data = verify(load(), sha)
        except Exception as e:
            trace.append({"source": name, "status": "FAIL", "error": type(e).__name__})
            continue
        cache.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=cache.parent, delete=False) as f:
            f.write(data)
            tmp = f.name
        os.replace(tmp, cache)
        trace.append({"source": name, "status": "PASS"})
        return data, trace
    raise RuntimeError(json.dumps(trace))

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--cache", type=Path, required=True)
    args = parser.parse_args()
    records = json.loads(args.snapshot.read_text())
    for path, r in records.items():
        data, trace = recover(r["repo"], r["commit"], path, r["sha"], args.cache, records)
        print(json.dumps({"path":path,"sha":blob_sha(data),"trace":trace}))
