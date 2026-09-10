// Swish without the Merchant API: the customer scans a prefilled QR code, or
// taps through to the Swish app, and confirms the transfer themselves. Needs no
// Handel agreement and no client certificate — which workerd cannot present on
// fetch() anyway. Spec: "Guide Swish QR code design specification" 1.7.2, §4.1.

export const SWISH_QR_API = "https://mpc.getswish.net/qrg-swish/api/v1/prefilled";

// Admins type the payee with spaces ("123 456 7890"); Swish wants bare digits.
export const swishPayee = (raw: string) => raw.replace(/\D/g, "");

// §4.1.2: at most five properties, and `format` is the only required one.
// Locking every field stops the payer editing the amount or the order number.
export function swishQrBody(payee: string, amount: number, message: string) {
  return JSON.stringify({
    format: "png",
    size: 300,
    payee: { value: swishPayee(payee), editable: false },
    amount: { value: Number(amount.toFixed(2)), editable: false },
    message: { value: message, editable: false },
  });
}

// App switch for phones, where the QR sits on the same screen as the camera.
// ponytail: app.swish.nu's parameters are not in the published spec, so this is
// best effort — it degrades to Swish's own "open the app" page, and the payee
// number and QR stay on screen beside it. Swap in the m-commerce token link if
// the store ever gets a Handel agreement and a place to hold the certificate.
export function swishLink(payee: string, amount: number, message: string) {
  const params = new URLSearchParams({
    sw: swishPayee(payee),
    amt: amount.toFixed(2),
    cur: "SEK",
    msg: message,
    src: "qr",
  });
  return `https://app.swish.nu/1/p/?${params}`;
}
