import { env } from 'cloudflare:workers';
import { runSocial, type MarketingEnv } from '../../../../lib/facebook';
export async function POST(request:Request) {
  const e=env as unknown as MarketingEnv;
  const expected=e.MARKETING_CRON_SECRET;
  // A separate bearer secret, not a Facebook token. Never accept URL secrets.
  if(!expected || expected.length<32 || request.headers.get('authorization')!==`Bearer ${expected}`)return new Response('Unauthorized',{status:401});
  try {await runSocial(e);return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});}
  catch{return Response.json({error:'Marketing tick failed. Check server configuration.'},{status:500});}
}
