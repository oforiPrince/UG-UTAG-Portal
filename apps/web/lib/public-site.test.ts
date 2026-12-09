import { afterEach, describe, expect, it, vi } from "vitest";

import { publicApiResult } from "./api";
import { getPublicSite, phoneHref } from "./public-site";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("./api", () => ({ publicApiResult: vi.fn() }));

afterEach(() => {
  vi.clearAllMocks();
});

describe("public site contact settings", () => {
  it("creates a callable international number from the displayed Ghana format", () => {
    expect(phoneHref("+233 (0) 24 427 7275")).toBe("+233244277275");
  });

  it("uses the official contact details when stored values are empty", async () => {
    vi.mocked(publicApiResult)
      .mockResolvedValueOnce({
        data: {
          "site.contact": {
            email: "",
            phone: "   ",
            address: "University of Ghana, Legon, Accra",
          },
        },
        unavailable: false,
      })
      .mockResolvedValueOnce({
        data: {
          "public-resources": true,
          "public-gallery": true,
        },
        unavailable: false,
      });

    const site = await getPublicSite();

    expect(site.contact.email).toBe("utagoffice@ug.edu.gh");
    expect(site.contact.phone).toBe("+233 (0) 24 427 7275");
  });

  it("trims configured contact details before displaying them", async () => {
    vi.mocked(publicApiResult)
      .mockResolvedValueOnce({
        data: {
          "site.contact": {
            email: " secretariat@example.edu.gh ",
            phone: " +233 20 000 0000 ",
          },
        },
        unavailable: false,
      })
      .mockResolvedValueOnce({
        data: {
          "public-resources": true,
          "public-gallery": true,
        },
        unavailable: false,
      });

    const site = await getPublicSite();

    expect(site.contact.email).toBe("secretariat@example.edu.gh");
    expect(site.contact.phone).toBe("+233 20 000 0000");
  });
});

describe("public footer description", () => {
  it.each([
    {
      saved: "Internal resources are available through the secure member portal.",
      expected:
        "UTAG UG represents teaching and research staff at the University of Ghana and advocates for academic freedom and better conditions of service.",
    },
    {
      saved: "Our branch promotes teaching and research.",
      expected: "Our branch promotes teaching and research.",
    },
    {
      saved: "The UG UTAG branch promotes academic freedom.",
      expected: "The UTAG UG branch promotes academic freedom.",
    },
  ])("displays an appropriate description for $saved", async ({ saved, expected }) => {
    vi.mocked(publicApiResult)
      .mockResolvedValueOnce({
        data: { "site.footer": { membership_note: saved } },
        unavailable: false,
      })
      .mockResolvedValueOnce({ data: {}, unavailable: false });

    const { footer } = await getPublicSite();

    expect(footer.membership_note).toBe(expected);
  });
});
