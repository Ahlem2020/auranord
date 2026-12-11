import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';
const compiled=ts.transpileModule(readFileSync(new URL('../lib/facebook.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const api={};new Function('exports',compiled)(api);
function database(){
  const sql=new DatabaseSync(':memory:');
  const db={prepare(query){let values=[];const stmt={bind(...args){values=args.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):v);return stmt;},async run(){const result=sql.prepare(query).run(...values);return{meta:{changes:Number(result.changes)}};},async first(){return sql.prepare(query).get(...values)||null;},async all(){return{results:sql.prepare(query).all(...values)};}};return stmt;},async batch(statements){return Promise.all(statements.map(s=>s.run()));}};
  return db;
}
async function fixture(){const env={DB:database(),FACEBOOK_PAGE_ID:'123',FACEBOOK_PAGE_ACCESS_TOKEN:'test-secret',ASSETS:{fetch:async()=>new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'image/jpeg'}})}};await api.ensureSocial(env.DB);return env;}
async function post(env,id='post-1',image=''){await env.DB.prepare("INSERT INTO social_posts(id,caption,image,status,created_by,created_at,updated_at) VALUES(?,?,?,'draft','test',?,?)").bind(id,'Hello Aura',image,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z').run();}
async function settings(env,s){await env.DB.prepare('INSERT INTO social_settings(id,value) VALUES(1,?)').bind(JSON.stringify(s)).run();}
const originalFetch=globalThis.fetch;
test.afterEach(()=>{globalThis.fetch=originalFetch;});
test('free defaults and paid settings require deliberate opt-in',()=>{
  assert.equal(api.defaultSocialSettings.enabled,false);assert.equal(api.defaultSocialSettings.paidEnabled,false);
  assert.throws(()=>api.validateSettings({mode:'image'}),/Enable paid/);
  assert.equal(api.validateSettings({mode:'image',paidEnabled:true,monthlyLimit:30,autoPublish:true}).autoPublish,true);
  assert.throws(()=>api.validateSettings({hour:24}),/Invalid/);
  assert.throws(()=>api.validateSettings({timezone:'invalid'}),/time zone/);
  assert.throws(()=>api.validateSettings({enabled:true,assets:[]}),/image/);
});
test('only campaign and uploaded paths may be fetched',()=>{
  assert.equal(api.validAsset('https://example.com/photo.png'),false);
  assert.equal(api.validAsset('/api/admin/settings'),false);
  assert.equal(api.validAsset('//127.0.0.1/secret'),false);
  assert.equal(api.validAsset('/marketing/../private'),false);
  assert.equal(api.validAsset(api.campaignAssets[0]),true);
});
test('Stockholm clock follows DST and stable local dates',()=>{
  assert.deepEqual(api.localSlot(new Date('2026-01-01T09:00:00Z'),'Europe/Stockholm'),{day:'2026-01-01',hour:10});
  assert.deepEqual(api.localSlot(new Date('2026-07-01T08:00:00Z'),'Europe/Stockholm'),{day:'2026-07-01',hour:10});
});
test('concurrent publish clicks issue only one Facebook request',async()=>{
  const env=await fixture();await post(env);let calls=0;
  globalThis.fetch=async(url,init)=>{calls++;assert.equal(init.headers.authorization,'Bearer test-secret');assert.ok(!String(url).includes('test-secret'));return Response.json({id:'123_456'});};
  const results=await Promise.allSettled([api.publishSocial(env,'post-1'),api.publishSocial(env,'post-1')]);
  assert.equal(calls,1);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal((await env.DB.prepare('SELECT * FROM social_posts').first()).status,'published');
});
test('photo posts use multipart upload and retain Facebook post ID',async()=>{
  const env=await fixture();await post(env,'photo',api.campaignAssets[0]);
  globalThis.fetch=async(url,init)=>{assert.match(String(url),/123\/photos$/);assert.ok(init.body instanceof FormData);assert.equal(init.body.get('caption'),'Hello Aura');assert.ok(init.body.get('source') instanceof Blob);return Response.json({id:'999',post_id:'123_999'});};
  assert.equal(await api.publishSocial(env,'photo'),'123_999');
});
test('network uncertainty is not retried',async()=>{
  const env=await fixture();await post(env);let calls=0;globalThis.fetch=async()=>{calls++;throw new Error('timed out');};
  await assert.rejects(api.publishSocial(env,'post-1'),/uncertain/);await assert.rejects(api.publishSocial(env,'post-1'),/not ready/);
  assert.equal(calls,1);assert.equal((await env.DB.prepare('SELECT status FROM social_posts').first()).status,'uncertain');
});
test('Meta errors redact raw provider content and stop retries',async()=>{
  const env=await fixture();await post(env);globalThis.fetch=async()=>Response.json({error:{message:'secret data',code:190}},{status:400});
  await assert.rejects(api.publishSocial(env,'post-1'),error=>!error.message.includes('secret data')&&error.message.includes('190'));
  assert.equal((await env.DB.prepare('SELECT status FROM social_posts').first()).status,'failed');
});
test('overlapping daily ticks create and publish only once',async()=>{
  const env=await fixture();await settings(env,{...api.defaultSocialSettings,enabled:true,autoPublish:true,assets:[api.campaignAssets[0]]});let calls=0;
  globalThis.fetch=async()=>{calls++;return Response.json({id:'123_789'});};
  await Promise.all([api.runSocial(env,new Date('2026-07-01T08:00:00Z')),api.runSocial(env,new Date('2026-07-01T08:00:00Z'))]);
  assert.equal(calls,1);assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM social_posts').first()).n,1);
});
test('disabled daily mode does not create content but approved queued posts still run',async()=>{
  const env=await fixture();await post(env);await env.DB.prepare("UPDATE social_posts SET status='scheduled',scheduled_at='2026-01-01T00:00:00.000Z'").run();let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({id:'123_123'});};
  await api.runSocial(env,new Date('2026-07-01T08:00:00Z'));assert.equal(calls,1);assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM social_posts').first()).n,1);
});
test('rescheduled future post is skipped by stale scheduler selection',async()=>{
  const env=await fixture();await post(env);await env.DB.prepare("UPDATE social_posts SET status='scheduled',scheduled_at='2030-01-01T00:00:00.000Z'").run();globalThis.fetch=async()=>{throw new Error('Should not publish');};
  await api.publishSocial(env,'post-1','2026-01-01T00:00:00.000Z');assert.equal((await env.DB.prepare('SELECT status FROM social_posts').first()).status,'scheduled');
});
test('paid quota is atomic and failed attempts remain counted',async()=>{
  const env=await fixture();env.OPENROUTER_API_KEY='ai-test';let calls=0;globalThis.fetch=async()=>{calls++;return new Response(null,{status:500});};
  const s={...api.defaultSocialSettings,mode:'caption',paidEnabled:true,monthlyLimit:1};
  await Promise.allSettled([api.generateSocial(env,s,api.campaignAssets[0],0),api.generateSocial(env,s,api.campaignAssets[0],0)]);
  assert.equal(calls,1);assert.equal((await env.DB.prepare('SELECT attempts FROM social_ai_usage').first()).attempts,1);
});
test('admin route refuses unauthorized access before touching storage',async()=>{
  const source=readFileSync(new URL('../app/api/admin/facebook/route.ts',import.meta.url),'utf8');const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const deps={'cloudflare:workers':{env:{}},'../../../../lib/auth':{authorizeApiRequest:async(_r,opts)=>{assert.equal(opts.requiredRole,'admin');return {ok:false,response:new Response(null,{status:403})};}},'../../../../lib/request-security':{rejectUnsafeJsonMutation:()=>null},'../../../../lib/validation':{},'../../../../lib/facebook':{ensureSocial:()=>{throw new Error('Unauthorized storage access');}}};
  const exported={};new Function('require','exports',code)(name=>deps[name],exported);
  assert.equal((await exported.POST(new Request('https://example.com',{method:'POST'}))).status,403);
  assert.equal((await exported.GET(new Request('https://example.com'))).status,403);
});
test('Facebook server errors are held as uncertain',async()=>{
  const env=await fixture();await post(env);globalThis.fetch=async()=>Response.json({error:{code:2}},{status:503});
  await assert.rejects(api.publishSocial(env,'post-1'),/uncertain/);
  assert.equal((await env.DB.prepare('SELECT status FROM social_posts').first()).status,'uncertain');
});
test('scheduler endpoint rejects URL-only and wrong secrets before running',async()=>{
  const source=readFileSync(new URL('../app/api/cron/marketing/route.ts',import.meta.url),'utf8');const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  let calls=0;const env={MARKETING_CRON_SECRET:'a'.repeat(32)};
  const deps={'cloudflare:workers':{env},'../../../../lib/facebook':{runSocial:async()=>{calls++;}}};const exported={};new Function('require','exports',code)(name=>deps[name],exported);
  for(const request of [new Request('https://example.com?secret='+env.MARKETING_CRON_SECRET,{method:'POST'}),new Request('https://example.com',{method:'POST',headers:{authorization:'Bearer wrong'}})])assert.equal((await exported.POST(request)).status,401);
  assert.equal(calls,0);
  assert.equal((await exported.POST(new Request('https://example.com',{method:'POST',headers:{authorization:`Bearer ${env.MARKETING_CRON_SECRET}`}}))).status,200);assert.equal(calls,1);
});
test('image mode asks Claude for the caption and stores the returned image',async()=>{
  const env=await fixture();env.OPENROUTER_API_KEY='ai-test';const models=[];
  globalThis.fetch=async(url,init)=>{
    assert.equal(String(url),'https://openrouter.ai/api/v1/chat/completions');assert.equal(init.headers.authorization,'Bearer ai-test');
    const body=JSON.parse(init.body);models.push(body.model);
    if(body.model===api.CLAUDE_MODEL)return Response.json({choices:[{message:{content:'  Hej från Aura Nord https://auranord.se  '}}]});
    assert.match(body.messages[0].content[1].image_url.url,/^data:image\/jpeg;base64,AQID$/);
    return Response.json({choices:[{message:{images:[{image_url:{url:'data:image/png;base64,BAUG'}}]}}]});
  };
  const out=await api.generateSocial(env,{...api.defaultSocialSettings,mode:'image',paidEnabled:true,monthlyLimit:5},api.campaignAssets[0],0);
  assert.deepEqual(models,[api.CLAUDE_MODEL,'openai/gpt-5-image']);assert.equal(out.caption,'Hej från Aura Nord https://auranord.se');
  const row=await env.DB.prepare('SELECT mime,data FROM media WHERE id=?').bind(out.image.split('/').pop()).first();
  assert.equal(row.mime,'image/png');assert.deepEqual([...new Uint8Array(row.data)],[4,5,6]);
});
test('Facebook ids reject path tricks',()=>{
  assert.equal(api.fbId('123_456'),'123_456');
  for(const bad of ['123/../me','me','123?x=1',''])assert.throws(()=>api.fbId(bad),/Invalid/);
});
test('planned days get their local slot once and follow auto-publish',async()=>{
  const env=await fixture();const s={...api.defaultSocialSettings,assets:[api.campaignAssets[0]]};
  assert.equal(api.zonedInstant('2026-01-15',10,'Europe/Stockholm').toISOString(),'2026-01-15T09:00:00.000Z');
  assert.equal(api.zonedInstant('2026-07-15',10,'Europe/Stockholm').toISOString(),'2026-07-15T08:00:00.000Z');
  const at=api.zonedInstant('2026-10-01',10,'Europe/Stockholm');
  assert.equal(await api.createDaily(env,s,'2026-10-01',at),true);assert.equal(await api.createDaily(env,s,'2026-10-01',at),false);
  assert.equal(await api.createDaily(env,{...s,autoPublish:true},'2026-10-02',api.zonedInstant('2026-10-02',10,'Europe/Stockholm')),true);
  const rows=(await env.DB.prepare('SELECT id,status,scheduled_at FROM social_posts ORDER BY id').all()).results;
  assert.deepEqual(rows.map(r=>[r.id,r.status,r.scheduled_at]),[['daily-2026-10-01','draft','2026-10-01T08:00:00.000Z'],['daily-2026-10-02','scheduled','2026-10-02T08:00:00.000Z']]);
});
test('video jobs are collected in chunks and published as Facebook videos',async()=>{
  const env=await fixture();env.OPENROUTER_API_KEY='ai-test';const video=new Uint8Array(2_500_000).map((_,i)=>i%251);const seen=[];
  globalThis.fetch=async(url,init={})=>{
    url=String(url);seen.push(url);
    if(url.endsWith('/chat/completions'))return Response.json({choices:[{message:{content:'Hej'}}]});
    if(url==='https://openrouter.ai/api/v1/videos'){const body=JSON.parse(init.body);assert.equal(body.frame_images[0].frame_type,'first_frame');assert.match(body.frame_images[0].image_url.url,/^data:image\/jpeg;base64,/);return Response.json({id:'job-1',status:'pending'},{status:202});}
    if(url.endsWith('/videos/job-1'))return Response.json({status:'completed',unsigned_urls:['https://openrouter.ai/api/v1/videos/job-1/content?index=0']});
    if(url.endsWith('/videos/job-2'))return Response.json({status:'completed',unsigned_urls:['https://evil.example/steal']});
    if(url.startsWith('https://openrouter.ai/api/v1/videos/job-1/content'))return new Response(video);
    assert.equal(url,'https://graph-video.facebook.com/v25.0/123/videos');assert.equal(init.body.get('description'),'Hej');
    assert.equal((await init.body.get('source').arrayBuffer()).byteLength,video.length);return Response.json({id:'777'});
  };
  const out=await api.generateSocial(env,{...api.defaultSocialSettings,mode:'video',paidEnabled:true,monthlyLimit:5},api.campaignAssets[0],0);
  assert.equal(out.job,'job-1');
  const now=new Date().toISOString();
  for(const [id,job] of [['v','job-1'],['w','job-2']])await env.DB.prepare("INSERT INTO social_posts(id,caption,image,job,status,created_by,created_at,updated_at) VALUES(?,?,?,?,'generating','t',?,?)").bind(id,out.caption,out.image,job,now,now).run();
  await api.pollVideos(env);
  const row=await env.DB.prepare("SELECT status,video,job FROM social_posts WHERE id='v'").first();
  assert.equal(row.status,'draft');assert.equal(row.job,null);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM media_chunks').first()).n,2);
  assert.ok(Buffer.from((await api.readMedia(env.DB,row.video.split('/').pop())).bytes).equals(Buffer.from(video)));
  // the download URL carries our key, so a foreign host is refused without being fetched
  assert.equal((await env.DB.prepare("SELECT status FROM social_posts WHERE id='w'").first()).status,'failed');assert.ok(!seen.some(u=>u.includes('evil')));
  assert.equal(await api.publishSocial(env,'v'),'777');
});
