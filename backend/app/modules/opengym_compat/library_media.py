"""Before a file is shared: does its container still say who, where or when?

Ported from openGym's ``api/library/metadata.js`` (AGPL-3.0, reused with its author's written
permission). Only headers are read, nothing is decoded. The app strips all of it on the device
(canvas re-encode, cleanGif, scrubMp4, sound-ingest); this is the second look, because a shared
file is seen by everybody on the server. A refusal is 422 ``media-metadata`` and the app encodes
the file again.

    JPEG  no APP1 (Exif, XMP), APP13 (IPTC) or COM segment; APP2 only as an ICC profile
    PNG   no eXIf, tEXt, iTXt or zTXt chunk
    WebP  no EXIF or "XMP " chunk
    GIF   no comment extension, no application extension but the looping one
    MP4   no udta, meta or uuid box
    WAV   RIFF/WAVE with fmt and data only, plain PCM, within the sound length the server allows
    WebM  refused outright: the device does not scrub it yet
"""

from __future__ import annotations

import os
import struct
from pathlib import Path

from app.modules.opengym_compat.library import LibraryError


def _meta(what: str) -> LibraryError:
    return LibraryError(422, "media-metadata",
                        f"that file still carries {what}; the app cleans it before sharing")


def _ascii(data: bytes, offset: int, length: int) -> str:
    if len(data) < offset + length:
        return ""
    return data[offset:offset + length].decode("latin-1")


def jpeg_clean(data: bytes) -> bool:
    i = 2
    while i + 4 <= len(data):
        if data[i] != 0xFF:
            return True
        marker = data[i + 1]
        if marker == 0xD8 or 0xD0 <= marker <= 0xD7 or marker == 0x01:
            i += 2
            continue
        if marker in (0xDA, 0xD9):
            return True
        if marker in (0xE1, 0xED, 0xFE):
            return False
        if marker == 0xE2 and _ascii(data, i + 4, 11) != "ICC_PROFILE":
            return False
        i += 2 + struct.unpack(">H", data[i + 2:i + 4])[0]
    return True


def png_clean(data: bytes) -> bool:
    i = 8
    while i + 8 <= len(data):
        length = struct.unpack(">I", data[i:i + 4])[0]
        kind = _ascii(data, i + 4, 4)
        if kind in ("eXIf", "tEXt", "iTXt", "zTXt"):
            return False
        if kind == "IEND":
            return True
        i += 12 + length
    return True


def webp_clean(data: bytes) -> bool:
    i = 12
    while i + 8 <= len(data):
        kind = _ascii(data, i, 4)
        if kind in ("EXIF", "XMP "):
            return False
        length = struct.unpack("<I", data[i + 4:i + 8])[0]
        i += 8 + length + (length & 1)
    return True


def gif_clean(data: bytes) -> bool:
    if len(data) < 13:
        return False
    i = 13
    flags = data[10]
    if flags & 0x80:
        i += 3 * (2 << (flags & 7))

    def sub_blocks() -> None:
        nonlocal i
        while i < len(data):
            size = data[i]
            i += 1
            if not size:
                return
            i += size

    while i < len(data):
        tag = data[i]
        i += 1
        if tag == 0x3B:
            return True
        if tag == 0x21:
            label = data[i]
            i += 1
            if label == 0xFE:
                return False
            if label == 0xFF:
                ident = _ascii(data, i + 1, 11)
                if ident not in ("NETSCAPE2.0", "ANIMEXTS1.0"):
                    return False
            sub_blocks()
        elif tag == 0x2C:
            if i + 9 > len(data):
                return False
            local = data[i + 8]
            i += 9
            if local & 0x80:
                i += 3 * (2 << (local & 7))
            i += 1
            sub_blocks()
        else:
            return False
    return True


def wav_info(data: bytes) -> tuple[bool, float]:
    """``(ok, seconds)`` for a WAV: only fmt and data chunks, plain PCM."""

    if _ascii(data, 0, 4) != "RIFF" or _ascii(data, 8, 4) != "WAVE":
        return False, 0.0
    i, byte_rate, data_len = 12, 0, -1
    while i + 8 <= len(data):
        kind = _ascii(data, i, 4)
        length = struct.unpack("<I", data[i + 4:i + 8])[0]
        if kind == "fmt ":
            if length < 16 or i + 24 > len(data) or i + 8 + length > len(data):
                return False, 0.0
            if struct.unpack("<H", data[i + 8:i + 10])[0] != 1:
                return False, 0.0
            byte_rate = struct.unpack("<I", data[i + 16:i + 20])[0]
        elif kind == "data":
            data_len = min(length, len(data) - i - 8)
        else:
            return False, 0.0
        i += 8 + length + (length & 1)
    if not byte_rate or data_len < 0:
        return False, 0.0
    return True, data_len / byte_rate


CONTAINERS = {"moov", "trak", "mdia", "minf", "stbl", "edts", "dinf", "mvex", "moof", "traf"}
METADATA_BOXES = {"udta", "meta", "uuid"}


def mp4_clean(path: Path, size: int) -> bool:
    """Positioned reads over the box headers, so a 25 MB video is never loaded whole."""

    boxes = 0
    with open(path, "rb") as handle:
        def walk(position: int, end: int, depth: int) -> bool:
            nonlocal boxes
            while position + 8 <= end:
                boxes += 1
                if boxes > 20000 or depth > 12:
                    return False
                handle.seek(position)
                head = handle.read(16)
                if len(head) < 8:
                    return False
                length, header = struct.unpack(">I", head[0:4])[0], 8
                if length == 1:
                    length, header = struct.unpack(">Q", head[8:16])[0], 16
                elif length == 0:
                    length = end - position
                if length < header or position + length > end:
                    return False
                kind = head[4:8].decode("latin-1")
                if kind in METADATA_BOXES:
                    return False
                if kind in CONTAINERS and not walk(position + header, position + length, depth + 1):
                    return False
                position += length
            return True

        return walk(0, size, 0)


def check_shareable(path: Path, mime: str, size: int, limits: dict) -> None:
    """Raise a LibraryError when the stored file may not be shared as it is."""

    if mime == "video/webm":
        raise LibraryError(422, "media-webm", "please share this video as an MP4")
    if mime in ("video/mp4", "video/quicktime"):
        if not mp4_clean(path, size):
            raise _meta("a metadata box")
        return
    data = path.read_bytes()
    if mime == "image/jpeg" and not jpeg_clean(data):
        raise _meta("Exif or XMP")
    if mime == "image/png" and not png_clean(data):
        raise _meta("a text chunk")
    if mime == "image/webp" and not webp_clean(data):
        raise _meta("Exif or XMP")
    if mime == "image/gif" and not gif_clean(data):
        raise _meta("a comment")
    if mime == "audio/wav":
        ok, seconds = wav_info(data)
        if not ok:
            raise _meta("a chunk that is not the sound")
        if seconds > limits.get("soundSec", 30):
            raise LibraryError(422, "media-too-long",
                               f"that sound is longer than {limits.get('soundSec', 30)} seconds")
