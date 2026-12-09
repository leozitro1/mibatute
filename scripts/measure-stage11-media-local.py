"""Compare JPEG/WebP delivery estimates against the exact local catalog photographs."""
import io
import json
import sys
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, build_opener

from PIL import Image


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


origin = "http://127.0.0.1:54321"
opener = build_opener(ProxyHandler({}), NoRedirect())
cache = {}
with open(sys.argv[1], encoding="utf-8") as source:
    for line in source:
        row = json.loads(line)
        if row.get("step") != "Portada fría" or "catalogImages" not in row.get("details", {}):
            continue
        original = estimated = unavailable = 0
        sizes = {}
        for item in row["details"]["catalogImages"]:
            path = item["path"]
            url = urlsplit(path)
            if url.netloc or not path.startswith("/storage/v1/object/public/local-images/"):
                raise ValueError("Solo se permiten fotografías públicas de Supabase local")
            widths = [240, 360, 480, 720] if item["role"] == "featured" else [224, 320, 480, 640, 800]
            target = item["cssWidth"] * row["details"]["dpr"]
            width = next((option for option in widths if option >= target), widths[-1])
            sizes[path] = max(sizes.get(path, 0), width)
        for path, width in sizes.items():
            if path not in cache:
                try:
                    with opener.open(origin + path, timeout=10) as response:
                        cache[path] = response.read(10_000_001)
                except HTTPError as error:
                    if error.code not in (400, 404):
                        raise
                    unavailable += 1
                    continue
                if len(cache[path]) > 10_000_000:
                    raise ValueError("Fotografía de prueba demasiado grande")
            data = cache[path]
            original += len(data)
            with Image.open(io.BytesIO(data)) as image:
                if getattr(image, "is_animated", False):
                    estimated += len(data)
                    continue
                image.thumbnail((width, max(1, round(width * image.height / image.width))), Image.Resampling.LANCZOS)
                encoded = io.BytesIO()
                image.save(encoded, format="WEBP", quality=80, method=4)
                estimated += min(len(data), encoded.tell())
        print(json.dumps({"profile": row["profile"], "photos": len(sizes)-unavailable, "unavailable": unavailable, "originalBytes": original,
                          "variantBytes": estimated}, ensure_ascii=False))
