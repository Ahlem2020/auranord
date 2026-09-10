// Timestamps are stored as UTC ISO strings but rendered twice in a client
// component: once in the server pass and once in the browser. Without a pinned
// zone those two passes disagree whenever the viewer is not in the server's
// timezone, which React reports as a hydration mismatch. Pinning also matches
// what an admin means by "when did this happen" — store time, not viewer time.
const STORE_TIME_ZONE = "Europe/Stockholm";

export const formatDateTime = (value: string) =>
  value
    ? new Date(value).toLocaleString("en-GB", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: STORE_TIME_ZONE,
      })
    : "";

// A stored date-stamp is already the calendar date somebody picked (the promo
// API stores the chosen day as end-of-day UTC). Re-reading it through Date()
// resolves it in the renderer's zone, which lands on the neighbouring day for
// anyone east or west of UTC. Reordering the parts keeps the day that was
// chosen, and is identical in both render passes.
export const formatIsoDate = (value: string) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : "";
};

// Same idea for a datetime-local value, which carries no zone at all.
export const formatWallTime = (value: string) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  return parts ? `${parts[3]}/${parts[2]}/${parts[1]}, ${parts[4]}:${parts[5]}` : "";
};

const storeParts = (instant: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: STORE_TIME_ZONE,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);
  // some ICU builds render midnight as hour 24 under hour12:false
  return { year: part("year"), month: part("month"), day: part("day"),
           hour: part("hour") % 24, minute: part("minute"), second: part("second") };
};

const storeOffsetMs = (instant: Date) => {
  const p = storeParts(instant);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - instant.getTime();
};

// A schedule means store time: "goes live 09:00" is 09:00 in Sweden wherever the
// admin happens to be sitting. Both directions pin the zone, so the value cannot
// drift when a product is opened in one place and saved in another — and so the
// server pass and the browser pass render the same input value.
export const toStoreInput = (iso?: string) => {
  if (!iso) return "";
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return "";
  const p = storeParts(instant);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
};

export const fromStoreInput = (local: string) => {
  // Date.parse is lenient enough that ":00Z" alone yields a valid instant, so an
  // empty field would submit a publish date in 1999 and put the product live.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return "";
  const guess = Date.parse(`${local}:00Z`);
  if (Number.isNaN(guess)) return "";
  // resolve against the offset at the *resulting* instant, so a time on a
  // daylight-saving changeover night still round-trips
  const once = guess - storeOffsetMs(new Date(guess));
  return new Date(guess - storeOffsetMs(new Date(once))).toISOString();
};
