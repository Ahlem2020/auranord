"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { salePriceOf, swatch, type ColorVariant, type Product } from "../../lib/catalog";
import { ProductPersonalizer } from "./product-personalizer";
import { uploadImage } from "../../lib/compress-image";
import { formatWallTime, fromStoreInput, toStoreInput } from "../../lib/dates";

// <input type="datetime-local"> speaks local wall-clock; storage speaks UTC

export function AdminProductForm({ product, categories }: { product?: Product; categories: string[] }) {
  const [message,setMessage]=useState("");
  const [saving,setSaving]=useState(false);
  const [uploadingRow,setUploadingRow]=useState<number|null>(null);
  const [name,setName]=useState(product?.name||"");
  const [collection,setCollection]=useState(product?.collection||categories[0]||"Modern Turbans");
  const [status,setStatus]=useState<"draft"|"published">(product?.status||"published");
  const [publishAt,setPublishAt]=useState(toStoreInput(product?.publishAt));
  const [variants,setVariants]=useState<ColorVariant[]>(
    product?.variants?.length?product.variants:(product?.colors||["Sage","Cocoa","Pearl"]).map(colorName=>({name:colorName}))
  );
  const fileInput=useRef<HTMLInputElement>(null);
  const pendingRow=useRef(0);
  const router=useRouter();

  const cleanVariants=variants.filter(v=>v.name.trim());
  const variantImages=[...new Set(cleanVariants.map(v=>v.image).filter(Boolean))] as string[];
  const legacyImages=product?.images||[];
  const preview:Product={id:product?.id||"preview",slug:product?.slug||"preview",name:name||"New product",collection,color:cleanVariants[0]?.name||"Sage",colors:cleanVariants.map(v=>v.name),price:product?.price||0,discountPercent:product?.discountPercent||0,salePrice:salePriceOf(product?.price||0,product?.discountPercent||0),material:"",image:variantImages[0]||legacyImages[0]||"/products-neutrals.png",images:variantImages.length?variantImages:legacyImages,position:"center",description:"",stock:0,rating:0,dimensions:"",care:"",finish:"",opacity:"",details:[],sizes:[],status:"published",publishAt:"",seoTitle:"",seoDescription:"",noindex:false,variants:cleanVariants};

  function patchVariant(index:number,patch:Partial<ColorVariant>){setVariants(current=>current.map((v,i)=>i===index?{...v,...patch}:v))}

  async function uploadFor(index:number,files:FileList|File[]){
    const file=Array.from(files).find(f=>f.type.startsWith("image/"));
    if(!file)return;
    setUploadingRow(index);setMessage("");
    try{
      patchVariant(index,{image:await uploadImage(file)});
    }catch(error){
      setMessage(error instanceof Error?error.message:"Could not upload image");
    }finally{setUploadingRow(null)}
  }

  async function submit(form:FormData){
    if(!cleanVariants.length){setMessage("Add at least one color");return}
    setSaving(true);setMessage("");
    const body={...Object.fromEntries(form.entries()),status,publishAt:fromStoreInput(publishAt),variants:cleanVariants,colors:cleanVariants.map(v=>v.name).join(", "),images:(variantImages.length?variantImages:legacyImages).join("\n")||"/products-neutrals.png"};
    const response=await fetch("/api/admin/products",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
    const data=await response.json().catch(()=>({})) as {error?:string};
    setSaving(false);
    if(!response.ok){setMessage(data.error||"Could not save product");return}
    setMessage("Product saved successfully.");router.push("/admin/products");router.refresh();
  }

  return (
    <>
    <section className="admin-panel admin-editor-panel">
    <div className="admin-editor-layout">
    <form action={submit} className="admin-form product-form admin-product-form">
    <div className="admin-form-section admin-full"><p className="overline">Identity</p><h2>Product basics</h2></div>
    <label>Product name<input name="name" value={name} onChange={e=>setName(e.target.value)} required maxLength={120}/></label>
    <label>URL slug<input name="slug" defaultValue={product?.slug||""} placeholder="sage-twist-turban" required maxLength={120}/></label>
    <label>Product ID<input name="id" defaultValue={product?.id||""} placeholder="AN-110" maxLength={64}/></label>
    <label>Category<input name="collection" list="product-categories" value={collection} onChange={e=>setCollection(e.target.value)} required/><datalist id="product-categories">{categories.map(category=><option key={category} value={category}/>)}</datalist></label>
    <label>Base price · SEK<input name="price" type="number" min="1" step=".01" defaultValue={product?.price||208} required/></label>
    <label>Discount · %<input name="discountPercent" type="number" min="0" max="90" step="1" defaultValue={product?.discountPercent||0}/><small>0 for full price. The storefront strikes the base price through and charges the rest.</small></label>
    <label>Inventory<input name="stock" type="number" min="0" step="1" defaultValue={product?.stock||10} required/></label>
    <label>Material<input name="material" defaultValue={product?.material||"Silk-touch stretch satin"} maxLength={160}/></label>
    <label>Badge<input name="badge" defaultValue={product?.badge||""} placeholder="New, Limited, Atelier" maxLength={40}/></label>
    <label className="admin-full">Description<textarea name="description" defaultValue={product?.description||""} rows={4} maxLength={1200}/></label>
    <div className="admin-form-section admin-full"><p className="overline">Availability</p><h2>Visibility</h2></div>
    <label>Status<select value={status} onChange={e=>setStatus(e.target.value==="draft"?"draft":"published")}><option value="published">Published</option><option value="draft">Draft</option></select></label>
    <label>Publish at<input type="datetime-local" value={publishAt} onChange={e=>setPublishAt(e.target.value)} disabled={status==="draft"}/></label>
    <p className="admin-form-note admin-full">{status==="draft"?"Drafts never reach the storefront and cannot be ordered.":publishAt?`Goes live ${formatWallTime(publishAt)} — hidden until then.`:"Live on the storefront as soon as you save. Set a date and time to schedule it instead."}</p>
    <div className="admin-form-section admin-full"><p className="overline">Merchandising</p><h2>Color variants</h2></div>
    <div className="admin-full variant-editor">
      <div className="variant-row variant-head"><span>Color name</span><span>Value</span><span>Photo</span><span/></div>
      {variants.map((variant,index)=><div className="variant-row" key={index} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();uploadFor(index,e.dataTransfer.files)}}>
        <input value={variant.name} placeholder="Sage, Teal, #7a8c69…" maxLength={60} onChange={e=>patchVariant(index,{name:e.target.value})}/>
        <input type="color" aria-label={`Color value for ${variant.name||"new color"}`} value={swatch(variant.value||variant.name||"gray")} onChange={e=>patchVariant(index,{value:e.target.value})}/>
        <button type="button" className="variant-thumb" style={variant.image?{backgroundImage:`url(${variant.image})`}:undefined} onClick={()=>{pendingRow.current=index;fileInput.current?.click()}} title={variant.image?"Replace photo":"Add photo"}>{uploadingRow===index?"…":variant.image?"":"+"}</button>
        <button type="button" className="variant-remove" aria-label={`Remove ${variant.name||"color"}`} onClick={()=>setVariants(current=>current.filter((_,i)=>i!==index))}>×</button>
      </div>)}
      <button type="button" className="admin-secondary variant-add" onClick={()=>setVariants(current=>[...current,{name:""}])}>+ Add color</button>
      <small>Each color can carry its own photo — drag one onto the row or click the photo box. Colors without a photo are recolored live from the first photo. The value defaults from the name (brand names, CSS colors and #hex all work).</small>
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={e=>{if(e.target.files)void uploadFor(pendingRow.current,e.target.files);e.target.value=""}}/>
    </div>
    <p className="admin-full" role="status">{message}</p>
    <div className="admin-form-actions admin-full"><button className="admin-primary" disabled={saving||uploadingRow!==null}>{saving?"Saving…":"Save product"}</button><button type="button" className="admin-secondary" onClick={()=>router.push("/admin/products")}>Cancel</button></div>
  </form>
    <aside className="admin-preview-pane"><p className="overline">Client preview</p><ProductPersonalizer key={preview.image+collection+cleanVariants.map(v=>v.name+(v.image||"")+(v.value||"")).join("|")} product={preview}/><small>Exactly what shoppers see on the product page — colors with a photo switch to it, the rest recolor the first photo live.</small></aside>
    </div>
    </section>
    </>
  );
}
