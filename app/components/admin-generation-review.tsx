"use client";

import { useState } from "react";

// A poor review is saved, then immediately replayed to the model as a
// correction for this colour, so the fix lands on the image you are looking at.
export function AdminGenerationReview({
  url,
  onRegenerate,
}: {
  url: string;
  onRegenerate: () => Promise<void>;
}) {
  const mediaId = url.split("/").pop() ?? "";
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "regenerating" | "saved">("idle");
  const [error, setError] = useState("");

  async function save(stars: number, note: string) {
    setError("");
    const response = await fetch("/api/admin/generate-image", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mediaId, rating: stars, feedback: note }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) throw new Error(data.error || "Could not save the review");
  }

  async function rate(stars: number) {
    setRating(stars);
    if (stars < 4) return;
    setState("saving");
    try {
      await save(stars, feedback);
      setState("saved");
    } catch (problem) {
      setState("idle");
      setError(problem instanceof Error ? problem.message : "Could not save the review");
    }
  }

  async function fixIt() {
    setState("saving");
    try {
      await save(rating, feedback);
      setState("regenerating");
      await onRegenerate();
      setFeedback("");
      setRating(0);
      setState("idle");
    } catch (problem) {
      setState("idle");
      setError(problem instanceof Error ? problem.message : "Could not regenerate");
    }
  }

  const busy = state === "saving" || state === "regenerating";

  return <div className="gen-review">
    <div className="star-picker small" aria-label="Rate this render">
      {[1, 2, 3, 4, 5].map((value) => (
        <button
          key={value}
          type="button"
          aria-label={`${value} of 5`}
          aria-pressed={value === rating}
          disabled={busy}
          className={value <= rating ? "active" : ""}
          onClick={() => void rate(value)}
        >{value <= rating ? "\u2605" : "\u2606"}</button>
      ))}
    </div>
    {rating > 0 && rating < 4 && <>
      <textarea
        value={feedback}
        onChange={(event) => setFeedback(event.target.value)}
        placeholder="What is wrong? e.g. added two snaps, crown has two layers, shoulder too wide"
        maxLength={600}
        rows={2}
        disabled={busy}
      />
      <button type="button" className="admin-primary" disabled={busy || !feedback.trim()} onClick={() => void fixIt()}>
        {state === "regenerating" ? "Regenerating\u2026" : state === "saving" ? "Saving\u2026" : "Regenerate with this note"}
      </button>
    </>}
    {state === "saved" && <small className="gen-saved">Saved \u2014 kept as a good render.</small>}
    {error && <small className="gen-error">{error}</small>}
  </div>;
}
