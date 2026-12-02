export const FALLBACK_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" width="600" height="400">
    <rect width="100%" height="100%" fill="#f3f4f6"/>
    <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
      fill="#6b7280" font-family="Arial" font-size="24">
      Imagen no disponible
    </text>
  </svg>
`);

export function pickImageSrc(image) {
  if (typeof image === "string" && image.trim() !== "") return image.trim();

  if (Array.isArray(image) && image.length) {
    const first = image[0];

    if (typeof first === "string" && first.trim() !== "") return first.trim();

    if (first && typeof first === "object" && typeof first.url === "string" && first.url.trim() !== "")
      return first.url.trim();
  }

  return FALLBACK_SVG;
}
