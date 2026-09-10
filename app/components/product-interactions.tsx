"use client";

import { useEffect, useState } from "react";
import { Modal } from "./modal";
import Link from "next/link";
import { type CurrencySettings, type Product } from "../../lib/catalog";
import { PriceTag } from "./price-tag";

type RecommendedProduct = Pick<
  Product,
  "slug" | "image" | "name" | "collection" | "color" | "price" | "discountPercent" | "salePrice" | "rating" | "ratingCount"
>;

type RecommendationsResponse = {
  products: RecommendedProduct[];
  personalized: boolean;
};

type MutationResponse = {
  error?: string;
};

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRecommendedProduct(value: unknown): value is RecommendedProduct {
  return (
    isJsonObject(value) &&
    typeof value.slug === "string" &&
    typeof value.image === "string" &&
    typeof value.name === "string" &&
    typeof value.collection === "string" &&
    typeof value.color === "string" &&
    typeof value.price === "number" &&
    typeof value.discountPercent === "number" &&
    typeof value.salePrice === "number" &&
    typeof value.rating === "number" &&
    (value.ratingCount === undefined || typeof value.ratingCount === "number")
  );
}

function parseRecommendations(value: unknown): RecommendationsResponse {
  if (!isJsonObject(value)) return { products: [], personalized: false };
  const products = Array.isArray(value.products)
    ? value.products.filter(isRecommendedProduct)
    : [];
  return { products, personalized: value.personalized === true };
}

async function readMutationResponse(response: Response): Promise<MutationResponse> {
  const payload: unknown = await response.json().catch(() => null);
  if (isJsonObject(payload) && typeof payload.error === "string") {
    return { error: payload.error };
  }
  return {};
}

export function ProductInteractions({
  product,
  currency,
}: {
  product: Product;
  currency: CurrencySettings;
}) {
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState("");
  const [message, setMessage] = useState("");
  const [recommendations, setRecommendations] = useState<RecommendedProduct[]>(
    [],
  );
  const [personalized, setPersonalized] = useState(false);
  // holds the rating that was actually submitted, 0 when closed
  const [thanks, setThanks] = useState(0);

  // the thank-you closes itself; clearing on unmount avoids a stray timer
  useEffect(() => {
    if (!thanks) return;
    const timer = setTimeout(() => setThanks(0), 3000);
    return () => clearTimeout(timer);
  }, [thanks]);

  useEffect(() => {
    let history: string[] = [];
    try {
      const parsed: unknown = JSON.parse(
        localStorage.getItem("aura-view-history") || "[]",
      );
      if (Array.isArray(parsed)) {
        history = parsed.filter(
          (value): value is string => typeof value === "string",
        );
      }
    } catch {}

    history = [...history.filter((slug) => slug !== product.slug), product.slug].slice(
      -12,
    );
    localStorage.setItem("aura-view-history", JSON.stringify(history));
    void fetch("/api/views", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: product.slug }),
    });
    void fetch(
      `/api/recommendations?current=${encodeURIComponent(product.slug)}&recent=${encodeURIComponent(history.join(","))}`,
    )
      .then((response) => response.json())
      .then((payload: unknown) => {
        const data = parseRecommendations(payload);
        setRecommendations(data.products);
        setPersonalized(data.personalized);
      })
      .catch(() => {
        setRecommendations([]);
        setPersonalized(false);
      });
  }, [product.slug]);

  async function submit() {
    if (!stars) return setMessage("Choose 1 to 5 stars first.");
    setMessage("Saving your rating…");
    const response = await fetch("/api/ratings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: product.slug, rating: stars, review }),
    });
    const data = await readMutationResponse(response);
    if (!response.ok) {
      setMessage(data.error || "Could not save rating");
      return;
    }
    setMessage("");
    setThanks(stars);
    setStars(0);
    setReview("");
  }

  return (
    <>
      <Modal open={thanks > 0} onClose={() => setThanks(0)} labelledBy="thanks-title" className="thanks-modal">
        <span className="thanks-mark" aria-hidden="true">✓</span>
        <h2 id="thanks-title">Thank you for your feedback</h2>
        <p>Your {thanks}-star review has been sent to our studio.</p>
        <span className="thanks-timer" aria-hidden="true" />
      </Modal>
      <section className="rating-section">
        <div>
          <p className="overline">Client reviews</p>
          <h2>Rate this scarf.</h2>
          <p>
            Signed-in clients can share one rating per product and update it
            anytime.
          </p>
        </div>
        <div className="rating-form">
          <div className="star-picker" aria-label="Choose rating">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                aria-label={`${value} stars`}
                className={value <= stars ? "active" : ""}
                onClick={() => setStars(value)}
              >
                {value <= stars ? "★" : "☆"}
              </button>
            ))}
          </div>
          <textarea
            value={review}
            onChange={(event) => setReview(event.target.value)}
            placeholder="Optional styling or fabric note"
            maxLength={500}
          />
          <button className="aura-button dark" onClick={submit}>
            Submit rating
          </button>
          {message && (
            <p className="rating-message">
              {message}
              {message.includes("Sign in") && (
                <>
                  {" "}· <Link href="/signin">Sign in</Link>
                </>
              )}
            </p>
          )}
        </div>
      </section>
      <section className="recommend-section">
        <div className="section-head">
          <div>
            <p className="overline">
              {personalized ? "Inspired by your views" : "You may also like"}
            </p>
            <h2>Your Aura edit</h2>
          </div>
          <Link href="/shop">View all scarves ↗</Link>
        </div>
        <div className="recommend-grid">
          {recommendations.map((recommended) => (
            <Link key={recommended.slug} href={`/shop/${recommended.slug}`}>
              <div>
                {/* Product images may use admin-managed remote hosts. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={recommended.image} alt={recommended.name} />
                <span>{recommended.ratingCount ? `★ ${recommended.rating.toFixed(1)}` : "New"}</span>
              </div>
              <small>
                {recommended.collection} · {recommended.color}
              </small>
              <h3>{recommended.name}</h3>
              <b><PriceTag product={recommended} currency={currency}/></b>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
