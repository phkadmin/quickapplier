import re
import sys
import zlib
from typing import Dict, Tuple, List, Optional

OBJ_RE = re.compile(rb"(\d+)\s+(\d+)\s+obj\b(.*?)endobj", re.S)
STREAM_RE = re.compile(rb"(.*?)\bstream\r?\n(.*?)\r?\nendstream\s*\Z", re.S)
NUM_REF_RE = re.compile(rb"(\d+)\s+(\d+)\s+R")


def parse_objects(data: bytes):
    objs = {}
    for m in OBJ_RE.finditer(data):
        obj_num = int(m.group(1))
        gen = int(m.group(2))
        body = m.group(3).strip()
        dct = body
        stream = None
        sm = STREAM_RE.match(body)
        if sm:
            dct = sm.group(1).strip()
            raw = sm.group(2)
            if b"/FlateDecode" in dct:
                try:
                    stream = zlib.decompress(raw)
                except Exception:
                    stream = None
            else:
                stream = raw
        objs[(obj_num, gen)] = {"dict": dct, "stream": stream, "body": body}
    return objs


def parse_hex_to_unicode(hex_bytes: bytes) -> str:
    if len(hex_bytes) == 0:
        return ""
    # Most ToUnicode targets are UTF-16BE code units
    if len(hex_bytes) % 2 == 0:
        try:
            return hex_bytes.decode("utf-16-be")
        except Exception:
            pass
    try:
        return hex_bytes.decode("latin1")
    except Exception:
        return ""


def parse_cmap(stream: bytes) -> Dict[bytes, str]:
    mapping: Dict[bytes, str] = {}
    if not stream:
        return mapping
    text = stream.decode("latin1", errors="ignore")

    # bfchar entries
    for block in re.finditer(r"beginbfchar(.*?)endbfchar", text, re.S):
        lines = block.group(1).strip().splitlines()
        for ln in lines:
            pairs = re.findall(r"<([0-9A-Fa-f]+)>", ln)
            if len(pairs) >= 2:
                src = bytes.fromhex(pairs[0])
                dst = bytes.fromhex(pairs[1])
                mapping[src] = parse_hex_to_unicode(dst)

    # bfrange entries
    for block in re.finditer(r"beginbfrange(.*?)endbfrange", text, re.S):
        lines = block.group(1).strip().splitlines()
        for ln in lines:
            parts = re.findall(r"<([0-9A-Fa-f]+)>", ln)
            if len(parts) >= 3 and "[" not in ln:
                start = int(parts[0], 16)
                end = int(parts[1], 16)
                dst_start = int(parts[2], 16)
                src_len = len(parts[0]) // 2
                dst_len = len(parts[2]) // 2
                for i, code in enumerate(range(start, end + 1)):
                    src = code.to_bytes(src_len, "big")
                    dst = (dst_start + i).to_bytes(dst_len, "big")
                    mapping[src] = parse_hex_to_unicode(dst)
            elif len(parts) >= 2 and "[" in ln:
                start = int(parts[0], 16)
                src_len = len(parts[0]) // 2
                dsts = re.findall(r"<([0-9A-Fa-f]+)>", ln.split("[", 1)[1])
                for i, dst_hex in enumerate(dsts):
                    src = (start + i).to_bytes(src_len, "big")
                    mapping[src] = parse_hex_to_unicode(bytes.fromhex(dst_hex))

    return mapping


def parse_font_cmaps(objs):
    font_to_cmap_obj = {}
    for (obj_num, gen), obj in objs.items():
        dct = obj["dict"]
        if b"/Type /Font" in dct and b"/ToUnicode" in dct:
            m = re.search(rb"/ToUnicode\s+(\d+)\s+(\d+)\s+R", dct)
            if m:
                to_uni_obj = (int(m.group(1)), int(m.group(2)))
                # determine font resource name if encoded in page resources; fallback by obj
                font_to_cmap_obj[(obj_num, gen)] = to_uni_obj

    # Build reverse mapping from resource names (/F4) to cmap by scanning page resources
    resource_font_to_cmap = {}
    for (obj_num, gen), obj in objs.items():
        dct = obj["dict"]
        if b"/Type /Page" in dct and b"/Font" in dct:
            # parse /Font << /F4 4 0 R /F5 5 0 R >>
            fm = re.search(rb"/Font\s*<<(.+?)>>", dct, re.S)
            if not fm:
                continue
            font_block = fm.group(1)
            for name, fn, fg in re.findall(rb"/(F\d+)\s+(\d+)\s+(\d+)\s+R", font_block):
                font_obj = (int(fn), int(fg))
                cmap_obj = font_to_cmap_obj.get(font_obj)
                if cmap_obj:
                    cmap_stream = objs.get(cmap_obj, {}).get("stream")
                    resource_font_to_cmap[name.decode("latin1")] = parse_cmap(cmap_stream or b"")

    return resource_font_to_cmap


