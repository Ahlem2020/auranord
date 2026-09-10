import type{Metadata}from"next";import{headers}from"next/headers";import{SITE_URL}from"../lib/site";import{adminHost}from"../lib/auth";import{servesAdmin}from"../lib/request-security";import"./globals.css";import"./aura.css";import"./auth.css";
export const metadata:Metadata={metadataBase:new URL(SITE_URL),title:{default:"Aura Nord — Scarves, Hijabs & Turbans",template:"%s · Aura Nord"},description:"Modern scarves, hijabs and turbans in silk, modal and chiffon—designed for every woman and every way she chooses to wear them.",icons:{icon:[{url:"/favicon.ico",sizes:"any"},{url:"/favicon.png",type:"image/png"}],shortcut:"/favicon.ico",apple:"/favicon-512.png"},openGraph:{title:"Aura Nord — Scarves, Hijabs & Turbans",description:"Modern forms for every way you wear them.",images:[{url:"/og.png",width:1200,height:630}]},twitter:{card:"summary_large_image",title:"Aura Nord — Scarves, Hijabs & Turbans",description:"Modern forms for every way you wear them.",images:["/og.png"]}};
// Analytics belongs on the storefront only: the dashboard is one person doing
// their job, and counting those sessions as shop traffic skews every number the
// shop is judged by. The admin lives on its own hostname, so the host decides.
const GA_MEASUREMENT_ID="G-VBGFFQEF3T";

export default async function RootLayout({children}:Readonly<{children:React.ReactNode}>){
  const host=(await headers()).get("host")??"";
  // servesAdmin() answers "may this host serve the dashboard", and with no
  // ADMIN_HOST configured that is every host — which would silently switch
  // analytics off everywhere. Only a configured, matching admin host counts.
  const dashboard=adminHost();
  const storefront=!(dashboard&&servesAdmin(host,dashboard));
  return <html lang="en"><body>
    {storefront&&<>
      <script async src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}/>
      <script dangerouslySetInnerHTML={{__html:`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_MEASUREMENT_ID}');`}}/>
    </>}
    {children}
  </body></html>}
