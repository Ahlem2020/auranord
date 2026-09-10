"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { isTurban, swatch, turbanPreview, type Product } from "../../lib/catalog";
import { dict, type Lang } from "../../lib/i18n";

function smooth(x:number,a:number,b:number){const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
function hexToHsl(hex:string):[number,number,number]{const r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,l=(mx+mn)/2;if(d===0)return[0,0,l];const s=d/(1-Math.abs(2*l-1));const h=mx===r?((g-b)/d*60+360)%360:mx===g?(b-r)/d*60+120:(r-g)/d*60+240;return[h,s,l]}
function hslToRgb(h:number,s:number,l:number):[number,number,number]{const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;const[r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return[Math.round((r+m)*255),Math.round((g+m)*255),Math.round((b+m)*255)]}

// Two fabric masks: turban photos isolate the sage hue band; neutral scarf photos
// treat saturated / non-white pixels as fabric (background stays near-white).
const[hueA,hueB,fadeA,fadeB]=turbanPreview.band;
const hueBandWeight=(h:number,s:number)=>smooth(h,hueA,hueB)*(1-smooth(h,fadeA,fadeB))*smooth(s,0.05,0.12);
const fabricWeight=(s:number,l:number)=>smooth(s,0.10,0.22)*(1-smooth(l,0.80,0.92));

// Precomputed per photo: fabric weight + lightness per pixel, so each color
// switch is a single cheap LUT pass over the original image.
type Engine={w:number;h:number;base:Uint8ClampedArray;weight:Float32Array;lightness:Uint8Array;meanL:number};

function buildEngine(img:HTMLImageElement,mode:"hue"|"fabric"):Engine{
  const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;
  const ctx=c.getContext("2d",{willReadFrequently:true})!;ctx.drawImage(img,0,0);
  const data=ctx.getImageData(0,0,c.width,c.height).data;
  const n=c.width*c.height;const weight=new Float32Array(n);const lightness=new Uint8Array(n);
  let sumL=0,sumW=0;
  for(let i=0;i<n;i++){
    const r=data[i*4]/255,g=data[i*4+1]/255,b=data[i*4+2]/255;
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,l=(mx+mn)/2;
    lightness[i]=Math.round(l*255);
    if(d<1e-6)continue;
    const s=d/(1-Math.abs(2*l-1)+1e-6);
    const h=mx===r?((g-b)/d*60+360)%360:mx===g?(b-r)/d*60+120:(r-g)/d*60+240;
    const w=mode==="hue"?hueBandWeight(h,s):fabricWeight(s,l);
    if(w>0){weight[i]=w;sumL+=l*w;sumW+=w}
  }
  return{w:c.width,h:c.height,base:data,weight,lightness,meanL:sumW>0?sumL/sumW:0.5};
}

// Luminance-preserving recolor: keep each fabric pixel's shading, swap hue/saturation,
// scale lightness so dark and light target colors both keep the fabric texture.
function recolor(engine:Engine,hex:string):ImageData{
  const[th,ts,tl]=hexToHsl(hex);const k=tl/engine.meanL;
  const lut=new Uint8ClampedArray(256*3);
  for(let li=0;li<256;li++){
    let nl=Math.min(li/255*k,1);
    if(nl>0.92)nl=0.92+(nl-0.92)*0.5;
    const[r,g,b]=hslToRgb(th,ts,nl);
    lut[li*3]=r;lut[li*3+1]=g;lut[li*3+2]=b;
  }
  const out=new ImageData(new Uint8ClampedArray(engine.base),engine.w,engine.h);
  const n=engine.w*engine.h;
  for(let i=0;i<n;i++){
    const w=engine.weight[i];
    if(w<=0)continue;
    const li=engine.lightness[i]*3,j=i*4;
    out.data[j]=out.data[j]*(1-w)+lut[li]*w;
    out.data[j+1]=out.data[j+1]*(1-w)+lut[li+1]*w;
    out.data[j+2]=out.data[j+2]*(1-w)+lut[li+2]*w;
  }
  return out;
}

export function ProductPersonalizer({product,lang="en"}:{product:Product;lang?:Lang}){
  const t=dict[lang];
  const turban=isTurban(product);
  const baseImage=turban?turbanPreview.image:product.image;
  const baseColor=turban?turbanPreview.color:product.color.toLowerCase();
  const colors=product.colors.length?product.colors:["Sage","Cocoa","Pearl"];
  const[color,setColor]=useState(colors[0]!);
  const variantMap=useMemo(()=>new Map((product.variants||[]).map(v=>[v.name.toLowerCase(),v])),[product.variants]);
  const galleryImages=useMemo(()=>Array.from(new Set((turban?[...(product.images||[]),...(product.variants||[]).map(v=>v.image).filter((value):value is string=>Boolean(value))]:[]).filter(Boolean))),[product.images,product.variants,turban]);
  const imageVariantMap=useMemo(()=>new Map((product.variants||[]).flatMap(variant=>variant.image?[[variant.image,variant.name] as const]:[])),[product.variants]);
  const initialImage=(variantMap.get(colors[0]!.toLowerCase())?.image)||galleryImages[0]||null;
  const[activeImage,setActiveImage]=useState<string|null>(initialImage);
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const engineRef=useRef<Engine|null>(null);
  const imageCache=useRef(new Map<string,HTMLImageElement>());
  const colorRef=useRef(color);
  const[ready,setReady]=useState(false);
  useEffect(()=>{colorRef.current=color},[color]);
  useEffect(()=>{setActiveImage((variantMap.get(colors[0]!.toLowerCase())?.image)||galleryImages[0]||null)},[colors,galleryImages,variantMap]);
  useEffect(()=>{
    if(!turban)return;
    const variantImage=variantMap.get(color.toLowerCase())?.image;
    if(variantImage)setActiveImage(variantImage);
  },[color,turban,variantMap]);
  const colorOf=(name:string)=>{const value=variantMap.get(name.toLowerCase())?.value;return swatch(value||name)};
  const displayImage=turban?(activeImage||product.image||turbanPreview.image):baseImage;

  useEffect(()=>{
    if(!displayImage)return;
    const img=new window.Image();
    img.src=displayImage;
    img.onload=()=>{
      const canvas=canvasRef.current;if(!canvas)return;
      if(!variantMap.get(colorRef.current.toLowerCase())?.image){canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext("2d")!.drawImage(img,0,0)}
      engineRef.current=buildEngine(img,turban?"hue":"fabric");
      setReady(true);
    };
    return()=>{img.onload=null};
  },[displayImage,turban,variantMap]);

  useEffect(()=>{
    const canvas=canvasRef.current;if(!canvas)return;
    // a color with its own photo shows that photo; every other color recolors the base
    const variantImage=variantMap.get(color.toLowerCase())?.image;
    if(variantImage){
      const draw=(img:HTMLImageElement)=>{if(colorRef.current!==color)return;canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext("2d")!.drawImage(img,0,0)};
      const cached=imageCache.current.get(variantImage);
      if(cached?.complete&&cached.naturalWidth){draw(cached);return}
      const img=cached||new window.Image();
      if(!cached){img.src=variantImage;imageCache.current.set(variantImage,img)}
      img.onload=()=>draw(img);
      return;
    }
    const engine=engineRef.current;
    if(!ready||!engine)return;
    const ctx=canvas.getContext("2d")!;
    if(color.toLowerCase()===baseColor)ctx.putImageData(new ImageData(new Uint8ClampedArray(engine.base),engine.w,engine.h),0,0);
    else ctx.putImageData(recolor(engine,swatch(variantMap.get(color.toLowerCase())?.value||color)),0,0);
  },[ready,color,baseColor,variantMap]);

  return <section className="personalizer image-personalizer">
    <div className="turban-photo-preview"><span className="preview-label">{t.livePreview}</span><canvas ref={canvasRef} role="img" aria-label={`${product.name} — ${color}`}/></div>
    {turban&&galleryImages.length>1?<div className="personalizer-gallery" aria-label={`${product.name} image gallery`}>{galleryImages.map(image=>{
      const variantName=imageVariantMap.get(image);
      return <button key={image} type="button" className={image===displayImage?"active":""} onClick={()=>{setActiveImage(image);if(variantName)setColor(variantName);}} aria-label={variantName?`Show ${product.name} in ${variantName}`:`Show ${product.name} image`} aria-pressed={image===displayImage}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={image} alt=""/></button>;
    })}</div>:null}
    <div className="personalizer-controls">
      <span className="control-label">{turban?t.turbanColor:t.availableColors}</span>
      <div className="personalizer-swatches">{colors.map(value=><button key={value} type="button" className={value===color?"active":""} onClick={()=>setColor(value)} aria-label={`Preview ${value}`} aria-pressed={value===color} title={value} style={{background:colorOf(value)}}/>)}</div>
      <strong className="control-value">{color}</strong>
    </div>
  </section>;
}
