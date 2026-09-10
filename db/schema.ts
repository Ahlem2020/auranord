import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const customers = sqliteTable(
  "customers",
  {
    email: text("email").primaryKey(),
    name: text("name"),
    role: text("role").notNull().default("client"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("customers_created_idx").on(table.createdAt),
    index("customers_email_normalized_idx").on(
      sql`lower(${table.email})`,
    ),
  ],
);

export const authAuditLog = sqliteTable(
  "auth_audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    actorEmail: text("actor_email").notNull(),
    action: text("action").notNull(),
    target: text("target"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("auth_audit_actor_created_idx").on(
      table.actorEmail,
      table.createdAt,
    ),
    index("auth_audit_action_created_idx").on(table.action, table.createdAt),
  ],
);

export const authUsers = sqliteTable(
  "auth_users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    passwordSalt: text("password_salt").notNull(),
    passwordIterations: integer("password_iterations").notNull(),
    // Null until the address answers its verification link. Accounts that
    // predate verification carry their creation time instead.
    emailVerifiedAt: text("email_verified_at"),
    // Hash of the emailed token, never the token itself.
    verificationTokenHash: text("verification_token_hash"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("auth_users_email_idx").on(sql`lower(${table.email})`),
    uniqueIndex("auth_users_verification_token_idx").on(table.verificationTokenHash),
    index("auth_users_created_idx").on(table.createdAt),
  ],
);

export const authSessions = sqliteTable(
  "auth_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull(),
    expiresAt: text("expires_at").notNull(),
  },
  (table) => [
    index("auth_sessions_user_idx").on(table.userId),
    index("auth_sessions_expires_idx").on(table.expiresAt),
  ],
);

export const authLoginLimits = sqliteTable(
  "auth_login_limits",
  {
    keyHash: text("key_hash").primaryKey(),
    attempts: integer("attempts").notNull().default(0),
    windowStartedAt: text("window_started_at").notNull(),
    blockedUntil: text("blocked_until"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("auth_login_limits_updated_idx").on(table.updatedAt)],
);

// Only the SHA-256 of the emailed token is stored, exactly as auth_sessions does:
// a database leak must not hand out working reset links.
export const authPasswordResets = sqliteTable(
  "auth_password_resets",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull(),
    expiresAt: text("expires_at").notNull(),
    usedAt: text("used_at"),
  },
  (table) => [index("auth_password_resets_user_idx").on(table.userId)],
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    customerEmail: text("customer_email").notNull(),
    customerName: text("customer_name").notNull(),
    status: text("status").notNull().default("confirmed"),
    checkoutChannel: text("checkout_channel").notNull().default("guest"),
    baseCurrency: text("base_currency").notNull().default("SEK"),
    idempotencyKey: text("idempotency_key"),
    total: real("total").notNull(),
    itemsJson: text("items_json").notNull(),
    shippingJson: text("shipping_json").notNull(),
    trackingCarrier: text("tracking_carrier"),
    trackingNumber: text("tracking_number"),
    // Whether this order is currently holding its items out of stock. Cancelling
    // clears it, reopening sets it again, so stock can never be credited twice
    // or credited for an order that never took any.
    stockCommitted: integer("stock_committed").notNull().default(1),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("orders_customer_idx").on(table.customerEmail),
    index("orders_created_idx").on(table.createdAt),
    index("orders_customer_created_idx").on(
      sql`lower(${table.customerEmail})`,
      table.createdAt,
    ),
    index("orders_tracking_idx").on(
      sql`upper(${table.id})`,
      sql`lower(${table.customerEmail})`,
    ),
    index("orders_channel_created_idx").on(
      table.checkoutChannel,
      table.createdAt,
    ),
    uniqueIndex("orders_idempotency_key_idx")
      .on(table.idempotencyKey)
      .where(sql`idempotency_key IS NOT NULL`),
  ],
);

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    method: text("method").notNull(),
    status: text("status").notNull().default("pending"),
    amount: real("amount").notNull(),
    currency: text("currency").notNull().default("SEK"),
    reference: text("reference"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("payments_order_idx").on(table.orderId),
    index("payments_status_created_idx").on(table.status, table.createdAt),
    index("payments_method_created_idx").on(table.method, table.createdAt),
  ],
);

