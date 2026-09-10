import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminProductForm } from "../../../components/admin-product-form";
import { getAdminProductBySlug, getProductCategories } from "../../../../lib/store-db";
export const dynamic="force-dynamic";
export default async function ProductEditorPage({searchParams}:{searchParams:Promise<{slug?:string}>}){const{slug}=await searchParams;const[categories,product]=await Promise.all([getProductCategories(),slug?getAdminProductBySlug(slug):Promise.resolve(undefined)]);if(slug&&!product)notFound();return <><header className="admin-page-head compact"><div><p className="overline">Catalog studio</p><h1>{product?"Edit product":"Add product"}</h1><p>Structure product data once and reuse it across shop, checkout and recommendations.</p></div><Link className="admin-secondary" href="/admin/products">Back to products</Link></header><AdminProductForm product={product} categories={categories.filter(c=>c.active).map(c=>c.name)}/></>}
