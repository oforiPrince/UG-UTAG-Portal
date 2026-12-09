import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WorkspaceClient } from "@/components/dashboard/workspace-client";
import { api } from "@/lib/api";
import { workspaces } from "@/lib/workspaces";

const { replaceRoute } = vi.hoisted(() => ({ replaceRoute: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceRoute, push: vi.fn() }),
  usePathname: () => "/dashboard/members",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return { ...actual, api: vi.fn() };
});

afterEach(cleanup);

function renderWorkspace(config = workspaces.members) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <WorkspaceClient config={config} />
    </QueryClientProvider>,
  );
}

describe("workspace list chrome", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, "", "/dashboard/members");
  });

  it("renders members as a dense table without a duplicate page intro", async () => {
    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/api/v1/auth/me") {
        return {
          id: "admin-1",
          permissions: ["members.view", "members.create", "members.export"],
        };
      }
      if (path === "/api/v1/public/capabilities") {
        return { email_delivery: false, sms_delivery: false };
      }
      return {
        items: [
          {
            id: "member-1",
            full_name: "Ama Owusu",
            email: "ama@example.com",
            academic_rank: "senior_lecturer",
            status: "active",
            roles: ["member"],
            school_name: "School of Engineering",
          },
        ],
        page: 1,
        total: 21,
        pages: 2,
      };
    }) as typeof api);

    renderWorkspace(workspaces.members);

    expect(
      await screen.findByRole("button", { name: "Create member" }),
    ).toBeTruthy();
    expect(screen.getByPlaceholderText("Search members")).toBeTruthy();
    expect(await screen.findByText("21 members on file")).toBeTruthy();
    expect(screen.getByRole("table", { name: "All members" })).toBeTruthy();
    expect(screen.getByText("ama@example.com")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Member" })).toBeTruthy();
    expect(within(screen.getByRole("columnheader", { name: "Member" }))
      .getByRole("button", { name: "Email" })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "Email" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Rank" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Status" })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "School" })).toBeNull();
    expect(screen.getByRole("button", { name: "View" }).className).toContain(
      "h-7",
    );
    expect(screen.getByRole("button", { name: "View" }).textContent).toBe("");
    expect(
      screen.getByRole("heading", { level: 1, name: "All members" }),
    ).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.queryByRole("heading", { name: "Ama Owusu" }),
    ).toBeNull();
    expect(
      screen.queryByText(/One account directory for members and administrators/),
    ).toBeNull();
  });

  it("restores personal columns while enforcing the signed-in account’s permissions", async () => {
    const user = { id: "table-operator", permissions: ["members.view", "members.credentials"] };
    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/api/v1/auth/me") return user;
      if (path === "/api/v1/public/capabilities") return {};
      return { items: [{ id: "member-1", full_name: "Ama Owusu", email_verified: true }] };
    }) as typeof api);
    const first = renderWorkspace();
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: "Columns" }));
    const picker = screen.getByRole("group", { name: "Visible columns" });
    expect(within(picker).queryByRole("checkbox", { name: /^Email$/ })).toBeNull();
    fireEvent.click(within(picker).getByRole("checkbox", { name: "Email verified" }));
    expect(await screen.findByRole("columnheader", { name: "Email verified" })).toBeTruthy();
    first.unmount();

    const second = renderWorkspace();
    expect(await screen.findByRole("columnheader", { name: "Email verified" })).toBeTruthy();
    second.unmount();
    user.permissions = ["members.view"];
    renderWorkspace();
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: "Columns" }));
    expect(screen.queryByRole("checkbox", { name: "Email verified" })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Email verified" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Member" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Unverified" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reset columns" }));
    expect(screen.getByRole("columnheader", { name: "Rank" })).toBeTruthy();
  });

  it("uses the organization catalog and combines server-backed member filters", async () => {
    const unitId = "dc973586-640d-4f2d-a91f-7f59ec3ed248";
    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/api/v1/auth/me") return { id: "filtered-operator", permissions: ["members.view"] };
      if (path === "/api/v1/public/capabilities") return {};
      if (path.startsWith("/api/v1/organization/units")) {
        return [{ id: unitId, name: "School of Social Sciences", unit_type: "school" }];
      }
      return { items: [{ id: "member-1", full_name: "Ama Owusu" }], page: 1, total: 1, pages: 1 };
    }) as typeof api);
    renderWorkspace();
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByLabelText(/^Organization unit,/));
    fireEvent.click(await screen.findByRole("checkbox", { name: "School of Social Sciences · School" }));
    fireEvent.click(screen.getByLabelText(/^Academic rank,/));
    fireEvent.click(screen.getByRole("checkbox", { name: "Senior lecturer" }));
    await waitFor(() => expect(vi.mocked(api).mock.calls.some(([path]) => {
      const params = new URL(path, "http://localhost").searchParams;
      return params.get("unit_id") === unitId && params.get("academic_rank") === "Senior Lecturer" && params.get("page") === "1";
    })).toBe(true));
  });

  it("numbers filtered server-paginated rows and updates the URL without route navigation", async () => {
    window.history.replaceState(null, "", "/dashboard/members?source=directory#table");
    const members = Array.from({ length: 36 }, (_, index) => ({
      id: `member-${index + 1}`,
      full_name: `Member ${index + 1}`,
      email: `member-${index + 1}@example.com`,
      status: index % 2 === 0 ? "active" : "suspended",
    }));

    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/api/v1/auth/me") {
        return { id: "admin-1", permissions: ["members.view"] };
      }
      if (path === "/api/v1/public/capabilities") {
        return { email_delivery: false, sms_delivery: false };
      }
      const params = new URLSearchParams(path.split("?")[1]);
      const status = params.get("status");
      const page = Number(params.get("page"));
      const pageSize = Number(params.get("page_size"));
      const offset = (page - 1) * pageSize;
      const results = members.filter(
        (member) => !status || member.status === status,
      );
      if (params.get("sort_dir") === "desc") {
        results.sort((a, b) => b.full_name.localeCompare(a.full_name));
      }
      return {
        items: results.slice(offset, offset + pageSize),
        page,
        page_size: pageSize,
        total: results.length,
        pages: Math.ceil(results.length / pageSize),
      };
    }) as typeof api);

    renderWorkspace(workspaces.members);

    const table = within(
      await screen.findByRole("table", { name: "All members" }),
    );
    expect(table.getAllByRole("columnheader")[0]).toBe(
      table.getByRole("columnheader", { name: "Row number" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByLabelText(/^Status,/));
    fireEvent.click(screen.getByRole("checkbox", { name: /^Active(?: \(\d+\))?$/i }));
    await screen.findByText("18 members matching current filters");
    fireEvent.click(screen.getByRole("button", { name: "Member" }));
    fireEvent.click(await screen.findByRole("button", { name: "Member" }));

    await waitFor(() => expect(screen.getAllByRole("row")[1].textContent).toContain("Member 9"));
    const sortedTable = within(screen.getByRole("table"));
    const sortedFirstRow = sortedTable.getAllByRole("row")[1];
    expect(sortedFirstRow.textContent).toContain("Member 9");
    expect(within(sortedFirstRow).getAllByRole("cell")[0].textContent).toBe("1");

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await screen.findByText("Page 2 of 2");
    await waitFor(() => expect(screen.getAllByRole("row")[1].textContent).toContain("Member 13"));
    const firstRow = screen.getAllByRole("row")[1];
    expect(firstRow.textContent).toContain("Member 13");
    expect(within(firstRow).getAllByRole("cell")[0].textContent).toBe("16");
    const url = new URL(window.location.href);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      page: "2",
      sort_by: "full_name",
      sort_dir: "desc",
      source: "directory",
      status: "active",
    });
    expect(url.hash).toBe("#table");

    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(new URLSearchParams(window.location.search).has("page")).toBe(false);
    expect(replaceRoute).not.toHaveBeenCalled();
  });

  it("numbers client-paginated rows after filtering and sorting", async () => {
    const campaigns = Array.from({ length: 20 }, (_, index) => ({
      id: `campaign-${index + 1}`,
      title: `Campaign ${String(index + 1).padStart(2, "0")}`,
      status: index < 18 ? "active" : "draft",
    }));

    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/api/v1/auth/me") {
        return { id: "admin-1", permissions: ["adverts.view"] };
      }
      if (path === "/api/v1/public/capabilities") {
        return { email_delivery: false, sms_delivery: false };
      }
      return { items: campaigns };
    }) as typeof api);

    renderWorkspace(workspaces.adverts);

    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByLabelText(/^Status,/));
    fireEvent.click(screen.getByRole("checkbox", { name: /^Active(?: \(\d+\))?$/i }));
    const sort = screen.getByRole("button", { name: "Campaign" });
    fireEvent.click(sort);
    fireEvent.click(sort);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    const [, ...rows] = screen.getAllByRole("row");
    expect(rows).toHaveLength(3);
    const rowCells = rows.map((row) => within(row).getAllByRole("cell"));
    expect(rowCells.map((cells) => cells[0].textContent)).toEqual([
      "16", "17", "18",
    ]);
    expect(rows.map((row) => within(row).getByRole("rowheader").textContent)).toEqual([
      "Campaign 03",
      "Campaign 02",
      "Campaign 01",
    ]);
  });

  it("renders executive appointments as a dense table without a duplicate page intro", async () => {
    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/api/v1/auth/me") {
        return {
          id: "admin-1",
          permissions: ["executives.manage", "members.export"],
        };
      }
      if (path === "/api/v1/public/capabilities") {
        return { email_delivery: false, sms_delivery: false };
      }
      return {
        items: [
          {
            id: "exec-1",
            full_name: "Kwame Mensah",
            position: "Chairperson",
            portfolio: "Leadership",
            term_number: 1,
            is_active: true,
          },
        ],
        page: 1,
        page_size: 15,
        total: 16,
        pages: 2,
      };
    }) as typeof api);

    renderWorkspace(workspaces.executives);

    expect(
      await screen.findByRole("button", { name: "Add appointment" }),
    ).toBeTruthy();
    expect(
      await screen.findByRole("table", { name: "Executive appointments" }),
    ).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Position" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Current" })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "Portfolio" })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Term" })).toBeNull();
    expect(screen.getByText("Chairperson")).toBeTruthy();
    expect(screen.getByText("Yes").className).toContain("workspace-table-chip");
    expect(screen.getByText("Yes").className).toContain("w-fit");
    expect(screen.getByRole("button", { name: "View" }).className).toContain(
      "h-7",
    );
    expect(screen.getByRole("button", { name: "View" }).textContent).toBe("");
    expect(screen.queryByRole("button", { name: "End appointment" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    expect(screen.getByRole("menuitem", { name: "End appointment" })).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 1, name: "Executive appointments" }),
    ).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.queryByRole("heading", { name: "Kwame Mensah" }),
    ).toBeNull();
    expect(
      screen.queryByText(/Current and past leadership terms/),
    ).toBeNull();
    expect(screen.getByText("16 executives on file")).toBeTruthy();
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Previous page" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.getByRole("button", { name: "Next page" }).hasAttribute("disabled")).toBe(
      false,
    );
  });

  it("renders advert campaigns as a dense data table", async () => {
    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/api/v1/auth/me") {
        return {
          id: "admin-1",
          permissions: ["adverts.manage", "adverts.view"],
        };
      }
      if (path === "/api/v1/public/capabilities") {
        return { email_delivery: false, sms_delivery: false };
      }
      return {
        items: [
          {
            id: "campaign-1",
            title: "Site footer · 30 days · Campus Bank Ghana",
            placement_name: "Site footer strip",
            fulfilment: "Paid · ready",
            advertiser_name: "Campus Bank Ghana",
            status: "active",
            starts_at: "2026-08-02T00:00:00Z",
            impressions: 101,
            clicks: 0,
          },
        ],
      };
    }) as typeof api);

    renderWorkspace(workspaces.adverts);

    expect(
      await screen.findByRole("button", { name: "New campaign" }),
    ).toBeTruthy();
    expect(await screen.findByRole("table")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Campaign" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Status" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Schedule" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Delivery" })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "Advertiser" })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Placement" })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Fulfilment" })).toBeNull();
    expect(
      screen.queryByRole("columnheader", { name: "Impressions" }),
    ).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Clicks" })).toBeNull();
    expect(screen.getByText("Site footer · 30 days")).toBeTruthy();
    expect(
      screen.queryByText("Site footer · 30 days · Campus Bank Ghana"),
    ).toBeNull();
    expect(screen.getByText("Campus Bank Ghana")).toBeTruthy();
    expect(screen.getByText("Paid · ready")).toBeTruthy();
    expect(screen.getByLabelText("101 impressions, 0 clicks")).toBeTruthy();
    expect(
      screen.queryByRole("heading", {
        name: "Site footer · 30 days",
      }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "View" }).className).toContain(
      "h-7",
    );
    expect(screen.queryByRole("button", { name: "Complete campaign" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    expect(
      screen.getByRole("menuitem", { name: "Complete campaign" }),
    ).toBeTruthy();
  });

  it("presents audit entries as a dense log table", async () => {
    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/api/v1/auth/me") {
        return { id: "admin-1", permissions: ["audit.view"] };
      }
      if (path === "/api/v1/public/capabilities") {
        return { email_delivery: false, sms_delivery: false };
      }
      return {
        items: [
          {
            id: "audit-1",
            actor_name: "Dr. Kwame Ofori",
            action: "chat.conversation.read",
            resource_type: "conversation",
            outcome: "success",
            created_at: "2026-09-03T20:00:00Z",
          },
          {
            id: "audit-2",
            actor_name: "Dr. Kwame Ofori",
            action: "notification.deleted",
            resource_type: "notification",
            outcome: "success",
            created_at: "2026-09-03T19:58:00Z",
            reason: "Duplicate notification",
          },
        ],
        page: 1,
        total: 2,
        pages: 1,
      };
    }) as typeof api);

    renderWorkspace(workspaces.audit);

    expect(await screen.findByRole("table")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Actor" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Action" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Time" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Outcome" })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "Subject" })).toBeNull();
    expect(await screen.findByText(/^chat conversation read$/i)).toBeTruthy();
    expect(screen.getByText("Conversation")).toBeTruthy();
    expect(screen.getAllByText("Success")[0]?.className).toContain("w-fit");
    expect(screen.getByPlaceholderText("Search audit entries")).toBeTruthy();
    const viewButtons = screen.getAllByRole("button", { name: "View" });
    expect(viewButtons).toHaveLength(1);
    expect(viewButtons[0]?.closest("tr")?.textContent).toMatch(/notification deleted/i);
    expect(
      screen.queryByRole("heading", { name: "Chat Conversation Read" }),
    ).toBeNull();
  });
});
