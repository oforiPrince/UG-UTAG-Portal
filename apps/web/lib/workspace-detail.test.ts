import { describe, expect, it } from "vitest";

import {
  additionalDetailEntries,
  detailFieldValue,
  visibleDetailEntries,
  workspaceDetails,
} from "./workspace-detail";

describe("workspace detail field sets", () => {
  const eventRow = {
    title: "2026 UTAG FAMILY GET-TOGETHER",
    slug: "2026-utag-family-get-together",
    short_description: "",
    description_html: "",
    start_date: "2026-01-10",
    end_date: "2026-01-10",
    start_time: "10:30:00",
    end_time: "17:00:00",
    timezone: "Africa/Accra",
    event_type: "meeting",
    status: "completed",
    publication_status: "published",
    registration_url: "https://example.test/register",
    organizer: { name: "Events committee" },
    attachments: [{ filename: "programme.pdf" }],
    expected_participants: 0,
    online_link_configured: true,
    access_code_configured: false,
    online_link: "https://example.test/private-meeting",
    access_code: "meeting-code",
    registered: false,
  };

  it("hides empty and staff fields from member event details", () => {
    const entries = visibleDetailEntries(eventRow, workspaceDetails.events, [
      "dashboard.view",
    ]);
    const labels = entries.map((entry) => entry.field.label);
    expect(labels).toEqual(expect.arrayContaining([
      "When", "External registration", "Organizer", "Supporting files",
    ]));
    expect(labels).not.toContain("Slug");
    expect(labels).not.toContain("Summary");
    expect(labels).not.toContain("Description");
    expect(labels).not.toContain("Publication");
    expect(labels).not.toContain("Expected participants");
    expect(labels).not.toContain("Protected link configured");
    expect(labels).not.toContain("Protected code configured");
    expect(
      detailFieldValue(eventRow, workspaceDetails.events.fields[0]!),
    ).toContain("10:30 AM");
  });

  it("includes meaningful workflow fields without exposing implementation details", () => {
    const entries = visibleDetailEntries(eventRow, workspaceDetails.events, [
      "dashboard.view",
      "events.manage",
    ]);
    const fields = Object.fromEntries(entries.map(({ field, value }) => [field.key, value]));
    expect(fields).toMatchObject({
      publication_status: "published",
      expected_participants: 0,
      online_link_configured: "Yes",
      access_code_configured: "No",
    });
    expect(fields).not.toHaveProperty("slug");
    expect(fields).not.toHaveProperty("online_link");
    expect(fields).not.toHaveProperty("access_code");
  });

  it("returns only populated, permitted fields beyond the list", () => {
    const unit = {
      name: "School of Languages",
      parent_name: "College of Humanities",
      unit_type: "school",
      is_active: false,
      member_count: 0,
      code: "  ",
    };
    const listed = new Set(["name", "parent_name", "unit_type", "is_active"]);
    expect(additionalDetailEntries(unit, workspaceDetails.organization, [], listed)).toEqual([]);
    expect(additionalDetailEntries(unit, workspaceDetails.organization, ["organization.manage"], listed))
      .toEqual([{ field: { key: "member_count", label: "Members" }, value: 0 }]);
  });
});
