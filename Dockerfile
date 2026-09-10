FROM node:22-slim

# wrangler is a devDependency, so NODE_ENV must stay unset during install
ENV CI=1 \
    WRANGLER_SEND_METRICS=false

# workerd validates outbound TLS against the system CA store, and node:22-slim
# ships without one. Without this every fetch() from the worker — Resend,
# OpenRouter — dies as "TLS peer's certificate is not trusted" inside the
# container, surfacing only as an opaque "internal error; reference = ...".
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# dependencies first so code edits don't invalidate the install layer
COPY package.json package-lock.json ./
# workerd's binary ships as an optionalDependency, which npm skips *silently* if the
# fetch hiccups — retry once, then fail the build rather than produce a broken image
RUN npm ci --no-audit --no-fund \
 && { test -d node_modules/@cloudflare/workerd-linux-64 || npm ci --no-audit --no-fund; } \
 && test -d node_modules/@cloudflare/workerd-linux-64

# app source plus the prebuilt dist/ produced by `npm run build`
COPY . .

EXPOSE 4173

# .wrangler (D1 data) and .dev.vars are mounted at run time, not baked in
CMD ["npm", "run", "start", "--", "--ip", "0.0.0.0", "--port", "4173"]
