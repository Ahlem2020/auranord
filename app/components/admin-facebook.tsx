'use client';

import { useEffect, useState } from 'react';
import { uploadImage } from '../../lib/compress-image';
import { localSlot, zonedInstant, type SocialPost, type SocialSettings } from '../../lib/facebook';

type Workspace={settings:SocialSettings;posts:SocialPost[];assets:string[];usage:{attempts:number}|null;heartbeat:{last_run:string;error:string|null}|null;connection:{configured:boolean;pageId:string;aiConfigured:boolean}};
type FbComment={id:string;message?:string;from?:{name:string};created_time:string;is_hidden?:boolean};
type Recent={id:string;message?:string;permalink_url?:string;reactions?:{summary?:{total_count:number}};comments?:{data?:FbComment[];summary?:{total_count:number}};shares?:{count:number}};
const endpoint='/api/admin/facebook';
async function action(body:Record<string,unknown>) {
  const response=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const data=await response.json() as {error?:string;id:string;text:string;video?:boolean;page:{name:string;followers_count?:number};recent:{data:Recent[]}};if(!response.ok)throw new Error(data.error||'Request failed.');return data;
}
const when=(v:string)=>new Date(v).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
export function AdminFacebook(){
  const [data,setData]=useState<Workspace|null>(null),[settings,setSettings]=useState<SocialSettings|null>(null);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState('');
  const [caption,setCaption]=useState(''),[image,setImage]=useState(''),[id,setId]=useState<string|undefined>();
  const [schedule,setSchedule]=useState(''),[confirm,setConfirm]=useState<string|null>(null);
  const [page,setPage]=useState(''),[recent,setRecent]=useState<Recent[]|null>(null),[video,setVideo]=useState('');
  const [output,setOutput]=useState<SocialSettings['mode']>('image'),[look,setLook]=useState<SocialSettings['look']>('ugc');
  const generating=Boolean(data?.posts.some(p=>p.status==='generating'));
  useEffect(()=>{ // videos render for minutes; each poll also lets the server collect finished ones
    if(!generating)return;
    const timer=setInterval(()=>{fetch(endpoint).then(r=>r.ok?r.json():null).then(result=>{if(result)setData(result as Workspace);}).catch(()=>{});},20_000);
    return ()=>clearInterval(timer);
  },[generating]);
  async function refresh(resetSettings=false){
    const r=await fetch(endpoint);const result=await r.json() as Workspace & {error?:string};if(!r.ok)throw new Error(result.error||'Could not load Facebook workspace.');
    setData(result);if(resetSettings)setSettings(result.settings);
  }
  useEffect(()=>{
    const controller=new AbortController();
    fetch(endpoint,{signal:controller.signal}).then(async response=>{
      const result=await response.json() as Workspace & {error?:string};
      if(!response.ok)throw new Error(result.error||'Could not load Facebook workspace.');
      return result;
    }).then(result=>{setData(result);setSettings(result.settings);}).catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    return ()=>controller.abort();
  },[]);
  async function run(label:string,task:()=>Promise<void>){setBusy(label);setError('');setNotice('');try{await task();}catch(e){setError(e instanceof Error?e.message:'Operation failed.');}finally{setBusy('');}}
  async function loadRecent(){const r=await action({action:'recent'});setRecent(r.recent.data||[]);}
  function edit(post:SocialPost){setId(post.id);setCaption(post.caption);setImage(post.image);setVideo(post.video||'');setSchedule(post.scheduled_at?localInput(post.scheduled_at):'');setConfirm(null);document.getElementById('facebook-compose')?.scrollIntoView({behavior:'smooth',block:'start'});}
  function clear(){setId(undefined);setCaption('');setImage('');setVideo('');setSchedule('');setConfirm(null);}
  const images=Array.from(new Set([...(data?.assets||[]),...(settings?.assets||[]),...(data?.posts.map(p=>p.image).filter(Boolean)||[]),...(image?[image]:[])]));
  return <div className="facebook-workspace">
    <section className="admin-panel facebook-intro"><div><h2>Facebook publishing</h2><p>Build a daily rhythm with your cinematic Aura Nord images. Draft, review and schedule organic Page posts here.</p></div><span className="facebook-status">{page?`Connected · ${page}`:data?.connection.configured?'Token configured · not verified':'Connection needed'}</span></section>
    {error&&<p className="facebook-feedback error" role="alert">{error}</p>}{notice&&<p className="facebook-feedback" role="status">{notice}</p>}
    {!data?<button disabled={Boolean(busy)} className="admin-save" onClick={()=>run('load',()=>refresh(true))}>{error?'Reload workspace':'Loading Facebook workspace…'}</button>:<>
    <section className="admin-panel facebook-connection"><div><h3>Your Facebook Page</h3><p>{data.connection.pageId?`Page ID: ${data.connection.pageId}`:'Add your Page ID and Page access token as server secrets.'} Tokens are never displayed in this browser.</p><p>{data.heartbeat?`Scheduler last ran ${when(data.heartbeat.last_run)}`:'Scheduler has not run yet. Configure a Worker cron or external scheduler.'}</p>{data.heartbeat?.error&&<p className="auth-error">{data.heartbeat.error}</p>}</div><div className="facebook-actions"><button disabled={Boolean(busy)||!data.connection.configured} onClick={()=>run('verify',async()=>{const r=await action({action:'verify'});setPage(`${r.page.name} · ${r.page.followers_count??0} followers`);setNotice('Page identity verified. Publishing permissions are checked by Meta when you publish.');})}>Verify connection</button><button disabled={Boolean(busy)||!data.connection.configured} onClick={()=>run('recent',loadRecent)}>Load Page activity & comments</button></div></section>
    <div className="facebook-columns">
    <section className="admin-panel" id="facebook-compose"><h3>{id?'Edit post':'Compose a post'}</h3><form className="facebook-form" onSubmit={event=>{event.preventDefault();run('save',async()=>{const r=await action({action:'save',id,caption,image,scheduledAt:schedule?new Date(schedule).toISOString():null});setId(r.id);await refresh();setNotice(schedule?'Post scheduled. The scheduler publishes within 15 minutes of the selected time.':'Draft saved.');});}}>
      <label>Caption<textarea rows={6} maxLength={2200} value={caption} onChange={e=>{setCaption(e.target.value);setConfirm(null);}} required placeholder="A softer way to be you…"/><small>{caption.length}/2200 · Links can be included in your caption.</small></label>
      <label>Campaign image<select value={image} onChange={e=>setImage(e.target.value)}><option value="">Text-only post</option>{images.map((path,index)=><option key={path} value={path}>{path.startsWith('/marketing/')?path.split('/').pop():`Uploaded / generated image ${index+1}`}</option>)}</select></label>
      <label>Upload an image<input type="file" accept="image/png,image/jpeg,image/webp" disabled={Boolean(busy)} onChange={e=>{const file=e.target.files?.[0];if(file)run('upload',async()=>{setImage(await uploadImage(file));setNotice('Image uploaded. Save the draft to keep it in your history.');});e.target.value='';}}/></label>
      <label>Schedule (your browser’s local time)<input type="datetime-local" value={schedule} onChange={e=>setSchedule(e.target.value)}/><small>Leave empty to save a draft. Daily automation below uses its own time zone.</small></label>
      <div className="facebook-actions"><button className="admin-save" disabled={Boolean(busy)} type="submit">{busy==='save'?'Saving…':schedule?'Schedule post':'Save draft'}</button><button type="button" disabled={Boolean(busy)} onClick={clear}>New post</button></div>
      <fieldset className="facebook-generate"><legend>Test AI content from the selected image</legend>
        <label>Output<select value={output} onChange={e=>setOutput(e.target.value as SocialSettings['mode'])}><option value="library">Ready-made caption (free)</option><option value="caption">Claude caption (≈ $0.005)</option><option value="image">AI photo + Claude caption (≈ $0.05–0.25)</option><option value="video">AI 6-second video + Claude caption (≈ $0.50–0.75)</option></select></label>
        <label>Look<select value={look} disabled={output==='library'||output==='caption'} onChange={e=>setLook(e.target.value as SocialSettings['look'])}><option value="ugc">UGC: looks filmed by a customer on a phone</option><option value="campaign">Campaign: cinematic golden hour</option></select></label>
        <button type="button" disabled={Boolean(busy)||!image} onClick={()=>run('generate',async()=>{const r=await action({action:'generate',image,mode:output,look});await refresh();setNotice(r.video?'Video started. It takes about 1–5 minutes; this page checks every 20 seconds and the draft appears in the planner and history.':'Test draft created. Open it from the planner or history to review.');})}>{busy==='generate'?'Generating… (up to 2 minutes)':'Generate test draft'}</button>
        <small>Paid outputs need paid AI enabled under Daily automation and count toward the monthly limit. A UGC video first makes a UGC photo from your product, then animates it; a campaign video animates the selected image.</small>
      </fieldset>
    </form></section>
    <section className="admin-panel facebook-preview"><h3>Post preview</h3><div className="facebook-preview-brand"><img src="/marketing/aura-logo.svg" alt=""/><div><strong>Aura Nord</strong><small>Facebook Page · preview</small></div></div><p className="facebook-caption">{caption||'Your caption will appear here.'}</p>{video?<video className="facebook-preview-image" src={video} poster={image||undefined} controls playsInline aria-label="Generated video preview"/>:image?<img className="facebook-preview-image" src={image} alt="Selected Facebook post artwork"/>:<div className="facebook-empty">Choose an image or write a text-only post.</div>}
      <p className="admin-footnote">Check product construction, colour and neck coverage before publishing an AI render. Existing campaign artwork includes the original logo.</p>
      {image.startsWith('/api/media/')&&<button disabled={Boolean(busy)} onClick={()=>run('brand',async()=>{setImage(await brandImage(image));setNotice('Original Aura Nord logo added. Save this image with your draft.');})}>Add original Aura Nord logo</button>}
    </section></div>
    <Planner posts={data.posts} settings={data.settings} busy={Boolean(busy)} run={run} refresh={refresh} edit={edit}/>
    {settings&&<section className="admin-panel"><h3>Daily automation</h3><p>Start with your existing images at no AI cost. Automation is off until you save it as enabled.</p><form className="facebook-form facebook-settings" onSubmit={e=>{e.preventDefault();run('settings',async()=>{await action({action:'settings',settings});await refresh(true);setNotice('Daily automation settings saved.');});}}>
      <label className="facebook-check"><input type="checkbox" checked={settings.enabled} onChange={e=>setSettings({...settings,enabled:e.target.checked})}/>Enable daily content</label>
      <label>Content mode<select value={settings.mode} onChange={e=>setSettings({...settings,mode:e.target.value as SocialSettings['mode']})}><option value="library">Existing images + prepared captions (no AI fee)</option><option value="caption">Existing images + fresh Claude captions (paid, ≈ $0.005 each)</option><option value="image">New AI image + Claude caption (paid, ≈ $0.05–0.25 each)</option><option value="video">New AI 6-second video + Claude caption (paid, ≈ $0.50–0.75 each)</option></select></label>
      <label>Look for AI images and videos<select value={settings.look} onChange={e=>setSettings({...settings,look:e.target.value as SocialSettings['look']})}><option value="campaign">Campaign: cinematic golden hour</option><option value="ugc">UGC: customer phone photos and clips</option></select></label>
      <label>Language<select value={settings.language} onChange={e=>setSettings({...settings,language:e.target.value as 'sv'|'en'})}><option value="sv">Swedish</option><option value="en">English</option></select></label>
      <label>Daily hour<input type="number" min={0} max={23} value={settings.hour} onChange={e=>setSettings({...settings,hour:Number(e.target.value)})}/></label>
      <label>Time zone<input value={settings.timezone} onChange={e=>setSettings({...settings,timezone:e.target.value})} placeholder="Europe/Stockholm"/></label>
      <label className="facebook-check"><input type="checkbox" checked={settings.autoPublish} onChange={e=>setSettings({...settings,autoPublish:e.target.checked})}/>Publish daily posts automatically (otherwise save drafts)</label>
      {settings.mode==='image'&&settings.autoPublish&&<p className="auth-error facebook-wide">AI images can change product details and publish without the logo overlay. Run a week as drafts first and compare against the real product.</p>}
      <label className="facebook-check"><input type="checkbox" checked={settings.paidEnabled} onChange={e=>setSettings({...settings,paidEnabled:e.target.checked})}/>Enable paid AI (Claude + image model through my OpenRouter key)</label>
      <label>Monthly AI attempt limit<input type="number" min={0} max={100} value={settings.monthlyLimit} onChange={e=>setSettings({...settings,monthlyLimit:Number(e.target.value)})}/><small>{data.usage?.attempts||0} attempts this UTC month. Failures count. This is a usage cap, not a guaranteed dollar budget.</small></label>
      <label className="facebook-wide">Brand brief<textarea rows={3} maxLength={2000} value={settings.brief} onChange={e=>setSettings({...settings,brief:e.target.value})}/></label>
      <fieldset className="facebook-wide"><legend>Images to rotate / use as references</legend><div className="facebook-library">{images.map((path,index)=><label key={path}><img src={path} alt={`Campaign reference ${index+1}`}/><span><input type="checkbox" checked={settings.assets.includes(path)} onChange={e=>setSettings({...settings,assets:e.target.checked?[...settings.assets,path]:settings.assets.filter(x=>x!==path)})}/> {path.startsWith('/marketing/')?path.split('/').pop():`Image ${index+1}`}</span></label>)}</div></fieldset>
      <button className="admin-save" disabled={Boolean(busy)}>Save automation</button>
    </form></section>}
    <section className="admin-panel"><div className="panel-head"><h3>Drafts, queue & publishing history</h3><button disabled={Boolean(busy)} onClick={()=>run('refresh',()=>refresh())}>Refresh</button></div><p className="admin-footnote">Latest 100 posts. Failed or uncertain deliveries are never retried automatically. Check your Page before composing another.</p>
    {!data.posts.length?<p>No posts yet. Create your first draft above.</p>:<div className="facebook-history">{data.posts.map(post=><article key={post.id}>{post.image&&<img src={post.image} alt=""/>}<div><strong>{post.status} · {post.source}{post.video?' · video':''}</strong><p>{post.caption||'Preparing content…'}</p><small>{post.scheduled_at?`${post.status==='scheduled'?'Scheduled':'Planned'} ${when(post.scheduled_at)}`:when(post.created_at)}</small>{post.error&&<p className="auth-error">{post.error}</p>}{post.facebook_id&&<a href={`https://www.facebook.com/${post.facebook_id}`} target="_blank" rel="noreferrer">View on Facebook</a>}</div>{post.status==='published'&&<div className="facebook-actions"><button disabled={Boolean(busy)} onClick={()=>{if(window.confirm('Delete this post from your Facebook Page? This cannot be undone.'))run('deletePost',async()=>{await action({action:'deletePost',id:post.id});await refresh();setNotice('Post deleted from Facebook.');});}}>Delete from Facebook</button></div>}{['draft','scheduled'].includes(post.status)&&<div className="facebook-actions"><button disabled={Boolean(busy)} onClick={()=>edit(post)}>Edit</button><button disabled={Boolean(busy)||!data.connection.configured} onClick={()=>{if(confirm!==post.id){setConfirm(post.id);return;}run('publish',async()=>{try{await action({action:'publish',id:post.id});setNotice('Published to Facebook.');}finally{setConfirm(null);await refresh();}});}}>{confirm===post.id?'Confirm publish now':'Publish now'}</button><button disabled={Boolean(busy)} onClick={()=>run('cancel',async()=>{await action({action:'cancel',id:post.id});await refresh();setNotice('Post cancelled.');})}>Cancel post</button></div>}</article>)}</div>}
    </section>
    {recent&&<section className="admin-panel"><h3>Recent Facebook activity & comments</h3>{recent.length?recent.map(post=><article className="facebook-activity" key={post.id}><p>{post.message||'Photo post'}</p><small>{post.reactions?.summary?.total_count||0} reactions · {post.comments?.summary?.total_count||0} comments · {post.shares?.count||0} shares</small>{post.permalink_url&&<a href={post.permalink_url} target="_blank" rel="noreferrer">Open post</a>}
      {post.comments?.data?.map(c=><CommentRow key={c.id} comment={c} post={post.message||''} busy={Boolean(busy)} run={run} reload={loadRecent} notify={setNotice}/>)}</article>):<p>No published posts returned.</p>}</section>}
    </>}
    <section className="admin-panel facebook-help"><h3>Connection & costs</h3><details><summary>Where to get the Facebook token</summary><ol><li>Open your Meta developer app and choose <strong>Manage everything on your Page</strong>.</li><li>Use <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noreferrer">Graph API Explorer</a> to tick pages_show_list, pages_manage_posts, pages_read_engagement, pages_read_user_content and pages_manage_engagement, then select the Aura Nord Page in the login dialog.</li><li>Extend the user token in the Access Token Debugger, then call <code>/me/accounts</code> with it: the Page token it returns does not expire. No App Review is needed while only people with a role on the app use it.</li><li>Set server secrets <code>FACEBOOK_PAGE_ID</code>, <code>FACEBOOK_PAGE_ACCESS_TOKEN</code> and the Graph version supported by your app. Use <a href="https://developers.facebook.com/tools/debug/accesstoken/" target="_blank" rel="noreferrer">Access Token Debugger</a> to check permissions and expiry. Tokens can be revoked.</li></ol><p>This single-Page integration uses a server token. The OAuth redirect URI in your screenshot is not needed for this mode. Never paste tokens into captions or public pages.</p></details>
    <details><summary>Free mode and optional paid AI</summary><p>Organic Page publishing does not buy ads. Existing images and prepared captions incur no AI fee; hosting, storage and execution remain subject to your hosting plan.</p><p>AI uses the <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">OpenRouter key</a> the catalog studio already has (OPENROUTER_API_KEY). Captions and comment-reply drafts come from Claude Sonnet 5 ($2 in / $10 out per million tokens, so roughly $0.005 each). Images use OPENROUTER_IMAGE_MODEL: openai/gpt-5-image at about $0.15–0.25 per image, or google/gemini-2.5-flash-image at about $0.04. A month of daily image posts therefore costs roughly $1.50–8. Check <a href="https://openrouter.ai/models" target="_blank" rel="noreferrer">current prices</a> and set a credit limit on the key.</p><p>No paid campaigns, boosts, Messenger replies or WhatsApp sends are activated here. Those are separate products with separate permissions and, where applicable, spend.</p></details>
    <details><summary>Scheduler setup</summary><p>On Cloudflare Workers, deploy a cron trigger every 15 minutes. For a server/tunnel deployment, call <code>POST /api/cron/marketing</code> every 15 minutes with <code>Authorization: Bearer MARKETING_CRON_SECRET</code>, using a random secret of at least 32 characters. Times follow the selected zone, including daylight saving changes. Missed days are not backfilled.</p></details>
    </section>
  </div>;
}
const addDays=(day:string,n:number)=>new Date(Date.parse(`${day}T12:00:00Z`)+n*86_400_000).toISOString().slice(0,10);
const dayLabel=(day:string,options:Intl.DateTimeFormatOptions)=>new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB',{timeZone:'UTC',...options});
const modeNames={library:'your photos + ready-made captions (free)',caption:'Claude captions',image:'AI photos',video:'AI videos'};
function Planner({posts,settings,busy,run,refresh,edit}:{posts:SocialPost[];settings:SocialSettings;busy:boolean;run:(label:string,task:()=>Promise<void>)=>Promise<void>;refresh:()=>Promise<void>;edit:(post:SocialPost)=>void}){
  const tz=settings.timezone,today=localSlot(new Date(),tz).day,slot=`${String(settings.hour).padStart(2,'0')}:00`;
  const [start,setStart]=useState(today); // a rolling week from today, like Facebook's planner
  const days=Array.from({length:7},(_,i)=>addDays(start,i));
  const at=(post:SocialPost)=>post.scheduled_at||post.created_at;
  const open=(day:string)=>zonedInstant(day,settings.hour,tz).getTime()>Date.now()+300_000&&!posts.some(p=>p.id===`daily-${day}`&&!['failed','cancelled'].includes(p.status));
  // One request per day: an AI image can take a minute, and the tunnel cuts requests at 100 s.
  const plan=(list:string[])=>run('plan',async()=>{for(const day of list){await action({action:'plan',day});await refresh();}});
  return <section className="admin-panel facebook-planner">
    <div className="facebook-planner-head"><div><h3>Planner</h3><p>{dayLabel(days[0],{day:'numeric',month:'short'})} – {dayLabel(days[6],{day:'numeric',month:'short',year:'numeric'})} · {tz} · daily slot {slot} · {modeNames[settings.mode]}{settings.mode==='image'||settings.mode==='video'?` (${settings.look==='ugc'?'UGC':'campaign'} look)`:''}</p></div>
      <div className="facebook-actions"><button onClick={()=>setStart(addDays(start,-7))} aria-label="Previous week">‹</button><button onClick={()=>setStart(today)}>Today</button><button onClick={()=>setStart(addDays(start,7))} aria-label="Next week">›</button><button className="admin-save" disabled={busy||!days.some(open)} onClick={()=>plan(days.filter(open))}>{busy?'Working…':'Generate open days'}</button></div></div>
    <div className="facebook-week"><div className="facebook-week-grid">{days.map(day=>{
      const list=posts.filter(p=>localSlot(new Date(at(p)),tz).day===day).sort((a,b)=>at(a).localeCompare(at(b)));
      return <div key={day} className={`facebook-day${day===today?' today':''}`}><header>{dayLabel(day,{weekday:'short',day:'numeric'})}</header>
        {list.map(post=>{
          const body=<>{post.image&&<img src={post.image} alt=""/>}<span className={`facebook-chip ${post.status}`}>{post.video?'▶ ':''}{post.status}</span><small>{new Date(at(post)).toLocaleTimeString('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit'})} · {post.caption.slice(0,70)||post.error||'Preparing…'}</small></>;
          return ['draft','scheduled'].includes(post.status)?<button key={post.id} className="facebook-slot" onClick={()=>edit(post)}>{body}</button>
            :post.facebook_id?<a key={post.id} className="facebook-slot" href={`https://www.facebook.com/${post.facebook_id}`} target="_blank" rel="noreferrer">{body}</a>
            :<div key={post.id} className="facebook-slot">{body}</div>;
        })}
        {open(day)&&<button className="facebook-slot facebook-ghost" disabled={busy} onClick={()=>plan([day])}>+ Generate {slot} post</button>}
      </div>;})}</div></div>
    <p className="facebook-planner-note">Generated days follow the saved Daily automation settings and {settings.autoPublish?'are queued to publish automatically.':'arrive as drafts: open one, set its time and schedule it to approve.'} The daily scheduler skips days that already have a post. Failed days can be generated again.</p>
  </section>;
}
function CommentRow({comment,post,busy,run,reload,notify}:{comment:FbComment;post:string;busy:boolean;run:(label:string,task:()=>Promise<void>)=>Promise<void>;reload:()=>Promise<void>;notify:(text:string)=>void}){
  const [reply,setReply]=useState('');const who=comment.from?.name||'Facebook user';
  return <div className="facebook-comment"><p><strong>{who}</strong>{comment.is_hidden&&<em> · hidden</em>} · <small>{when(comment.created_time)}</small><br/>{comment.message}</p>
    <textarea rows={2} maxLength={2000} value={reply} onChange={e=>setReply(e.target.value)} placeholder="Write a reply…" aria-label={`Reply to ${who}`}/>
    <div className="facebook-actions">
      <button disabled={busy} onClick={()=>run('suggest',async()=>{const {text}=await action({action:'suggest',comment:comment.message||'',post});if(text==='SKIP')notify('Claude reads this as spam or abuse. Consider hiding it instead of replying.');else setReply(text);})}>Draft with Claude</button>
      <button disabled={busy||!reply.trim()} onClick={()=>run('reply',async()=>{await action({action:'reply',commentId:comment.id,message:reply});setReply('');notify('Reply posted.');await reload();})}>Send reply</button>
      <button disabled={busy} onClick={()=>run('hide',async()=>{await action({action:'hide',commentId:comment.id,hidden:!comment.is_hidden});await reload();})}>{comment.is_hidden?'Unhide':'Hide'}</button>
      <button disabled={busy} onClick={()=>{if(window.confirm('Delete this comment from Facebook?'))run('deleteComment',async()=>{await action({action:'deleteComment',commentId:comment.id});await reload();});}}>Delete</button>
    </div></div>;
}
function localInput(iso:string){const d=new Date(iso);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
async function brandImage(path:string){
  const load=(src:string)=>new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Could not load image for branding.'));img.src=src;});
  const [photo,logo]=await Promise.all([load(path),load('/marketing/aura-logo-light.svg')]);
  const canvas=document.createElement('canvas');canvas.width=photo.naturalWidth;canvas.height=photo.naturalHeight;const ctx=canvas.getContext('2d')!;ctx.drawImage(photo,0,0);
  const width=canvas.width*0.24;ctx.drawImage(logo,canvas.width*0.05,canvas.height*0.04,width,width*190/280);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9));if(!blob)throw new Error('Could not apply logo.');
  return uploadImage(new File([blob],'aura-branded.jpg',{type:'image/jpeg'}));
}
