"use client";

import { useState } from "react";
import { brandPalette, paletteHex, type ColorVariant } from "../../lib/catalog";
import { generateColor } from "../../lib/generate-color";

type Result = { color: string; status: "queued" | "running" | "done" | "failed"; error?: string };

export function AdminImageStudio({
  references,
  productType,
  material,
  spec,
  variants,
  onGenerated,
}: {
  references: string[];
  productType: string;
  material: string;
  spec: string;
  variants: ColorVariant[];
  onGenerated: (color: string, url: string) => void;
}) {
  const existing = new Set(variants.map((variant) => variant.name.toLowerCase()));
  const [picked, setPicked] = useState<string[]>(
    brandPalette.filter((color) => existing.has(color.toLowerCase())),
  );
  const [results, setResults] = useState<Result[]>([]);
  const [running, setRunning] = useState(false);

  const blocked = references.length ? "" : "Upload at least one reference photo first.";

  function toggle(color: string) {
    setPicked((current) =>
      current.includes(color) ? current.filter((name) => name !== color) : [...current, color],
    );
  }

  async function generate() {
    setRunning(true);
    setResults(picked.map((color) => ({ color, status: "queued" })));
    // The first render fixes the mannequin, camera and crop; every later colour
    // gets it as an extra reference so the whole set matches instead of each
    // call inventing its own mannequin.
    let approved = "";
    // one at a time: the model is slow and rate limits are per-key
    for (const color of picked) {
      setResults((current) =>
        current.map((row) => (row.color === color ? { ...row, status: "running" } : row)),
      );
      try {
        const url = await generateColor({
          references,
          lockedReference: approved || undefined,
          productType,
          material,
          spec,
          color,
          hex: paletteHex(color),
        });
        if (!approved) approved = url;
        onGenerated(color, url);
        setResults((current) =>
          current.map((row) => (row.color === color ? { ...row, status: "done" } : row)),
        );
      } catch (error) {
        setResults((current) =>
          current.map((row) =>
            row.color === color
              ? { ...row, status: "failed", error: error instanceof Error ? error.message : "Failed" }
              : row,
          ),
        );
      }
    }
    setRunning(false);
  }

  return <div className="admin-full image-studio">
    <div className="studio-palette">
      {brandPalette.map((color) => (
        <label key={color} className={picked.includes(color) ? "picked" : ""}>
          <input
            type="checkbox"
            checked={picked.includes(color)}
            disabled={running}
            onChange={() => toggle(color)}
          />
          <span className="studio-chip" style={{ background: paletteHex(color) }} />
          <b>{color}</b>
          <small>{paletteHex(color)}</small>
        </label>
      ))}
    </div>
    <div className="studio-actions">
      <button
        type="button"
        className="admin-primary"
        disabled={running || !picked.length || Boolean(blocked)}
        onClick={generate}
      >
        {running ? "Generating…" : `Generate ${picked.length} image${picked.length === 1 ? "" : "s"}`}
      </button>
      <small>{blocked || `Rendered from ${references.length === 1 ? "your reference photo" : `all ${references.length} reference photos`}. The first colour sets the mannequin, camera and crop; every later colour is locked to it so the set matches.`}</small>
    </div>
    {results.length > 0 && <ul className="studio-results">
      {results.map((row) => (
        <li key={row.color} className={row.status}>
          <span className="studio-chip" style={{ background: paletteHex(row.color) }} />
          <b>{row.color}</b>
          <small>{row.status === "failed" ? row.error : row.status}</small>
        </li>
      ))}
    </ul>}
  </div>;
}
