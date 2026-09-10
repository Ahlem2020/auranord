Aura Nord — Complete E-commerce Website Build Prompt

Build a production-ready, advanced, modern e-commerce web application named Aura Nord. The brand sells elegant scarves, modern hijabs, and ready-to-wear turbans for all women. The identity must feel inclusive, fashion-led, refined, Nordic, and editorial—never overly religious or limited to one audience.

Brand direction

Brand name: Aura Nord.

Use a minimal geometric mountain/crown line mark without text inside the symbol.

Visual mood: quiet luxury, Nordic minimalism, modern fashion editorial, soft femininity.

Palette: warm ivory, pearl, sand, taupe, sage, cocoa, charcoal, and restrained metallic gold.

Typography: a high-contrast editorial serif for headings paired with a clean modern sans-serif for navigation, labels, forms, and product data.

Use generous whitespace, thin borders, subtle shadows, refined micro-interactions, and excellent mobile responsiveness.

Avoid stereotypical religious imagery. Present products as versatile fashion accessories for all women.

Product categories must include silk scarves, everyday modal scarves, chiffon scarves, modern hijabs, and pre-tied turbans.

Animated landing page

Create a premium full-screen hero with a softly animated silk-fabric background. The fabric should move continuously as if a gentle current of air is passing through it. Add an elegant WebGL/CSS 3D scarf or silk-ribbon form that reacts subtly to pointer movement and scrolling without harming performance.

Animate the geometric Aura Nord logo with a continuous SVG line-drawing effect. The mark should draw itself with no visible pen, cursor, or drawing object. Use stroke-dasharray/stroke-dashoffset, a refined easing curve, and a clean final reveal. Respect prefers-reduced-motion.

Hero copy should position Aura Nord as modern scarves, hijabs, and turbans made for effortless styling. Include calls to action for Shop the collection and Our story.

Our Story page

Add Our Story to the primary navbar. The story should explain that Aura Nord began because the founder could not find products that felt modern, fashionable, comfortable, and effortless at the same time. She wanted polished scarves, hijabs, and turbans with refined colors, quality fabrics, and easy-to-wear forms, so she created the collection she had been searching for.

Present the story through editorial sections with strong imagery, short readable paragraphs, brand principles, and a closing call to explore the collection.

Storefront and product discovery

Responsive shop with product grid, search, category/collection filters, color filters, sorting, badges, inventory availability, and formatted prices.

Categories for scarves, hijabs, and turbans; do not label the entire store as hijab-only.

Product cards with image, hover image, name, material, color, rating, price, badges, and quick actions.

Product detail pages with an image gallery containing multiple images, thumbnails, previous/next controls, fullscreen/lightbox viewing, and desktop hover zoom.

Product information: SKU, name, collection, description, material, available colors, dimensions, opacity, finish, care instructions, stock, price, rating summary, and detailed benefits.

Color swatches and variant selection must be accessible and keyboard friendly.

Add-to-cart controls, quantity selector, cart drawer/page, saved items, and clear stock feedback.

Product rating system allowing signed-in customers to submit a 1–5 star rating and review; show average rating and rating count.

Personalized recommendation section based on products recently viewed by the current visitor. Support anonymous visitors with a privacy-conscious browser identifier and signed-in clients with their account identity.

Shopping and checkout

Guests must be able to browse, add products to the cart, and complete checkout without creating an account.

Optional account creation or sign-in before or after checkout.

Checkout must include contact information, shipping address, delivery method, order summary, discount code, totals, validation, success page, and generated order reference.

Create order records for both guest and registered customers.

Add order tracking by order reference and customer email.

Send transactional messages for order confirmation, status changes, account welcome, password reset, and newsletter subscription.

Treat payment UI as an integration-ready layer; clearly isolate provider-specific code and never store card data directly.

Authentication and roles

Implement secure authentication with:

Sign-up, sign-in, sign-out, forgot password, reset password, email verification, protected routes, and session handling.

Roles: admin and client.

A client account area for profile information, saved items, recently viewed products, recommendations, addresses, and order history.

An admin-only dashboard enforced on the server, not only hidden in the interface.

Guest checkout must remain fully supported.

Admin dashboard

Create a separate modern admin layout with sidebar navigation and responsive tables/cards. Include:

Overview metrics: revenue, orders, guest checkouts, registered clients, subscribers, ratings, and product views.

Product studio: create, edit, publish/unpublish, and delete products; manage SKU, slug, collection, category, description, base price, stock, badge, material, dimensions, finish, opacity, care, colors, feature details, and multiple product images.

Image ordering, primary-image selection, alt text, and preview.

Inventory view with low-stock indicators.

Orders view with customer/channel, items, totals, timestamps, fulfilment status, and status updates.

Customer view with role and order history.

Review moderation.

Newsletter subscriber list and auditable email outbox/log.

Store settings, including selectable client display currency.

Currency system

Store product prices in a single base currency and let the admin select the storefront display currency. Initially support TND, EUR, USD, and GBP, with a structure that allows more currencies later. Keep exchange rates configurable in the admin settings. Format monetary values using Intl.NumberFormat, including correct symbols and decimal rules.

Styling guide and editorial content

Add a How to style page with practical scarf and turban tutorials for different fashion preferences. Include hijab and non-hijab styling ideas, such as a neck knot, shoulder drape, hair wrap, handbag accent, belt styling, and the modern turban. Each tip should recommend suitable products and include polished editorial imagery.

Email configuration

Use environment variables and never hard-code secrets. Support Gmail SMTP using configuration shaped like:

MAIL_MAILER=smtp
MAIL_SCHEME=smtp
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=your-email@gmail.com
MAIL_PASSWORD=your-google-app-password
MAIL_FROM_ADDRESS=your-email@gmail.com
MAIL_FROM_NAME="Aura Nord"

Use TLS, validate configuration at startup, queue or safely retry sending, record delivery failures, and keep an auditable outbox in the admin dashboard. Never expose SMTP values to browser code or commit a real .env file.

Technical requirements

Use TypeScript, React, and Next.js-compatible routing and server components where appropriate.

Use a relational database with migrations for customers, roles, products, product images, variants/colors, settings, carts, orders, order items, ratings, views, subscribers, and email logs.

Validate all inputs server-side and use parameterized database access.

Enforce authorization on every admin API and page.

Use semantic HTML, visible focus states, proper labels, alt text, keyboard navigation, and WCAG-aware color contrast.

Optimize images, lazy-load below-the-fold media, minimize layout shifts, and maintain smooth animation on mobile.

Add SEO metadata, Open Graph/Twitter metadata, product structured data, meaningful page titles, sitemap/robots support, and canonical URLs.

Include loading, empty, success, and error states throughout.

Provide responsive layouts for mobile, tablet, and desktop.

Respect reduced-motion and low-power devices by degrading 3D and fabric effects gracefully.

Required pages

Home / animated landing page

Shop / collection catalogue

Product detail

Cart

Guest checkout

Order success

Track order

Our Story

How to Style

Sign in

Sign up

Forgot/reset password

Client account dashboard

Admin dashboard

Admin product editor

Admin orders, customers, reviews, email logs, and settings

Deliver a cohesive, polished application—not disconnected mock screens. Seed it with realistic Aura Nord scarf and turban products, multiple product images, colors, ratings, stock, and editorial copy. All important flows should work end to end, including guest checkout, authenticated client experiences, role protection, product man