"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminImageStudio } from "./admin-image-studio";
import { AdminGenerationReview } from "./admin-generation-review";
import { uploadImage } from "../../lib/compress-image";
import { paletteHex, swatch, type ColorVariant } from "../../lib/catalog";
import { generateColor } from "../../lib/generate-color";

const DEFAULT_STOCK = 30;
const MAX_REFERENCES = 6;

export function AdminStudio({ categories }: { categories: string[] }) {
  const [references, setReferences] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [productType, setProductType] = useState("Instant hijab");
  const [material, setMaterial] = useState("Premium stretch jersey modal");
  const [generated, setGenerated] = useState<ColorVariant[]>([]);
  const [spec, setSpec] = useState("");
  const [reading, setReading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();

  async function pickReferences(files: FileList | File[]) {
    const images = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!images.length) return;
    const room = MAX_REFERENCES - references.length;
    if (room <= 0) return setMessage(`Up to ${MAX_REFERENCES} reference photos.`);

    setUploading(true);
    setMessage("");
    try {
      const uploaded = await Promise.all(images.slice(0, room).map(uploadImage));
      setReferences((current) => [...current, ...uploaded]);
      if (images.length > room) setMessage(`Only the first ${room} photo${room === 1 ? "" : "s"} were added — ${MAX_REFERENCES} is the limit.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not upload the reference");
    } finally {
      setUploading(false);
    }
  }

  async function readReference() {
    setReading(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/analyze-reference", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ references }),
      });
      const data = (await response.json().catch(() => ({}))) as { spec?: string; error?: string };
      if (!response.ok || !data.spec) throw new Error(data.error || "Could not read the photos");
      setSpec(data.spec);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not read the photos");
    } finally {
      setReading(false);
    }
  }

  function addGenerated(color: string, image: string) {
    setGenerated((current) => {
      const index = current.findIndex((item) => item.name.toLowerCase() === color.toLowerCase());
      const entry = { name: color, value: swatch(color), image };
      if (index < 0) return [...current, entry];
      return current.map((item, i) => (i === index ? entry : item));
    });
  }

  // The saved note is already in the database, so the route replays it as a
  // correction on this call. Lock to another render so the set stays matched.
  async function regenerate(color: string) {
    const lock = generated.find((variant) => variant.name !== color)?.image;
    const url = await generateColor({
      references,
      lockedReference: lock,
      productType,
      material,
      spec,
      color,
      hex: paletteHex(color),
    });
    addGenerated(color, url);
  }

  async function createProduct(form: FormData) {
    if (!generated.length) return setMessage("Generate at least one colour image first.");
    setCreating(true);
    setMessage("");
    const name = String(form.get("name") ?? "").trim();
    const response = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        slug: name,
        collection: form.get("collection"),
        price: Number(form.get("price")),
        stock: Number(form.get("stock")),
        material,
        status: "draft",
        variants: generated,
        colors: generated.map((variant) => variant.name).join(", "),
        images: generated.map((variant) => variant.image).join("\n"),
      }),
    });
    const data = (await response.json().catch(() => ({}))) as { slug?: string; error?: string };
    setCreating(false);
    if (!response.ok || !data.slug) {
      setMessage(data.error || "Could not create the product");
      return;
    }
    // Back to the catalogue, where the new draft is now sitting. The studio
    // makes a set of colours in one pass, so the useful next view is the list
    // it landed in rather than the editor for one of them.
    router.push("/admin/products");
    router.refresh();
  }

  return <>
    <section className="admin-panel">
      <div className="panel-head"><div><p className="overline">Step one</p><h2>Reference photos</h2></div><span>{references.length ? `${references.length} of ${MAX_REFERENCES}` : "Required"}</span></div>
      <div className="studio-reference">
        <div
          className="studio-refs"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); pickReferences(event.dataTransfer.files); }}
        >
          {references.map((url, index) => (
            <div key={url} className="studio-ref" style={{ backgroundImage: `url(${url})` }}>
              <button type="button" aria-label={`Remove reference ${index + 1}`} onClick={() => setReferences((current) => current.filter((item) => item !== url))}>×</button>
              <span>{index + 1}</span>
            </div>
          ))}
          {references.length < MAX_REFERENCES && (
            <button type="button" className="studio-dropzone" onClick={() => fileInput.current?.click()}>
              {uploading ? "Uploading…" : references.length ? "+ Add angle" : "+ Drop photos or click to upload"}
            </button>
          )}
        </div>
        <div className="studio-reference-fields">
          <p>Add every angle you have of the <em>same</em> piece — worn, flat, on a mannequin, and close-ups of any snaps, seams or knots. The model counts hardware from these photos, so if the piece has three snaps, include a shot that shows all three. Up to {MAX_REFERENCES}.</p>
          <label>Product type<input value={productType} onChange={(event) => setProductType(event.target.value)} maxLength={120} placeholder="Instant hijab"/></label>
          <label>Material<input value={material} onChange={(event) => setMaterial(event.target.value)} maxLength={120} placeholder="Premium stretch jersey modal"/></label>
          {references.length > 0 && <button type="button" className="admin-secondary" onClick={() => { setReferences([]); setGenerated([]); setSpec(""); }}>Clear all photos</button>}
        </div>
        <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(event) => { if (event.target.files) pickReferences(event.target.files); event.target.value = ""; }}/>
      </div>
    </section>

    <section className="admin-panel admin-studio-panel">
      <div className="panel-head"><div><p className="overline">Step two</p><h2>Read the construction</h2></div><span>{spec ? "Read" : "Optional"}</span></div>
      <div className="studio-spec">
        <div className="studio-spec-actions">
          <button type="button" className="admin-secondary" disabled={reading || !references.length} onClick={readReference}>
            {reading ? "Reading photos…" : spec ? "Read photos again" : "Read the photos"}
          </button>
          <small>{references.length ? "One pass over your photos writes the spec below — layer count, snaps, seams, edge finish. Correct anything it got wrong; every colour is generated against this text." : "Upload reference photos first."}</small>
        </div>
        <textarea value={spec} onChange={(event) => setSpec(event.target.value)} rows={9} maxLength={2000} placeholder="One layer at the crown&#10;Three snaps, one vertical line on the left neck&#10;Overlocked hem…"/>
      </div>
    </section>

    <section className="admin-panel admin-studio-panel">
      <div className="panel-head"><div><p className="overline">Step three</p><h2>Generate colour images</h2></div><span>{generated.length} generated</span></div>
      <AdminImageStudio references={references} productType={productType} material={material} spec={spec} variants={generated} onGenerated={addGenerated}/>
      {generated.length > 0 && <div className="studio-gallery">
        {generated.map((variant) => (
          <figure key={variant.name}>
            {/* generated files live in the media table */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={variant.image} alt={`${productType} in ${variant.name}`}/>
            <figcaption><span className="studio-chip" style={{ background: variant.value }}/>{variant.name}</figcaption>
            <AdminGenerationReview url={variant.image!} onRegenerate={() => regenerate(variant.name)}/>
          </figure>
        ))}
      </div>}
    </section>

    <section className="admin-panel admin-studio-panel">
      <div className="panel-head"><div><p className="overline">Step four</p><h2>Create the product</h2></div><span>{generated.length} colour{generated.length === 1 ? "" : "s"}</span></div>
      <form action={createProduct} className="admin-form studio-create">
        <label>Product name<input name="name" required maxLength={120} placeholder="Nordic Drape Instant Hijab"/></label>
        <label>Category<input name="collection" list="studio-categories" required defaultValue={categories[0] || "Modern Hijabs"}/><datalist id="studio-categories">{categories.map((category) => <option key={category} value={category}/>)}</datalist></label>
        <label>Base price · SEK<input name="price" type="number" min="1" step=".01" required defaultValue={198}/></label>
        <label>Inventory<input name="stock" type="number" min="0" step="1" required defaultValue={DEFAULT_STOCK}/></label>
        <p className="admin-form-note admin-full">Saved as a <b>draft</b> with the generated colours attached. Everything else keeps studio defaults — open the product to finish it.</p>
        {message && <p className="admin-form-message admin-full" role="status">{message}</p>}
        <div className="admin-form-actions admin-full">
          <button className="admin-primary" disabled={creating || !generated.length}>{creating ? "Creating…" : "Create product from these images"}</button>
        </div>
      </form>
    </section>
  </>;
}
