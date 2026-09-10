import { getProductCategories, getPublishedProducts, listBlogPosts } from "../../../lib/store-db";

// Both editor routes need the same three lists; fetched once, in parallel.
export async function editorData() {
  const [posts, catalog, allCategories] = await Promise.all([
    listBlogPosts(),
    getPublishedProducts(),
    getProductCategories(),
  ]);
  return {
    posts,
    products: catalog.map((product) => ({ slug: product.slug, name: product.name, collection: product.collection })),
    categories: allCategories.filter((category) => category.active).map((category) => ({ slug: category.slug, name: category.name })),
  };
}
