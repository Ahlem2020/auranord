"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProductCategory } from "../../lib/store-db";

export function AdminCategoryForm({ category }: { category?: ProductCategory }) {
  const [message, setMessage] = useState("");
  const router = useRouter();

  async function submit(form: FormData) {
    setMessage("Saving…");
    const response = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        slug: category?.slug ?? "",
        name: form.get("name"),
        description: form.get("description"),
        displayOrder: Number(form.get("displayOrder")),
        active: form.get("status") === "published",
      }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    setMessage(response.ok ? "Category saved." : data.error || "Could not save category");
    if (response.ok) router.refresh();
  }

  return <form action={submit} className="admin-form category-form">
    <label>Category name<input name="name" required maxLength={80} placeholder="Modern Turbans" defaultValue={category?.name || ""}/></label>
    <label>Display order<input name="displayOrder" type="number" min="0" max="999" defaultValue={category?.displayOrder ?? 50} required/></label>
    <label>Status<select name="status" defaultValue={category && !category.active ? "draft" : "published"}><option value="published">Published</option><option value="draft">Draft</option></select></label>
    <label className="admin-full">Description<input name="description" maxLength={240} placeholder="Short storefront and merchandising description" defaultValue={category?.description || ""}/></label>
    <button className="admin-primary admin-full">{category ? "Save changes" : "Create category"}</button>
    {message && <p className="admin-form-message admin-full">{message}</p>}
  </form>;
}
