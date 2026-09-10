export type CurrencyCode="SEK"|"EUR"|"USD"|"GBP";
export type CurrencySettings={currency:CurrencyCode;rates:Record<CurrencyCode,number>};
export type ColorVariant={name:string;value?:string;image?:string};
export type Product={id:string;slug:string;name:string;collection:string;color:string;colors:string[];price:number;discountPercent:number;salePrice:number;material:string;image:string;images:string[];position:string;badge?:string;description:string;stock:number;rating:number;ratingCount?:number;dimensions:string;care:string;finish:string;opacity:string;details:string[];sizes:string[];status:"draft"|"published";publishAt:string;seoTitle:string;seoDescription:string;noindex:boolean;variants?:ColorVariant[]};

export const defaultCurrency:CurrencySettings={currency:"SEK",rates:{SEK:1,EUR:.088,USD:.096,GBP:.075}};

export const colorSwatches:Record<string,string>={sage:"#9aa67b",cocoa:"#684738",espresso:"#3e2b24",pearl:"#e4dbcb",ivory:"#eee5d6",black:"#24231f",champagne:"#cab58d",taupe:"#907d6c",burgundy:"#742a3a",wine:"#632637",plum:"#593348",rose:"#b77f89",blush:"#d7a7a5",mauve:"#95717d",navy:"#303b56"};
// Brand name first, then a literal #hex, else neutral grey. No `document`:
// this runs during SSR too, and a client-only branch renders every colour grey.
export function swatch(color:string):string{
  const key=String(color||"").trim().toLowerCase();
  return colorSwatches[key]||(/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(key)?key:"#9a9388");
}
// The 13 catalog colours the image studio offers, in brand order.
export const brandPalette=["Champagne","Ivory","Sage","Rose","Mauve","Taupe","Cocoa","Espresso","Burgundy","Wine","Plum","Navy","Black"] as const;
export const paletteHex=(name:string)=>swatch(name).toUpperCase();
// shared recolor base for all turban previews; band [hueRampStart,hueRampEnd,hueFadeStart,hueFadeEnd] isolates the sage fabric hue
export const turbanPreview={image:"/product-sage-turban.png",color:"sage",band:[42,50,130,150] as [number,number,number,number]};
// A product is on the storefront only when published and past its go-live time.
export const isLive=(product:{status:string;publishAt:string},now=new Date().toISOString())=>product.status==="published"&&(!product.publishAt||product.publishAt<=now);
// What a discounted product actually costs. Kept pure and rounded to the öre so
// the cart, the checkout and the admin all arrive at the same number.
export const MAX_DISCOUNT_PERCENT=90;
export function salePriceOf(price:number,discountPercent:number):number{
  if(!Number.isFinite(price)||price<=0)return 0;
  const percent=Number.isFinite(discountPercent)?Math.min(Math.max(discountPercent,0),MAX_DISCOUNT_PERCENT):0;
  return percent?Math.round(price*(1-percent/100)*100)/100:price;
}
export const isTurban=(product:{collection:string})=>product.collection.toLowerCase().includes("turban");

// The catalog lives in the product_overrides table (seeded by drizzle/0008_seed_catalog.sql).

// SEK is shown as whole kronor, but never rounds öre away: a cart that says
// 282 kr when Swish will ask for 281,50 reads as a different price.
export function formatMoney(valueSek:number,settings:CurrencySettings=defaultCurrency){const value=valueSek*(settings.rates[settings.currency]||1);const digits=settings.currency==="SEK"&&Number.isInteger(value)?0:2;return new Intl.NumberFormat(settings.currency==="SEK"?"sv-SE":"en",{style:"currency",currency:settings.currency,minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value)}
export const money=(value:number)=>formatMoney(value,defaultCurrency);
