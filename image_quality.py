"""Measure image quality from decoded pixels for civic evidence review."""
import io
import json
import sys
from PIL import Image, ImageFilter, ImageOps, ImageStat

Image.MAX_IMAGE_PIXELS = 32_000_000
with Image.open(io.BytesIO(sys.stdin.buffer.read())) as source:
    if source.width * source.height > Image.MAX_IMAGE_PIXELS:
        raise ValueError("Photo resolution exceeds 32 megapixels.")
    width, height = source.size
    gray = ImageOps.exif_transpose(source).convert("L")
    gray.thumbnail((512, 512))
    brightness = round(ImageStat.Stat(gray).mean[0])
    edges = gray.filter(ImageFilter.FIND_EDGES)
    interior = edges.crop((1, 1, max(2, edges.width - 1), max(2, edges.height - 1)))
    detail = round(ImageStat.Stat(interior).mean[0], 1)
    flags = []
    if min(width, height) < 300:
        flags.append("small image")
    if brightness < 45:
        flags.append("very dark")
    if brightness > 220:
        flags.append("very bright")
    if detail < 3:
        flags.append("low visible detail")
    print(json.dumps({"width": width, "height": height, "brightness": brightness,
                      "edgeDetail": detail, "flags": flags}))