def decode_pdf_string_literal(s: str) -> bytes:
    out = bytearray()
    i = 0
    while i < len(s):
        ch = s[i]
        if ch != "\\":
            out.extend(ch.encode("latin1", errors="ignore"))
            i += 1
            continue
        i += 1
        if i >= len(s):
            break
        esc = s[i]
        mapping = {
            "n": b"\n",
            "r": b"\r",
            "t": b"\t",
            "b": b"\b",
            "f": b"\f",
            "(": b"(",
            ")": b")",
            "\\": b"\\",
        }
        if esc in mapping:
            out.extend(mapping[esc])
            i += 1
        elif esc.isdigit():
            octal = esc
            i += 1
            for _ in range(2):
                if i < len(s) and s[i].isdigit():
                    octal += s[i]
                    i += 1
                else:
                    break
            out.append(int(octal, 8) & 0xFF)
        else:
            out.extend(esc.encode("latin1", errors="ignore"))
            i += 1
    return bytes(out)


def decode_with_cmap(data: bytes, cmap: Dict[bytes, str]) -> str:
    if not data:
        return ""
    if not cmap:
        try:
            return data.decode("utf-8")
        except Exception:
            return data.decode("latin1", errors="ignore")
    lens = sorted({len(k) for k in cmap.keys()}, reverse=True)
    out = []
    i = 0
    while i < len(data):
        matched = False
        for ln in lens:
            chunk = data[i:i+ln]
            if chunk in cmap:
                out.append(cmap[chunk])
                i += ln
                matched = True
                break
        if matched:
            continue
        # fallback one byte
        out.append(chr(data[i]))
        i += 1
    return "".join(out)


def extract_text_from_content_stream(stream: bytes, font_cmaps: Dict[str, Dict[bytes, str]]) -> str:
    if not stream:
        return ""
    s = stream.decode("latin1", errors="ignore")
    current_font = None
    out: List[str] = []

    # very loose token scanning
    i = 0
    n = len(s)
    while i < n:
        # set font: /F4 12 Tf
        fm = re.match(r"\s*/(F\d+)\s+[\d\.\-]+\s+Tf", s[i:])
        if fm:
            current_font = fm.group(1)
            i += fm.end()
            continue

        # literal string (...) Tj
        if s[i] == "(":
            depth = 1
            j = i + 1
            buf = []
            while j < n and depth > 0:
                ch = s[j]
                if ch == "\\":
                    if j + 1 < n:
                        buf.append(s[j])
                        j += 1
                        buf.append(s[j])
                    j += 1
                    continue
                if ch == "(":
                    depth += 1
                elif ch == ")":
                    depth -= 1
                    if depth == 0:
                        j += 1
                        break
                if depth > 0:
                    buf.append(ch)
                j += 1
            # operator after string
            k = j
            while k < n and s[k].isspace():
                k += 1
            if s[k:k+2] in ("Tj", "' ", '" '):
                raw = decode_pdf_string_literal("".join(buf))
                cmap = font_cmaps.get(current_font or "", {})
                out.append(decode_with_cmap(raw, cmap))
            i = j
            continue

        # hex string <...> Tj
        hm = re.match(r"<([0-9A-Fa-f\s]+)>\s*Tj", s[i:])
        if hm:
            hexs = re.sub(r"\s+", "", hm.group(1))
            raw = bytes.fromhex(hexs) if hexs else b""
            cmap = font_cmaps.get(current_font or "", {})
            out.append(decode_with_cmap(raw, cmap))
            i += hm.end()
            continue

        # array TJ: [<..> 10 <..> ...] TJ
        aj = re.match(r"\[(.*?)\]\s*TJ", s[i:], re.S)
        if aj:
            arr = aj.group(1)
            # parse hex and literal strings only
            parts = re.findall(r"<([0-9A-Fa-f\s]+)>|\(([^)]*)\)", arr)
            cmap = font_cmaps.get(current_font or "", {})
            segs = []
            for hx, lit in parts:
                if hx:
                    raw = bytes.fromhex(re.sub(r"\s+", "", hx))
                    segs.append(decode_with_cmap(raw, cmap))
                elif lit is not None:
                    raw = decode_pdf_string_literal(lit)
                    segs.append(decode_with_cmap(raw, cmap))
            out.append("".join(segs))
            i += aj.end()
            continue

        # End of text object; keep paragraph separation light.
        if s.startswith("ET", i):
            out.append("\n")

        i += 1

    text = "".join(out)
    # cleanup basic duplicates and control chars
    text = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F]", "", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text


def extract_pdf_text(path: str) -> str:
    with open(path, "rb") as f:
        data = f.read()
    objs = parse_objects(data)
    font_cmaps = parse_font_cmaps(objs)

    # gather page content streams in order by page object number
    page_contents = []
    for (obj_num, gen), obj in sorted(objs.items(), key=lambda x: x[0][0]):
        dct = obj["dict"]
        if b"/Type /Page" not in dct:
            continue
        cm = re.search(rb"/Contents\s+(\d+)\s+(\d+)\s+R", dct)
        if cm:
            cobj = (int(cm.group(1)), int(cm.group(2)))
            cstream = objs.get(cobj, {}).get("stream")
            if cstream:
                page_contents.append(cstream)

    out_pages = []
    for cstream in page_contents:
        out_pages.append(extract_text_from_content_stream(cstream, font_cmaps))
    text = "\n\n--- PAGE ---\n\n".join(out_pages)
    # normalize whitespace
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n\s+\n", "\n\n", text)
    return text.strip()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python extract_pdf_text.py <pdf>")
        sys.exit(1)
    for p in sys.argv[1:]:
        print(f"===== {p} =====")
        try:
            txt = extract_pdf_text(p)
            print(txt[:200000])
        except Exception as e:
            print(f"ERROR: {e}")
