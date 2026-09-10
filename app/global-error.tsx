"use client";

// The last resort: this replaces the root layout, so it renders its own document
// and cannot assume the stylesheets or the language dictionary loaded — whatever
// failed may be the reason they did not. Everything here is inline and English,
// deliberately: a fallback with dependencies is a fallback that can fail too.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f5f1e9",
          color: "#292621",
          fontFamily: "Georgia, 'Times New Roman', serif",
          padding: "32px 20px",
        }}
      >
        <main style={{ maxWidth: 460, textAlign: "center" }}>
          <svg
            viewBox="0 0 120 72"
            role="img"
            aria-label="Aura Nord"
            style={{ width: 76, height: 46, marginBottom: 26 }}
          >
            <path
              d="M8 62 34 24 60 39 86 24 112 62 60 8 8 62 86 24 112 62 34 24Z"
              fill="none"
              stroke="#292621"
              strokeWidth={2.5}
              strokeLinecap="square"
            />
          </svg>
          <p
            style={{
              margin: "0 0 14px",
              fontSize: 10,
              letterSpacing: ".18em",
              textTransform: "uppercase",
              color: "#a87c49",
              fontFamily: "system-ui, sans-serif",
            }}
          >
            Something went wrong
          </p>
          <h1 style={{ margin: "0 0 18px", fontSize: 34, fontWeight: 400, lineHeight: 1.15 }}>
            Aura Nord is having a moment.
          </h1>
          <p
            style={{
              margin: "0 0 26px",
              fontSize: 15,
              lineHeight: 1.7,
              color: "#5d5347",
              fontFamily: "system-ui, sans-serif",
            }}
          >
            The page could not be loaded. Nothing you were working on has been lost.
            Try again, and if it keeps happening the reference below will tell us why.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              border: 0,
              background: "#1e201b",
              color: "#ffffff",
              padding: "15px 26px",
              fontSize: 11,
              letterSpacing: ".16em",
              textTransform: "uppercase",
              cursor: "pointer",
              fontFamily: "system-ui, sans-serif",
            }}
          >
            Try again
          </button>
          {error.digest && (
            <p
              style={{
                margin: "26px 0 0",
                fontSize: 11,
                color: "#8a847a",
                fontFamily: "ui-monospace, monospace",
              }}
            >
              Reference {error.digest}
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
