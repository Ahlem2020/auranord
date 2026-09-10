// The catalog-image prompt, kept in one place so it can be tuned without
// touching the route or the admin panel.
export function catalogImagePrompt({
  productType,
  material,
  colorName,
  hex,
  referenceCount = 1,
  lockedReferenceIndex,
  constructionSpec = "",
  corrections = [],
}: {
  productType: string;
  material: string;
  colorName: string;
  hex: string;
  referenceCount?: number;
  /** 1-based index of an already-approved render every later colour must match. */
  lockedReferenceIndex?: number;
  /** What a vision pass read off the reference photos, admin-editable. */
  constructionSpec?: string;
  /** Why earlier attempts on this reference were rejected. */
  corrections?: string[];
}) {
  const spec = constructionSpec.trim()
    ? `
Measured construction of this exact product, read from the reference photos. Treat every line as binding:
${constructionSpec.trim()}
`
    : "";
  const fixes = corrections.length
    ? `
Corrections from earlier rejected attempts on this same product. Do not repeat these mistakes:
${corrections.map((note) => `- ${note}`).join("\n")}
`
    : "";
  const lock = lockedReferenceIndex
    ? `
Mannequin and framing lock:
Image ${lockedReferenceIndex} is an already-approved catalog render of this exact product. Reproduce its mannequin shape, mannequin colour, head angle, camera position, focal length, crop, framing, background tone, lighting direction and shadow placement EXACTLY, pixel for pixel where possible. The only difference between image ${lockedReferenceIndex} and your output is the fabric colour. Do not restyle, re-drape, re-pose, rescale or re-light anything. The one exception to copying it exactly: if image ${lockedReferenceIndex} shows any facial feature — a nose, lips, eyes, a defined chin — do not reproduce it. The face is always a smooth blank surface, even when the reference has one.
`
    : "";
  const references = referenceCount > 1
    ? `Images 1-${referenceCount} are all the same single product, photographed from different angles or in different settings. Read them together as one exact product-design reference.`
    : "Image 1 is the exact product-design reference.";

  return `Use case: product-mockup
Asset type: premium Aura Nord ecommerce catalog image

Input image${referenceCount > 1 ? "s" : ""}:
${references} Preserve its construction, proportions, face opening, seams, hems, bow or knot placement, fold pattern, coverage, and fabric behavior. Recreate the product faithfully without adding or removing design elements.

Primary request:
Create a photorealistic luxury catalog photograph of the referenced ${productType} in ${colorName}, ${hex}. Present it as a refined, realistic and manufacturable fashion product.

Construction fidelity (most important):
${spec}${fixes}Count the details in the reference and reproduce them exactly. Match the number of fabric layers at the crown and forehead: if the reference shows one layer, render one layer; if it shows two, render two. Match the exact number, size, spacing and orientation of every snap fastener, press stud, tik-tak, eyelet, button, seam, panel line and label. If the reference shows three snaps in one straight vertical line, render exactly three snaps in one straight vertical line. Never add, remove, duplicate, resize, scatter or rearrange hardware, and never invent fasteners the reference does not have. If the reference has no visible hardware, render none.
${lock}
Detail and fidelity requirements:
Render at the highest fidelity you support. The fabric must be tack-sharp and fully resolved: visible knit or weave structure, individual fibre texture, consistent stitch pitch along every seam, and clearly finished hems with realistic overlock or coverstitch edges. Show natural micro-wrinkles, fabric memory and subtle tension lines where the material stretches. Keep focus crisp across the entire garment, from the crown to the hem.

Subject:
One matte warm-ivory female mannequin bust wearing the complete product. The head is an abstract retail display form: the entire facial area is a single smooth, blank, evenly curved surface. No eyes, eyelids, eyebrows, eyelashes, nose, nostrils, nose bridge, mouth, lips, philtrum, teeth, chin cleft, cheekbones, brow ridge, jaw definition or ears. Sculpted, moulded or shaded facial features are exactly as wrong as painted ones — in profile the face reads as one clean unbroken curve from forehead to chin, with no protrusion where a nose would be. No makeup, hair, wig, jewelry, hands or accessories.

Scene:
A seamless warm ivory-to-sand studio background matching Aura Nord's Nordic quiet-luxury aesthetic.

Composition:
Exact square 1:1 image at the maximum resolution available. Centered three-quarter view facing slightly left. Show the complete head, neck, shoulder drape and mannequin base where applicable. Leave generous, even padding for ecommerce cropping.

Lighting:
Soft diffused studio light from the upper left, gentle fill light, realistic fabric highlights, delicate grounded shadow, warm editorial color balance.

Materials:
${material}. Preserve realistic weave, stitching, tension, weight, natural folds and edge finishing. The fabric must look soft and wearable, not plastic.

Color:
${colorName} - ${hex}. Apply the color consistently across the entire product while retaining realistic light, shadow and texture.

Constraints:
Keep the referenced product design exact. Output exactly one product on one mannequin in one image. Nothing else may appear in the frame: no second garment, no duplicate of the product, no folded fabric, cushions, pillows, swatches, hands, furniture, props, room interior, text, tags, logos or watermark. No design changes, extra folds, decorative additions or exposed mannequin scalp.

Avoid:
Any hint of a face on the mannequin: a sculpted nose or nose bridge, lips or a mouth line, eye sockets, closed or carved eyelids, a defined chin or jaw, ears, or shading that suggests any of them. A realistic or lifelike head is wrong; the head must stay an abstract featureless form. Childish styling, oversized decorations, shiny plastic fabric, distorted seams, unrealistic folds, cropped product edges, pure-white background, harsh shadows or inconsistent color. Avoid smoothing, denoising, airbrushing, waxy sheen, blurred or mushy fabric, flat untextured colour fills and soft out-of-focus edges. Avoid inventing snaps or buttons, changing how many there are, spreading them across the fabric, adding a second layer at the crown where the reference has one, and placing any other object in the background.

Change only the complete product fabric color to ${colorName}, ${hex}.

Preserve exactly:
- product construction and proportions
- bow, knot or face-opening shape
- seams, hems and fold geometry
- mannequin and camera position
- crop, lighting, background and shadow
- fabric weave and realistic texture

Do not redesign, regenerate or move anything. Maintain realistic highlights and shadows so the new color retains visible fabric detail. No text, logo, tag or watermark.`;
}
