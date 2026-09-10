// JSON-LD goes into the page inside a <script>, so the serialised value has to
// be safe to sit in an element that ends at the first "</script>". A product
// named `Scarf </script><script>...` would otherwise close the block and run
// whatever followed it. Escaping the three characters that can begin markup --
// plus the two line separators that are legal in JSON but not inside a
// JavaScript string -- makes that impossible while keeping the JSON valid.
export function jsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
