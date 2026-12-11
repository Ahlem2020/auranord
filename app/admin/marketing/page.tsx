import "./facebook.css";
import { AdminFacebook } from "../../components/admin-facebook";
import { AdminCampaignForm } from "../../components/admin-campaign-form";
import { AdminTabs } from "../../components/admin-tabs";
import { AdminWaitlist } from "../../components/admin-waitlist";
import { MARKETING_PAGE_SIZE, getCampaignTotals, getCampaigns, getSubscriberCounts, getWaitlistMembers } from "../../../lib/store-db";
export const dynamic="force-dynamic";
const TABS=["facebook","waitlist","campaigns","compose"];
const when=(value:string)=>value?new Date(value).toLocaleString("en-GB",{dateStyle:"short",timeStyle:"short"}):"";
// a page number outside the real range lands on the nearest real page
const clampPage=(raw:string|undefined,total:number)=>{const pages=Math.max(1,Math.ceil(total/MARKETING_PAGE_SIZE));const n=Math.floor(Number(raw));return{page:Number.isSafeInteger(n)?Math.min(pages,Math.max(1,n)):1,pages}};

function Pager({tab,param,page,pages,total,label}:{tab:string;param:string;page:number;pages:number;total:number;label:string}){
const link=(n:number,text:string,rel?:string)=>n<1||n>pages||n===page?<span aria-disabled="true">{text}</span>:<a href={`/admin/marketing?tab=${tab}&${param}=${n}`} rel={rel}>{text}</a>;
const from=total?(page-1)*MARKETING_PAGE_SIZE+1:0;
return <nav className="admin-pager" aria-label={`${label} pages`}><span>Showing <b>{from}–{Math.min(total,page*MARKETING_PAGE_SIZE)}</b> of <b>{total}</b></span>{pages>1&&<div>{link(1,"« First")}{link(page-1,"‹ Previous","prev")}<em>Page {page} of {pages}</em>{link(page+1,"Next ›","next")}{link(pages,"Last »")}</div>}</nav>}

export default async function MarketingPage({searchParams}:{searchParams:Promise<{tab?:string;page?:string;cpage?:string}>}){
const[params,counts,totals]=await Promise.all([searchParams,getSubscriberCounts(),getCampaignTotals()]);
const joined=counts.active+counts.unsubscribed;
const waitlist=clampPage(params.page,joined);
const history=clampPage(params.cpage,totals.total);
const[members,campaigns]=await Promise.all([getWaitlistMembers(waitlist.page),getCampaigns(history.page)]);
const optOut=joined?Math.round(counts.unsubscribed/joined*100):0;

return <>
<header className="admin-page-head compact"><div><p className="overline">Audience</p><h1>Marketing</h1><p>Publish to Facebook, plan daily content and manage the private email waitlist.</p></div></header>
<section className="admin-kpis">
<article><span>Subscribers</span><strong>{counts.active}</strong><small>active on the waitlist</small></article>
<article><span>Opt-out rate</span><strong>{optOut}%</strong><small>{counts.unsubscribed} of {joined} unsubscribed</small></article>
<article><span>Campaigns</span><strong>{totals.total}</strong><small>recorded all time</small></article>
<article><span>Emails delivered</span><strong>{totals.delivered}</strong><small>{totals.failed} failed</small></article>
</section>
<div className="admin-page-tabs"><AdminTabs initial={TABS.includes(params.tab??"")?params.tab:undefined} tabs={[
{id:"facebook",label:"Facebook",panel:<AdminFacebook/>},
{id:"waitlist",label:"Waitlist",badge:joined,panel:<section className="admin-panel"><div className="panel-head"><div><p className="overline">Audience</p><h2>Waitlist members</h2></div><span>{counts.active} active · {counts.unsubscribed} unsubscribed</span></div><AdminWaitlist members={members}/><Pager tab="waitlist" param="page" label="Waitlist" total={joined} {...waitlist}/></section>},
{id:"campaigns",label:"Campaigns",badge:totals.total,panel:<section className="admin-panel"><div className="panel-head"><div><p className="overline">History</p><h2>Past campaigns</h2></div><span>Newest first</span></div><div className="admin-data-table"><div className="admin-data-row admin-data-head campaign-columns"><span>Subject</span><span>Sent</span><span>Delivered</span><span>Failed</span><span>By</span></div>{campaigns.map(campaign=><div className="admin-data-row campaign-columns" key={campaign.id}><span><strong>{campaign.subject}</strong><small>{campaign.heading}</small></span><span>{when(campaign.sentAt)||<em>—</em>}</span><span>{campaign.sentCount} / {campaign.recipientCount}</span><span>{campaign.failedCount?<b className="mail-status failed">{campaign.failedCount}</b>:"—"}</span><span>{campaign.createdBy}</span></div>)}</div>{campaigns.length===0&&<p className="admin-footnote">No campaigns sent yet.</p>}<Pager tab="campaigns" param="cpage" label="Campaign" total={totals.total} {...history}/></section>},
{id:"compose",label:"Compose",badge:counts.active,panel:<section className="admin-panel"><div className="panel-head"><div><p className="overline">New campaign</p><h2>Compose</h2></div><span>{counts.active} recipients</span></div>{counts.active===0?<p className="admin-footnote">Nobody has joined the list yet. The newsletter form on the storefront feeds this audience.</p>:<AdminCampaignForm activeCount={counts.active}/>}</section>},
]}/></div>
</>}
