import { describe, expect, it } from "vitest";

import {
  compactDateLabel,
  display,
  displayChoice,
  displayTitleWithoutDuplicateSubtitle,
} from "../../lib/workspace-display";
import {
  workspaceDetailFields,
  workspaceRowFromMutationResult,
  workspaces,
} from "../../lib/workspaces";

describe("workspace display values", () => {
  it("formats compact list dates without a decorative separator", () => {
    expect(compactDateLabel("2026-08-02", "date")).toBe(
      new Date("2026-08-02").toLocaleDateString("en-GH", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    );
    expect(compactDateLabel("2026-08-02T15:30:00Z", "date")).not.toMatch(
      /\d{1,2}:\d{2}/,
    );
    expect(compactDateLabel("2026-08-02T15:30:00Z", "datetime")).toMatch(
      /\d{1,2}:\d{2}/,
    );
  });

  it("drops a subtitle that is already baked into the title", () => {
    expect(
      displayTitleWithoutDuplicateSubtitle(
        "Site footer · 30 days · Campus Bank Ghana",
        "Campus Bank Ghana",
      ),
    ).toBe("Site footer · 30 days");
    expect(
      displayTitleWithoutDuplicateSubtitle(
        "Campus Bank Ghana",
        "Campus Bank Ghana",
      ),
    ).toBe("Campus Bank Ghana");
  });

  it("turns controlled codes into readable labels", () => {
    expect(display("in_review", "status")).toBe("In review");
    expect(display("auth.session_revoked", "action")).toBe("Auth session revoked");
    expect(display("SENIOR LECTURER", "academic_rank")).toBe("Senior lecturer");
    expect(display("CBAS Rep", "position")).toBe("CBAS rep");
    expect(display(["member", "administrator"], "roles")).toBe(
      "Member, Administrator",
    );
  });

  it("uses readable names and preserves authored text and identifiers", () => {
    expect(display("DR. INUSAH ABDUL-NASIRU", "full_name")).toBe("Dr. Inusah Abdul-Nasiru");
    expect(display("J. O’NEILL", "actor_name")).toBe("J. O’Neill");
    expect(display("Dr. Ama McDonald", "contact_name")).toBe("Dr. Ama McDonald");
    expect(display("UTAG AGM 2026", "title")).toBe("UTAG AGM 2026");
    expect(display("AB-729", "staff_id")).toBe("AB-729");
  });

  it("never exposes empty structures or UUIDs as raw implementation values", () => {
    expect(display([], "audiences")).toBe("Not provided");
    expect(display({}, "rules")).toBe("Not provided");
    expect(display("[]", "citations")).toBe("Not provided");
    expect(display("f834720e-0df8-4d10-a286-cd082774ced2", "parent_id")).toBe(
      "Internal reference",
    );
  });

  it("formats common file and money values for people", () => {
    expect(display(1_572_864, "byte_size")).toBe("1.5 MB");
    expect(display("application/pdf", "content_type")).toBe("PDF document");
    expect(display(125, "price")).toMatch(/GH₵|GHS/);
  });

  it("turns permission codes into action labels", () => {
    expect(displayChoice("content.publish", "effective_permissions")).toBe(
      "Publish content",
    );
    expect(displayChoice("members.credentials", "role_permissions")).toBe(
      "Manage member credentials",
    );
  });

  it("uses staff-facing field labels and rich-text metadata in record details", () => {
    const executiveFields = workspaceDetailFields(workspaces.executives);
    const articleFields = workspaceDetailFields(workspaces.news);

    expect(executiveFields.get("biography_html")).toMatchObject({
      label: "Biography",
      type: "richtext",
    });
    expect(articleFields.get("content_html")).toMatchObject({
      label: "Article body",
      type: "richtext",
    });
  });

  it("accepts a saved API record for immediate detail refresh", () => {
    const saved = {
      id: "executive-1",
      full_name: "Dr. Ama Owusu",
      biography_html: "<p>Updated biography</p>",
    };

    expect(workspaceRowFromMutationResult(saved)).toBe(saved);
    expect(workspaceRowFromMutationResult(null)).toBeNull();
    expect(workspaceRowFromMutationResult([])).toBeNull();
  });
});