export const subscribers = sqliteTable(
  "subscribers",
  {
    email: text("email").primaryKey(),
    createdAt: text("created_at").notNull(),
    // Opting out must not require knowing the address that was subscribed, so the
    // link carries an unguessable token rather than the email itself.
    unsubscribeToken: text("unsubscribe_token"),
    unsubscribedAt: text("unsubscribed_at"),
  },
  (table) => [
    uniqueIndex("subscribers_unsubscribe_token_idx").on(table.unsubscribeToken),
    index("subscribers_active_idx").on(table.unsubscribedAt),
  ],
);

// Addresses at auranord.se the store accepts. Inbound arrives as a catch-all from
// Resend, so this table — not DNS — decides what is real and where it forwards.
export const mailAddresses = sqliteTable(
  "mail_addresses",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    localPart: text("local_part").notNull(),
    forwardTo: text("forward_to"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("mail_addresses_local_idx").on(sql`lower(${table.localPart})`)],
);

export const mailInbound = sqliteTable(
  "mail_inbound",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // Resend's id for the message: the unique index makes webhook retries idempotent.
    messageId: text("message_id"),
    // The sender's own RFC822 Message-ID, used to thread replies.
    rfcMessageId: text("rfc_message_id"),
    fromEmail: text("from_email").notNull(),
    toEmail: text("to_email").notNull(),
    localPart: text("local_part"),
    subject: text("subject").notNull(),
    bodyText: text("body_text"),
    bodyHtml: text("body_html"),
    // Kept verbatim so a change in the provider's field names loses nothing.
    rawJson: text("raw_json"),
    // [{id,filename,content_type,size}] — bytes stay at the provider.
    attachmentsJson: text("attachments_json"),
    forwardedTo: text("forwarded_to"),
    receivedAt: text("received_at").notNull(),
    // NULL means unread; that is what drives the badge in the admin.
    readAt: text("read_at"),
  },
  (table) => [
    index("mail_inbound_received_idx").on(table.receivedAt),
    index("mail_inbound_unread_idx").on(table.readAt, table.receivedAt),
    index("mail_inbound_local_idx").on(table.localPart, table.receivedAt),
    uniqueIndex("mail_inbound_message_idx").on(table.messageId),
  ],
);

export const campaigns = sqliteTable(
  "campaigns",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subject: text("subject").notNull(),
    heading: text("heading").notNull(),
    body: text("body").notNull(),
    status: text("status").notNull().default("draft"),
    recipientCount: integer("recipient_count").notNull().default(0),
    sentCount: integer("sent_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    createdBy: text("created_by").notNull(),
    createdAt: text("created_at").notNull(),
    sentAt: text("sent_at"),
  },
  (table) => [index("campaigns_created_idx").on(table.createdAt)],
);

