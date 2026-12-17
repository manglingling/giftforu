"""Restore the optional Keyboard Skies assets from the pinned upstream ZIP."""

import argparse
import hashlib
from pathlib import Path
from zipfile import BadZipFile, ZipFile

VERSION = "981a2278f44415071e70e7864f734fa4f415fbf2"
MANIFEST = Path(__file__).with_name("keyboard_assets.sha256")
DEST = MANIFEST.parent.parent / "dist" / "keyboard"


def restore(archive, dest):
    pending = {}
    with ZipFile(archive) as source:
        for line in MANIFEST.read_text(encoding="utf-8").splitlines():
            digest, name = line.split()
            entry = source.getinfo(f"keyboard-skies-{VERSION}/docs/{name}")
            if entry.file_size > 8 * 1024 * 1024:
                raise ValueError(f"Unexpected size for {name}")
            content = source.read(entry)
            if hashlib.sha256(content).hexdigest() != digest:
                raise ValueError(f"Checksum mismatch for {name}")
            target = dest / name
            if target.exists():
                if target.read_bytes() != content:
                    raise ValueError(f"Refusing to overwrite a modified file: {target}")
            else:
                pending[target] = content
    dest.mkdir(parents=True, exist_ok=True)
    for target, content in pending.items():
        with target.open("xb") as output:
            output.write(content)
    print(f"Keyboard Skies assets verified. Added {len(pending)} files.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    try:
        restore(args.archive, DEST)
    except (OSError, ValueError, KeyError, BadZipFile) as error:
        parser.error(str(error))
