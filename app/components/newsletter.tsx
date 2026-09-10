"use client";
import {FormEvent,useState} from "react";
import { dict, type Lang } from "../../lib/i18n";
export function Newsletter({dark=false,lang="en"}:{dark?:boolean;lang?:Lang}){const t=dict[lang];const[email,setEmail]=useState("");const[done,setDone]=useState(false);async function submit(e:FormEvent){e.preventDefault();const r=await fetch("/api/newsletter",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email})});if(r.ok)setDone(true)}return <form className={dark?"newsletter dark":"newsletter"} onSubmit={submit}>{done?<p>{t.nlDone}</p>:<><input aria-label={t.nlEmail} type="email" required placeholder={t.nlEmail} value={email} onChange={e=>setEmail(e.target.value)}/><button>{t.nlJoin}</button></>}</form>}