export const mailOutbox = sqliteTable(
  "mail_outbox",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    toEmail: text("to_email").notNull(),
    subject: text("subject").notNull(),
    html: text("html").notNull(),
    status: text("status").notNull().default("queued"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastError: text("last_error"),
    sentAt: text("sent_at"),
    // Stored so a retry re-sends the same List-Unsubscribe header the original
    // carried; regenerating it later would need campaign context this row lacks.
    headersJson: text("headers_json"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("mail_outbox_created_idx").on(table.createdAt),
    index("mail_outbox_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const storeSettings = sqliteTable("store_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const productCategories = sqliteTable(
  "product_categories",
  {
    slug: text("slug").primaryKey(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("product_categories_name_idx").on(sql`lower(${table.name})`),
    index("product_categories_order_idx").on(table.displayOrder, table.name),
  ],
);

export const productOverrides = sqliteTable(
  "product_overrides",
  {
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    noindex: integer("noindex", { mode: "boolean" }).notNull().default(false),
    slug: text("slug").primaryKey(),
    productId: text("product_id").notNull(),
    name: text("name").notNull(),
    collection: text("collection").notNull(),
    price: real("price").notNull(),
    // 0–90; the storefront charges price minus this
    discountPercent: real("discount_percent").notNull().default(0),
    material: text("material").notNull(),
    colorsJson: text("colors_json").notNull(),
    imagesJson: text("images_json").notNull(),
    description: text("description").notNull(),
    stock: integer("stock").notNull(),
    dimensions: text("dimensions").notNull(),
    care: text("care").notNull(),
    finish: text("finish").notNull(),
    opacity: text("opacity").notNull(),
    detailsJson: text("details_json").notNull(),
    stylesJson: text("styles_json").notNull().default("[]"),
    tonesJson: text("tones_json").notNull().default("[]"),
    hairOptionsJson: text("hair_options_json").notNull().default("[]"),
    sizesJson: text("sizes_json").notNull().default("[]"),
    status: text("status").notNull().default("published"),
    publishAt: text("publish_at"),
    variantsJson: text("variants_json").notNull().default("[]"),
    badge: text("badge"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("product_overrides_updated_idx").on(table.updatedAt),
    index("product_overrides_status_idx").on(table.status, table.publishAt),
  ],
);

export const productRatings = sqliteTable(
  "product_ratings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productSlug: text("product_slug").notNull(),
    customerEmail: text("customer_email").notNull(),
    rating: integer("rating").notNull(),
    review: text("review"),
    featured: integer("featured", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("ratings_product_customer_idx").on(
      table.productSlug,
      table.customerEmail,
    ),
    index("ratings_product_idx").on(table.productSlug),
    index("ratings_product_created_idx").on(
      table.productSlug,
      table.createdAt,
    ),
    index("ratings_featured_idx").on(table.productSlug, table.featured),
  ],
);

export const productViews = sqliteTable(
  "product_views",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    customerEmail: text("customer_email").notNull(),
    productSlug: text("product_slug").notNull(),
    viewedAt: text("viewed_at").notNull(),
  },
  (table) => [
    index("views_customer_idx").on(table.customerEmail),
    index("views_product_idx").on(table.productSlug),
    index("views_customer_viewed_idx").on(
      table.customerEmail,
      table.viewedAt,
    ),
  ],
);

export const imageGenerations = sqliteTable(
  "image_generations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    mediaId: text("media_id").notNull(),
    model: text("model").notNull(),
    color: text("color").notNull(),
    hex: text("hex").notNull(),
    referenceKey: text("reference_key").notNull(),
    spec: text("spec"),
    durationMs: integer("duration_ms").notNull().default(0),
    rating: integer("rating"),
    feedback: text("feedback"),
    createdBy: text("created_by").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("generations_reference_idx").on(table.referenceKey, table.createdAt),
    index("generations_model_idx").on(table.model, table.rating),
  ],
);

// Every status an order has ever had, so the customer sees a timeline instead of
// a single word and an admin mistake stays visible.
export const orderEvents = sqliteTable(
  "order_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    note: text("note"),
    createdBy: text("created_by"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("order_events_order_idx").on(table.orderId, table.createdAt)],
);

// Replaces the promo_code/promo_percent pair in store_settings: many codes, each
// percent or fixed, optionally expiring and optionally capped by use count.
export const promoCodes = sqliteTable(
  "promo_codes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    code: text("code").notNull(),
    kind: text("kind").notNull().default("percent"),
    value: real("value").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    expiresAt: text("expires_at"),
    // 0 means unlimited; anything higher is checked against usedCount
    maxUses: integer("max_uses").notNull().default(0),
    usedCount: integer("used_count").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("promo_codes_code_idx").on(sql`upper(${table.code})`)],
);

// Editorial posts. The slug is the public URL, so an edit keeps it even when the
// title changes; published_at is set the first time a post goes live and kept
// afterwards, so unpublishing and republishing does not re-date the piece.
export const blogPosts = sqliteTable(
  "blog_posts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    body: text("body").notNull(),
    coverImage: text("cover_image"),
    coverAlt: text("cover_alt").notNull().default(""),
    // JSON array of product slugs the post styles, read back with json_each
    relatedProducts: text("related_products"),
    // JSON array of product_categories slugs the post is filed under
    relatedCategories: text("related_categories"),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    author: text("author").notNull(),
    published: integer("published", { mode: "boolean" }).notNull().default(false),
    publishedAt: text("published_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("blog_posts_slug_idx").on(table.slug),
    index("blog_posts_published_idx").on(table.published, table.publishedAt),
  ],
);
