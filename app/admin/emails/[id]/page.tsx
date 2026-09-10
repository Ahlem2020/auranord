import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminReplyForm } from "../../../components/admin-reply-form";
import { getInboundMessage, markInboundRead } from "../../../../lib/store-db";

export const dynamic = "force-dynamic";

const when = (value: string) =>
  value ? new Date(value).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short" }) : "";

export default async function InboundMessagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const messageId = Number(id);
  if (!Number.isSafeInteger(messageId) || messageId <= 0) notFound();

  const message = await getInboundMessage(messageId);
  if (!message) notFound();

  // Opening a message is what "read" means; no separate click required.
  if (!message.read) await markInboundRead(messageId);

  return (
    <>
      <header className="admin-page-head compact">
        <div>
          <p className="overline">Inbox</p>
          <h1>{message.subject}</h1>
          <p>
            From <strong>{message.fromEmail}</strong> to{" "}
            <strong>{message.toEmail}</strong> · {when(message.receivedAt)}
          </p>
        </div>
        <div className="admin-head-actions">
          <Link className="admin-secondary" href="/admin/emails">
            ← Back to inbox
          </Link>
          <a className="admin-primary" href="#reply">
            Reply →
          </a>
        </div>
      </header>

      <section className="admin-kpis message-meta">
        <article>
          <span>From</span>
          <strong className="meta-value">{message.fromEmail}</strong>
        </article>
        <article>
          <span>To</span>
          <strong className="meta-value">{message.toEmail}</strong>
        </article>
        <article>
          <span>Received</span>
          <strong className="meta-value">{when(message.receivedAt)}</strong>
        </article>
        <article>
          <span>Forwarded to</span>
          <strong className="meta-value">{message.forwardedTo || "Not forwarded"}</strong>
        </article>
      </section>

      <section className="admin-panel">
        <div className="panel-head">
          <div>
            <p className="overline">Message</p>
            <h2>Body</h2>
          </div>
          <span>{message.bodyHtml ? "HTML received" : "Plain text"}</span>
        </div>
        {/* The plain-text part is rendered on purpose. Inbound HTML comes from
            strangers; injecting it into the admin would be a stored-XSS hole. */}
        <pre className="message-body">{message.bodyText || "(no plain-text body)"}</pre>
        {message.bodyHtml && (
          <p className="admin-footnote">
            This message also carried an HTML part. It is stored but not rendered here,
            because inbound HTML from an unknown sender cannot be trusted in the admin.
          </p>
        )}
      </section>

      {message.attachments.length > 0 && (
        <section className="admin-panel">
          <div className="panel-head">
            <div>
              <p className="overline">Files</p>
              <h2>Attachments</h2>
            </div>
            <span>{message.attachments.length}</span>
          </div>
          <div className="admin-data-table">
            <div className="admin-data-row admin-data-head attachment-columns">
              <span>File</span>
              <span>Type</span>
              <span>Size</span>
              <span />
            </div>
            {message.attachments.map((file) => {
              const href = `/api/admin/inbound/attachment?id=${message.id}&attachment=${encodeURIComponent(file.id)}`;
              return (
                <div className="admin-data-row attachment-columns" key={file.id}>
                  <span>
                    <strong>{file.filename}</strong>
                    {/* native <details>: the image is only requested when opened,
                        so a heavy inbox does not fetch every photo on load */}
                    {file.contentType.startsWith("image/") && (
                      <details className="attachment-preview">
                        <summary>Preview</summary>
                        {/* eslint-disable-next-line @next/next/no-img-element --
                            next/image cannot optimise a 302 to a URL that expires
                            in an hour, and this is a private admin preview. */}
                        <img src={href} alt={file.filename} loading="lazy" />
                      </details>
                    )}
                  </span>
                  <span>{file.contentType}</span>
                  <span>{file.size > 1024 ? `${Math.round(file.size / 1024)} KB` : `${file.size} B`}</span>
                  <span className="row-actions">
                    <a className="admin-secondary" href={href}>
                      Download
                    </a>
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="admin-panel" id="reply">
        <div className="panel-head">
          <div>
            <p className="overline">Respond</p>
            <h2>Reply</h2>
          </div>
          <span>Threads with the original</span>
        </div>
        <AdminReplyForm id={message.id} to={message.fromEmail} from={message.toEmail} />
      </section>
    </>
  );
}
