const sharp=require('sharp');
const fs=require('fs');
const component=fs.readFileSync('app/components/animated-logo.tsx','utf8');
const path=component.match(/ d="([^"]+)"/)[1];
const logo=`<svg xmlns="http://www.w3.org/2000/svg" width="280" height="190"><svg x="50" y="0" width="120" height="72" viewBox="0 0 120 72"><path d="${path}" fill="none" stroke="#f5f1e9" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><text x="110" y="116" text-anchor="middle" font-family="Georgia,serif" font-size="32" fill="#f5f1e9">Aura Nord</text><text x="110" y="142" text-anchor="middle" font-family="sans-serif" font-size="8" letter-spacing="2" fill="#f5f1e9">HIJABS · TURBANS</text></svg>`;
fs.writeFileSync('maarketing/hero-ads/original-site-logo.svg',logo);
(async()=>{for(const [src,name] of [['exec-56eeeb7a-e29f-47a2-a434-1f5d11f5aea8.png','11-hero-neck-wrap'],['exec-72ee102f-2a8b-414e-b234-c9fbc9e377c2.png','12-hero-chocolate-bow']]){await sharp('/home/ahlem/.codex/generated_images/01a0be1d-4257-7aa0-9816-c78df1b12e85/'+src).resize(1080,1350,{fit:'cover'}).composite([{input:Buffer.from(logo),left:55,top:55}]).png().toFile('maarketing/hero-ads/'+name+'.png');}console.log('Saved two 1080 × 1350 posters with original website logo geometry.');})();
