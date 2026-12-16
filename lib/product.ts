/**
 * Product identity (the software, not the clinic).
 *
 * Resellers can rebrand the product itself through environment variables;
 * each clinic's own name, logo and colours come from clinic_settings.
 */
export const PRODUCT_NAME = process.env.NEXT_PUBLIC_PRODUCT_NAME || "VaidyaDesk";
export const PRODUCT_VENDOR = process.env.NEXT_PUBLIC_PRODUCT_VENDOR || "SynkBuilds";
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "";
/** Show the product marketing page at "/" (vendor site only; clinics redirect to /login). */
export const SHOW_MARKETING_SITE = process.env.NEXT_PUBLIC_MARKETING_SITE === "true";
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "1.0.0";
