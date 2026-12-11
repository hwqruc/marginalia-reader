"""Offline-safe library backups with atomic creation and non-overwriting restoration."""
import argparse
import hashlib
import re
import shutil
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

from .store import DATA, ID_PATTERN

ARCHIVE_DB = "library.sqlite3"
ARCHIVE_PDF = re.compile(r"pdf/([a-f0-9]{64})\.pdf")


def library_ids(database):
    with closing(sqlite3.connect(database)) as connection:
        if connection.execute("PRAGMA quick_check").fetchone() != ("ok",):
            raise ValueError("Library database contains errors")
        if connection.execute("PRAGMA user_version").fetchone() not in {(1,), (2,), (3,), (4,), (5,)}:
            raise ValueError("Unsupported library schema")
        ids = [row[0] for row in connection.execute("SELECT id FROM papers")]
        if any(not isinstance(paper, str) or not ID_PATTERN.fullmatch(paper) for paper in ids):
            raise ValueError("Invalid paper identifier")
        return ids


def backup(source, archive):
    archive = archive.resolve()
    if archive.exists():
        raise FileExistsError(archive)
    with TemporaryDirectory(dir=archive.parent) as work:
        snapshot = Path(work) / ARCHIVE_DB
        with closing(sqlite3.connect((source / ARCHIVE_DB).resolve().as_uri() + "?mode=ro", uri=True)) as original:
            with closing(sqlite3.connect(snapshot)) as copy:
                original.backup(copy)
                copy.execute("PRAGMA journal_mode = DELETE")
                copy.execute("DELETE FROM cache")
                copy.commit()
                copy.execute("VACUUM")
                if copy.execute("PRAGMA user_version").fetchone()[0] >= 5:
                    copy.execute("INSERT INTO studio_source_fts(studio_source_fts) VALUES ('rebuild')")
                    copy.commit()
        stored = Path(work) / "archive.zip"
        with ZipFile(stored, "w", ZIP_DEFLATED) as target:
            target.write(snapshot, ARCHIVE_DB)
            for paper in library_ids(snapshot):
                target.write(source / "pdf" / f"{paper}.pdf", f"pdf/{paper}.pdf")
        archive.touch(mode=0o600, exist_ok=False)
        try:
            stored.replace(archive)
            archive.chmod(0o600)
        except OSError:
            archive.unlink(missing_ok=True)
            raise


def restore(archive, destination):
    if destination.exists():
        raise FileExistsError(destination)
    with TemporaryDirectory(dir=destination.parent) as work:
        stage = Path(work) / "library"
        stage.mkdir(mode=0o700)
        (stage / "pdf").mkdir(mode=0o700)
        with ZipFile(archive, "r") as source:
            entries = source.namelist()
            if ARCHIVE_DB not in entries or len(entries) != len(set(entries)):
                raise ValueError("Invalid backup archive")
            for entry in entries:
                if entry != ARCHIVE_DB and not ARCHIVE_PDF.fullmatch(entry):
                    raise ValueError("Unexpected backup member")
                if source.getinfo(entry).file_size > 256 * 1024 * 1024:
                    raise ValueError("Backup member exceeds the restore size limit")
            with source.open(ARCHIVE_DB) as incoming, (stage / ARCHIVE_DB).open("xb") as database:
                shutil.copyfileobj(incoming, database)
            (stage / ARCHIVE_DB).chmod(0o600)
            ids = library_ids(stage / ARCHIVE_DB)
            if set(entries) != {ARCHIVE_DB, *(f"pdf/{paper}.pdf" for paper in ids)}:
                raise ValueError("Missing or unreferenced PDF")
            for paper in ids:
                member = f"pdf/{paper}.pdf"
                with source.open(member) as incoming, (stage / member).open("xb") as handle:
                    shutil.copyfileobj(incoming, handle)
                with (stage / member).open("rb") as handle:
                    actual = hashlib.file_digest(handle, "sha256").hexdigest()
                if actual != paper:
                    raise ValueError("PDF checksum does not match the library")
        destination.mkdir(mode=0o700, exist_ok=False)
        try:
            stage.replace(destination)
        except OSError:
            destination.rmdir()
            raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subcommands = parser.add_subparsers(dest="command", required=True)
    save = subcommands.add_parser("save")
    save.add_argument("archive", type=Path)
    save.add_argument("--data", type=Path, default=DATA)
    load = subcommands.add_parser("restore")
    load.add_argument("archive", type=Path)
    load.add_argument("destination", type=Path)
    args = parser.parse_args()
    if args.command == "save":
        backup(args.data, args.archive)
    else:
        restore(args.archive, args.destination)


if __name__ == "__main__":
    main()
