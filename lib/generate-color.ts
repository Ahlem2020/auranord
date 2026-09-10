// One colour, one render. Shared by the batch run and the regenerate button so
// both send the same payload and stay locked to the same mannequin.
export async function generateColor(input: {
  references: string[];
  lockedReference?: string;
  productType: string;
  material: string;
  spec: string;
  color: string;
  hex: string;
}): Promise<string> {
  const { lockedReference, ...rest } = input;
  const response = await fetch("/api/admin/generate-image", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...rest,
      references: lockedReference ? [...input.references, lockedReference] : input.references,
      lockLastReference: Boolean(lockedReference),
    }),
  });
  const data = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!response.ok || !data.url) throw new Error(data.error || "Generation failed");
  return data.url;
}
