import { AdminAddressManager } from "../../components/admin-address-manager";
import { AdminEmailComposer } from "../../components/admin-email-composer";
import { AdminInboundList } from "../../components/admin-inbound-list";
import { AdminSentList } from "../../components/admin-sent-list";
import { AdminTabs } from "../../components/admin-tabs";
import { getInboundMessages, getMailAddresses, getMailOutbox, getMailRecipients, sendingLocalPart } from "../../../lib/store-db";
export const dynamic="force-dynamic";

export default async function EmailsPage(){
  const[emails,addresses,inbound,recipients]=await Promise.all([getMailOutbox(),getMailAddresses(),getInboundMessages(),getMailRecipients()]);
  const sent=emails.filter(email=>email.status==="sent").length;
  const failed=emails.filter(email=>email.status==="failed").length;
  const queued=emails.length-sent-failed;
  const active=addresses.filter(address=>address.active).length;
  const unread=inbound.filter(message=>!message.read).length;
  // the outbox stores an address, not a profile; names come from the directory
  const names=Object.fromEntries(recipients.filter(r=>r.name).map(r=>[r.email,r.name]));

  return <>
    <header className="admin-page-head compact"><div><p className="overline">Mail</p><h1>Email</h1><p>Addresses at auranord.se, everything the store has sent, and everything it has received.</p></div></header>
    <section className="admin-kpis">
      <article><span>Addresses</span><strong>{addresses.length}</strong><small>{active} accepting mail</small></article>
      <article><span>Received</span><strong>{inbound.length}</strong><small>{unread} unread</small></article>
      <article><span>Delivered</span><strong>{sent}</strong><small>of {emails.length} sent</small></article>
      <article><span>Needs attention</span><strong>{failed}</strong><small>{queued} still queued</small></article>
    </section>
    <div className="admin-page-tabs">
      <AdminTabs tabs={[
        {id:"compose",label:"Compose",badge:recipients.length,panel:<AdminEmailComposer recipients={recipients}/>},
        {id:"addresses",label:"Addresses",badge:addresses.length,panel:<AdminAddressManager addresses={addresses} sendingFrom={sendingLocalPart()}/>},
        {id:"received",label:"Received",badge:unread||inbound.length,panel:<AdminInboundList messages={inbound}/>},
        {id:"sent",label:"Sent",badge:emails.length,panel:<AdminSentList emails={emails} names={names}/>},
      ]}/>
    </div>
  </>;
}
