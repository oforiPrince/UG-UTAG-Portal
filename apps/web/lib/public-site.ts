import { connection } from "next/server";

import { publicApiResult } from "@/lib/api";
import { formatUtagName } from "@/lib/branding";

export type PublicContact = {
  email: string;
  phone: string;
  address: string;
  office_hours: string;
};

export type PublicFooterSettings = {
  copyright_name: string;
  membership_note: string;
};

export type PublicFeatures = {
  "public-resources": boolean;
  "public-gallery": boolean;
};

const defaultContact: PublicContact = {
  email: "utagoffice@ug.edu.gh",
  phone: "+233 (0) 24 427 7275",
  address: "University of Ghana, Legon, Accra",
  office_hours: "Monday–Friday, 9:00 AM–5:00 PM",
};

const defaultFooter: PublicFooterSettings = {
  copyright_name: "University of Ghana Branch of UTAG",
  membership_note:
    "UTAG UG represents teaching and research staff at the University of Ghana and advocates for academic freedom and better conditions of service.",
};

const legacyFooterNote =
  "Internal resources are available through the secure member portal.";

const defaultFeatures: PublicFeatures = {
  "public-resources": true,
  "public-gallery": true,
};

function stringSetting(
  values: Record<string, unknown>,
  key: string,
  fallback: string,
) {
  const value = values[key];
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

export function phoneHref(phone: string) {
  return phone.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
}

export async function getPublicSite() {
  // The internal API is available to the running web service.
  await connection();
  const [settingsResult, featuresResult] = await Promise.all([
    publicApiResult<Record<string, Record<string, unknown>>>(
      "/api/v1/public/settings",
      {},
    ),
    publicApiResult<PublicFeatures>("/api/v1/public/features", defaultFeatures),
  ]);
  const contact = settingsResult.data["site.contact"] ?? {};
  const footer = settingsResult.data["site.footer"] ?? {};
  const footerDescription = stringSetting(footer, "membership_note", defaultFooter.membership_note);
  return {
    contact: {
      email: stringSetting(contact, "email", defaultContact.email),
      phone: stringSetting(contact, "phone", defaultContact.phone),
      address: stringSetting(contact, "address", defaultContact.address),
      office_hours: stringSetting(
        contact,
        "office_hours",
        defaultContact.office_hours,
      ),
    },
    footer: {
      copyright_name: formatUtagName(
        stringSetting(footer, "copyright_name", defaultFooter.copyright_name),
      ),
      membership_note:
        footerDescription === legacyFooterNote
          ? defaultFooter.membership_note
          : formatUtagName(footerDescription),
    },
    features: { ...defaultFeatures, ...featuresResult.data },
    unavailable: settingsResult.unavailable || featuresResult.unavailable,
  };
}
