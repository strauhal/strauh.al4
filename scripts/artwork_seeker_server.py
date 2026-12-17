#!/usr/bin/env python3
"""Serve a local progress dashboard for the artwork catalog review."""

import argparse
import csv
import json
import re
from collections import Counter, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock, Thread
from urllib.parse import parse_qs, urlsplit

from review_artwork_catalog import (
    CATALOG, LEDGER, ROOT, add_collection_leads, add_nga_images, research_queue,
)


def ledger_rows():
    with LEDGER.open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


class SeekerRun:
    def __init__(self, args):
        self.args = args
        rows = ledger_rows()
        self.starting_verified = {row["artwork_key"] for row in rows if row["status"] == "verified"}
        self.entries = list(research_queue(rows, re.compile("."), 0, len(rows)))
        self.phase = "Starting"
        self.checked = 0
        self.batches = deque(maxlen=12)
        self.results = []
        self.notes_lock = Lock()
        self.notes = json.loads(args.notes.read_text(encoding="utf-8")) if args.notes.exists() else {}

    def scan(self):
        try:
            if self.args.moma_csv:
                self.phase = "Matching against the MoMA collection"
                add_collection_leads(self.entries, "moma", self.args.moma_csv)
            if self.args.nga_csv:
                self.phase = "Matching against the National Gallery of Art collection"
                add_collection_leads(self.entries, "nga", self.args.nga_csv)
                if self.args.nga_images_csv:
                    self.phase = "Attaching National Gallery comparison images"
                    add_nga_images(self.entries, self.args.nga_images_csv)
            if self.args.cleveland_csv:
                self.phase = "Matching against the Cleveland Museum of Art collection"
                add_collection_leads(self.entries, "cleveland", self.args.cleveland_csv)
            self.phase = "Preparing review batches"
            for start in range(0, len(self.entries), self.args.batch_size):
                batch = self.entries[start:start + self.args.batch_size]
                self.results.extend(batch)
                self.batches.appendleft({
                    "number": start // self.args.batch_size + 1,
                    "count": len(batch),
                    "leads": sum(bool(self.leads(entry)) for entry in batch),
                })
                self.checked += len(batch)
            self.phase = "Index scan complete · verification in review"
        except (OSError, ValueError, KeyError) as error:
            self.phase = f"Index scan stopped · {error}"

    @staticmethod
    def leads(entry):
        return entry.get("moma_candidates", []) + entry.get("nga_candidates", []) + entry.get("cleveland_candidates", [])

    def confidence(self, entry):
        current = self.leads(entry)
        if len({lead["URL"] for lead in current}) > 1 or (current and entry["status"] == "ambiguous_variants"):
            return "ambiguous"
        if current:
            return "likely" if current[0].get("confidence") == "likely" else "provisional"
        return "earlier" if entry["existing_leads"] else "none"

    def snapshot(self, filters):
        rows = ledger_rows()
        statuses = {row["artwork_key"]: row["status"] for row in rows}
        counts = Counter(statuses.values())
        selection = filters.get("filter", ["leads"])[0]
        query = filters.get("q", [""])[0].casefold()
        page = max(0, int(filters.get("page", ["0"])[0]))
        groups = {name: [] for name in ("likely", "provisional", "ambiguous", "earlier", "none")}
        for entry in self.results:
            if statuses.get(entry["artwork_key"]) == "verified":
                continue
            groups[self.confidence(entry)].append(entry)
        leads = groups["likely"] + groups["provisional"] + groups["ambiguous"] + groups["earlier"]
        no_leads = groups["none"]

        if selection == "verified":
            catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
            items = [
                {"artwork_key": key, "gallery_label": item["title"], "record": item}
                for key, item in reversed(list(catalog.items()))
            ]
        elif selection in groups:
            items = groups[selection]
        elif selection == "notes":
            items = [item for item in leads + no_leads if item["artwork_key"] in self.notes]
        else:
            items = leads

        items = [entry for entry in items if query in entry["gallery_label"].casefold()]
        page = min(page, max(0, (len(items) - 1) // 25))
        return {
            "phase": self.phase, "checked": self.checked, "total": len(self.entries),
            "counts": dict(counts), "withLeads": len(leads), "withoutLeads": len(no_leads),
            "confidence": {name: len(entries) for name, entries in groups.items()},
            "verifiedThisRun": sum(
                status == "verified" and key not in self.starting_verified
                for key, status in statuses.items()
            ),
            "batches": list(self.batches), "page": page, "matches": len(items),
            "rows": [
                {**item, "note": self.notes.get(item["artwork_key"], ""),
                 "confidence": "verified" if "record" in item else self.confidence(item)}
                for item in items[page * 25:(page + 1) * 25]
            ],
        }

    def save_note(self, key, note):
        if key not in {entry["artwork_key"] for entry in self.entries} or not isinstance(note, str):
            raise ValueError("Unknown review entry.")
        if len(note) > 1200:
            raise ValueError("Review notes must be at most 1,200 characters.")
        with self.notes_lock:
            self.notes[key] = note.strip()
            if not self.notes[key]:
                self.notes.pop(key)
            self.args.notes.parent.mkdir(parents=True, exist_ok=True)
            pending = self.args.notes.with_suffix(".pending")
            pending.write_text(json.dumps(self.notes, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            pending.replace(self.args.notes)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--port", type=int, default=18766)
    cli.add_argument("--batch-size", type=int, default=40)
    cli.add_argument("--moma-csv", type=Path)
    cli.add_argument("--nga-csv", type=Path)
    cli.add_argument("--nga-images-csv", type=Path)
    cli.add_argument("--cleveland-csv", type=Path)
    cli.add_argument("--notes", type=Path, required=True)
    args = cli.parse_args()
    if not (args.moma_csv or args.nga_csv or args.cleveland_csv):
        cli.error("Provide at least one collection export.")
    if not 1 <= args.batch_size <= 250 or (args.nga_images_csv and not args.nga_csv):
        cli.error("Use a batch size of 1–250 and supply --nga-csv with NGA images.")
    origin = f"http://127.0.0.1:{args.port}"
    run = SeekerRun(args)
    dashboard = ROOT / "artwork-seeker.html"

    class Handler(BaseHTTPRequestHandler):
        def allowed_host(self):
            return self.headers.get("Host") == urlsplit(origin).netloc

        def respond(self, status, body, content_type="application/json; charset=utf-8"):
            if isinstance(body, dict):
                body = json.dumps(body, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if not self.allowed_host():
                return self.respond(403, {"error": "Use the loopback address."})
            location = urlsplit(self.path)
            if location.path == "/":
                return self.respond(200, dashboard.read_bytes(), "text/html; charset=utf-8")
            if location.path == "/api/run":
                try:
                    return self.respond(200, run.snapshot(parse_qs(location.query)))
                except (OSError, ValueError) as error:
                    return self.respond(400, {"error": str(error)})
            return self.respond(404, {"error": "Unknown route."})

        def do_POST(self):
            if (
                not self.allowed_host() or self.headers.get("Origin") != origin
                or self.headers.get_content_type() != "application/json"
            ):
                return self.respond(403, {"error": "Open the local dashboard to save notes."})
            if self.path != "/api/note":
                return self.respond(404, {"error": "Unknown route."})
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 8192:
                    raise ValueError("Invalid note size.")
                body = json.loads(self.rfile.read(size))
                run.save_note(body["artwork_key"], body["note"])
                return self.respond(200, {"saved": True})
            except (OSError, TypeError, ValueError, KeyError) as error:
                return self.respond(400, {"error": str(error)})

        def log_message(self, format, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        Thread(target=run.scan, daemon=True).start()
        print(f"Artwork Seeker · {origin}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
