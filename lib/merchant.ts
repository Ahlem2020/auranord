import type { CheckoutRules } from "./store-db";

// Everything here is taken from the published terms page and the configured
// checkout rules. Nothing is estimated: a shipping or return promise invented
// for structured data is a promise the shop has not actually made.
//
//   "dispatched within two working days of payment, with delivery inside Sweden
//    typically two to five working days after that"
//   "You pay the return shipping."  — /terms
export const SHIPPING_COUNTRY = "SE";
export const BASE_CURRENCY = "SEK";
export const HANDLING_DAYS = { min: 0, max: 2 };
export const TRANSIT_DAYS = { min: 2, max: 5 };
export const RETURN_WINDOW_DAYS = 14;

export function shippingDetails(rules: CheckoutRules) {
  return {
    "@type": "OfferShippingDetails",
    shippingDestination: { "@type": "DefinedRegion", addressCountry: SHIPPING_COUNTRY },
    shippingRate: {
      "@type": "MonetaryAmount",
      value: rules.deliveryFee.toFixed(2),
      currency: BASE_CURRENCY,
    },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: { "@type": "QuantitativeValue", minValue: HANDLING_DAYS.min, maxValue: HANDLING_DAYS.max, unitCode: "DAY" },
      transitTime: { "@type": "QuantitativeValue", minValue: TRANSIT_DAYS.min, maxValue: TRANSIT_DAYS.max, unitCode: "DAY" },
    },
  };
}

export function returnPolicy() {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: SHIPPING_COUNTRY,
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: RETURN_WINDOW_DAYS,
    returnMethod: "https://schema.org/ReturnByMail",
    // The customer pays return postage, so the fee is theirs, not free.
    returnFees: "https://schema.org/ReturnShippingFees",
  };
}
