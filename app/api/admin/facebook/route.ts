import { env } from 'cloudflare:workers';
import { authorizeApiRequest } from '../../../../lib/auth';
import { rejectUnsafeJsonMutation } from '../../../../lib/request-security';
import { readJsonObject } from '../../../../lib/validation';
import { campaignAssets, createDaily, ensureSocial, fbId, generateSocial, MarketingError, meta, pageConfig, pollVideos, publishSocial, socialSettings, suggestReply, validateSettings, validAsset, zonedInstant, type MarketingEnv, type SocialSettings } from '../../../../lib/facebook';
const runtime=()=>env as unknown as MarketingEnv;
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(request:Request) {
  const auth=await authorizeApiRequest(request,{requiredRole:'admin',returnTo:'/admin/marketing'});
  if(!auth.ok)return auth.response;
  try {
    const e=runtime();await ensureSocial(e.DB);await pollVideos(e).catch(()=>{}); // a refresh also collects finished videos
    const [settings,posts,usage,heartbeat]=await Promise.all([socialSettings(e.DB),e.DB.prepare('SELECT * FROM social_posts ORDER BY created_at DESC LIMIT 100').all(),e.DB.prepare('SELECT attempts FROM social_ai_usage WHERE month=?').bind(new Date().toISOString().slice(0,7)).first(),e.DB.prepare('SELECT * FROM social_runtime WHERE id=1').first()]);
    return json({settings,posts:posts.results,usage,heartbeat,assets:campaignAssets,connection:{configured:Boolean(e.FACEBOOK_PAGE_ID&&e.FACEBOOK_PAGE_ACCESS_TOKEN),pageId:e.FACEBOOK_PAGE_ID||'',aiConfigured:Boolean(e.OPENROUTER_API_KEY)}});
  }catch{return json({error:'Could not load Facebook workspace. Check the database binding.'},500);}
}
export async function POST(request:Request) {
  const unsafe=rejectUnsafeJsonMutation(request);if(unsafe)return unsafe;
  const auth=await authorizeApiRequest(request,{requiredRole:'admin',returnTo:'/admin/marketing'});if(!auth.ok)return auth.response;
  const parsed=await readJsonObject(request,16_384);if(!parsed.ok)return json({error:'Invalid request'},400);
  const p=parsed.value,e=runtime();
  try {
    await ensureSocial(e.DB);
    const now=new Date().toISOString();
    if(p.action==='verify') {const c=pageConfig(e);const page=await meta(e,c.id,{fields:'id,name,link,followers_count,fan_count'});const identity=await meta(e,'me',{fields:'id'});if(identity.id!==c.id)throw new MarketingError('The token must be a Page access token for the configured Page.');return json({page});}
    if(p.action==='recent') {const c=pageConfig(e);return json({recent:await meta(e,`${c.id}/published_posts`,{fields:'id,message,created_time,permalink_url,shares,reactions.limit(0).summary(true),comments.order(reverse_chronological).limit(25).summary(true){id,message,from{name},created_time,is_hidden}',limit:'10'})});}
    if(p.action==='suggest')return json({text:await suggestReply(e,await socialSettings(e.DB),String(p.comment||''),String(p.post||''))});
    if(p.action==='reply') {const message=typeof p.message==='string'?p.message.trim():'';if(!message||message.length>2000)throw new MarketingError('Write a reply of 1–2000 characters.');return json(await meta(e,`${fbId(p.commentId)}/comments`,{message},'POST'));}
    if(p.action==='hide')return json(await meta(e,fbId(p.commentId),{is_hidden:String(p.hidden===true)},'POST'));
    if(p.action==='deleteComment')return json(await meta(e,fbId(p.commentId),{},'DELETE'));
    if(p.action==='settings') {
      const s=validateSettings(p.settings as Record<string,unknown>);
      if(s.enabled && s.autoPublish)pageConfig(e);
      if(s.paidEnabled && !e.OPENROUTER_API_KEY)throw new MarketingError('Configure OPENROUTER_API_KEY before enabling paid AI.');
      await e.DB.prepare('INSERT INTO social_settings(id,value) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value').bind(JSON.stringify(s)).run();
      return json({ok:true});
    }
    if(p.action==='generate') {
      const saved=await socialSettings(e.DB);const image=String(p.image||'');if(!validAsset(image))throw new MarketingError('Select a reference image first.');
      // A one-off test may use another output or look than the saved daily settings.
      const s:SocialSettings={...saved,mode:(['library','caption','image','video'] as const).find(m=>m===p.mode)||saved.mode,look:(['campaign','ugc'] as const).find(l=>l===p.look)||saved.look};
      const source=s.mode==='library'?'library':`ai-${s.mode}${s.look==='ugc'&&s.mode!=='caption'?'-ugc':''}`;
      const id=crypto.randomUUID();await e.DB.prepare("INSERT INTO social_posts(id,status,source,created_by,created_at,updated_at) VALUES(?,'generating',?,?,?,?)").bind(id,source,auth.user.email,now,now).run();
      try {const result=await generateSocial(e,s,image,Math.floor(Math.random()*1e6));await e.DB.prepare("UPDATE social_posts SET status=?,caption=?,image=?,job=?,updated_at=? WHERE id=?").bind(result.job?'generating':'draft',result.caption,result.image,result.job,new Date().toISOString(),id).run();return json({ok:true,id,video:Boolean(result.job)});}
      catch(error){await e.DB.prepare("UPDATE social_posts SET status='failed',error=? WHERE id=?").bind(error instanceof MarketingError?error.message:'Generation failed.',id).run();throw error;}
    }
    if(p.action==='plan') {
      const s=await socialSettings(e.DB);const day=String(p.day||'');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || new Date(`${day}T12:00:00Z`).toISOString().slice(0,10)!==day)throw new MarketingError('Invalid day.');
      if(!s.assets.length)throw new MarketingError('Select rotation images in Daily automation and save first.');
      const at=zonedInstant(day,s.hour,s.timezone).getTime();
      if(!(at>=Date.now()+300_000 && at<=Date.now()+31*86_400_000))throw new MarketingError(`The ${s.hour}:00 slot on ${day} is not between 5 minutes and 31 days ahead.`);
      await e.DB.prepare("DELETE FROM social_posts WHERE id=? AND status IN ('failed','cancelled')").bind(`daily-${day}`).run(); // planning again replaces a failed day
      if(!await createDaily(e,s,day,new Date(at)))throw new MarketingError('This day already has a planned post.');
      const row=await e.DB.prepare('SELECT status,error FROM social_posts WHERE id=?').bind(`daily-${day}`).first<{status:string;error:string|null}>();
      if(row?.status==='failed')throw new MarketingError(row.error||'Generation failed.');
      return json({ok:true});
    }
    const id=typeof p.id==='string'?p.id:crypto.randomUUID();if(!/^[a-zA-Z0-9-]{1,80}$/.test(id))throw new MarketingError('Invalid post.');
    if(p.action==='save') {
      const caption=typeof p.caption==='string'?p.caption.trim():'';const image=typeof p.image==='string'?p.image:'';
      if(!caption || caption.length>2200 || (image && !validAsset(image)))throw new MarketingError('Use a caption of 1–2200 characters and a supported image.');
      const date=p.scheduledAt?new Date(String(p.scheduledAt)):null;
      if(date && (!Number.isFinite(date.getTime()) || date.getTime()<Date.now()+60_000))throw new MarketingError('Schedule at least one minute in the future.');
      const existing=await e.DB.prepare('SELECT status FROM social_posts WHERE id=?').bind(id).first<{status:string}>();
      if(existing && !['draft','scheduled'].includes(existing.status))throw new MarketingError('Only drafts and scheduled posts can be edited.');
      const status=date?'scheduled':'draft';
      const r=await e.DB.prepare("INSERT INTO social_posts(id,caption,image,status,scheduled_at,source,created_by,created_at,updated_at) VALUES(?,?,?,?,?,'manual',?,?,?) ON CONFLICT(id) DO UPDATE SET caption=excluded.caption,image=excluded.image,status=excluded.status,scheduled_at=excluded.scheduled_at,updated_at=excluded.updated_at WHERE social_posts.status IN ('draft','scheduled')").bind(id,caption,image,status,date?.toISOString()||null,auth.user.email,now,now).run();
      if(!r.meta.changes)throw new MarketingError('Post changed while saving. Refresh history.');return json({ok:true,id});
    }
    if(p.action==='publish')return json({ok:true,facebookId:await publishSocial(e,id)});
    if(p.action==='deletePost') {
      const row=await e.DB.prepare("SELECT facebook_id FROM social_posts WHERE id=? AND status='published'").bind(id).first<{facebook_id:string}>();
      if(!row)throw new MarketingError('Only published posts can be removed from Facebook.');
      await meta(e,fbId(row.facebook_id),{},'DELETE');
      await e.DB.prepare("UPDATE social_posts SET status='deleted',updated_at=? WHERE id=?").bind(now,id).run();return json({ok:true});
    }
    if(p.action==='cancel') {const r=await e.DB.prepare("UPDATE social_posts SET status='cancelled',updated_at=? WHERE id=? AND status IN ('draft','scheduled')").bind(now,id).run();if(!r.meta.changes)throw new MarketingError('Only drafts and queued posts can be cancelled.');return json({ok:true});}
    throw new MarketingError('Unknown action.');
  } catch(error){return json({error:error instanceof MarketingError?error.message:'Operation could not complete. Refresh history before retrying.'},error instanceof MarketingError?400:500);}
}
