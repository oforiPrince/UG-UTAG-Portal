import { expect, test, type Page } from "@playwright/test";

import { organizationSettingsPath } from "../lib/dashboard-paths";
import { navigation } from "../lib/navigation";
import { workspacePresentations } from "../lib/workspace-presentation";
import { workspaces } from "../lib/workspaces";

// Keep service worker requests from bypassing the browser's API fixtures.
test.use({ serviceWorkers: "block" });

const base = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3100";
const date = "2026-12-04";
const instant = `${date}T09:00:00Z`;
const event = {
  id: "event-1",
  title: "Leadership forum",
  start_date: date,
  venue: "Great Hall",
  registrations: 2,
  registered: false,
};
const gallery = {
  id: "gallery-1",
  slug: "orientation",
  title: "Orientation gallery",
  description: "",
  status: "draft",
  updated_at: instant,
  created_at: instant,
  items: [],
};
const documentFixture = {
  id: "document-1",
  public_id: "UTAG-001",
  title: "Member circular",
  category: "internal",
  status: "published",
  files: [],
  audiences: [],
};
const member = {
  id: "qa-user",
  full_name: "Dashboard QA",
  email: "qa@example.test",
  profile_media_id: null,
  must_change_password: false,
  must_complete_executive_profile: false,
  roles: ["member"],
  permissions: ["dashboard.view", "documents.view", "chat.use"],
};
const administrator = {
  ...member,
  roles: ["administrator"],
  permissions: [
    ...member.permissions,
    "members.view",
    "settings.manage",
    "events.manage",
    "adverts.manage",
    "content.view",
    "content.publish",
    "content.edit",
    "notifications.manage",
    "polls.manage",
  ],
};

function notice(index: number) {
  return {
    id: `notice-${index}`,
    title: `QA notice ${index}`,
    category: "direct",
    priority: "normal",
    created_at: instant,
    read_at: null,
    deep_link: null,
    body: `<p>${"long_reference_".repeat(25)}</p>`,
  };
}

function list<T>(items: T[] = [], page = 1, pages = 1, total = items.length) {
  return { items, page, page_size: 30, total, pages };
}

type Reply = { status?: number; body: unknown };

async function signInFixture(page: Page) {
  await page.context().addCookies([
    {
      name: "utag_session",
      value: "isolated-dashboard-qa",
      url: base,
      httpOnly: true,
    },
  ]);
}

async function mockApi(
  page: Page,
  respond: (url: URL) => Reply | undefined = () => undefined,
  user = administrator,
) {
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const custom = respond(url);
    if (custom) {
      await route.fulfill({ status: custom.status, json: custom.body });
      return;
    }
    const fixtures: Record<string, unknown> = {
      "/api/v1/auth/me": user,
      "/api/v1/dashboard/overview": {
        generated_at: instant,
        metrics: [],
        pulse: [],
        upcoming_events: [event],
        recent_notifications: [],
        recent_activity: [],
        sections: [],
        executive_appointment: null,
      },
      "/api/v1/notifications/unread-count": { unread: 1 },
      "/api/v1/admin/integrations/status": {
        email_delivery: false,
        sms_delivery: false,
        google_drive: false,
      },
      "/api/v1/admin/integrations/email": {
        sender_email: "no-reply@example.test",
        sender_name: "UTAG UG Portal",
        relay_host: null,
        relay_port: 587,
        relay_ready: false,
        configured: false,
        test_recipient: user.email,
      },
      "/api/v1/events/event-1": event,
      "/api/v1/galleries/gallery-1": gallery,
      "/api/v1/documents/document-1": documentFixture,
      "/api/v1/organization/units": [],
      "/api/v1/chat/conversations": [],
      "/api/v1/chat/invites/qa-fixture": {
        conversation_title: "Member discussion",
        expires_at: "2027-01-01T00:00:00Z",
      },
      "/api/v1/moderation": [
        {
          id: event.id,
          kind: "event",
          title: event.title,
          status: "review",
          updated_at: instant,
        },
        {
          id: documentFixture.id,
          kind: "document",
          title: documentFixture.title,
          status: "review",
          updated_at: instant,
        },
      ],
    };
    await route.fulfill({
      json: Object.hasOwn(fixtures, url.pathname)
        ? fixtures[url.pathname]
        : list(),
    });
  });
}

test("leads with pending actions and groups polls awaiting a vote", async ({ page }) => {
  const now = Date.now();
  const awaiting = {
    id: "pending",
    title: "Routine member consultation",
    question: "Can you attend the meeting?",
    status: "open",
    can_vote: true,
    has_voted: false,
    closes_at: new Date(now + 3 * 86_400_000).toISOString(),
    server_now: new Date(now).toISOString(),
  };
  const recorded = { ...awaiting, id: "recorded", title: "Recorded ballot", has_voted: true, can_vote: false };
  await page.routeWebSocket("**/api/v1/realtime", () => {});
  await signInFixture(page);
  await mockApi(page, (url) => {
    if (url.pathname === "/api/v1/polls") {
      return { body: list(url.searchParams.has("awaiting_only") ? [awaiting] : [awaiting, recorded]) };
    }
    if (url.pathname === "/api/v1/dashboard/overview") {
      return {
        body: {
          generated_at: instant,
          metrics: [{ key: "unread", label: "Unread notices", value: 1 }],
          upcoming_events: [event],
          recent_notifications: [],
          recent_activity: [],
          sections: [],
        },
      };
    }
  }, member);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  const action = page.getByRole("link", { name: /Routine member consultation.*Vote now.*Closes/ });
  await expect(action).toBeVisible();
  const figures = page.getByRole("region", { name: "Key figures" });
  await expect(figures).toBeVisible();
  expect((await action.boundingBox())!.y).toBeLessThan((await figures.boundingBox())!.y);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /1 unread notification.*Open your inbox/ }))
    .toHaveAttribute("href", "/dashboard/notifications?view=unread");

  await page.getByRole("link", { name: "Browse polls" }).click();
  const pendingPolls = page.getByRole("region", { name: "Polls awaiting your vote" });
  await expect(pendingPolls.getByRole("link", { name: /Vote now/ })).toHaveAttribute("href", "/dashboard/polls/pending");
  await expect(page.getByRole("region", { name: "Other polls" }).getByText("Recorded ballot")).toBeVisible();
  await page.getByRole("button", { name: "Needs your vote" }).click();
  await expect(page).toHaveURL(/\/dashboard\/polls\?view=awaiting/);
  await expect(page.getByText("Recorded ballot")).toHaveCount(0);
});

test("organizes publishing, events and media around their useful row details", async ({ page }) => {
  const article = { id: "update-1", title: "Committee update", status: "published", excerpt: "Read the committee’s latest update.", published_at: instant };
  const upcoming = { ...event, start_time: "09:30:00", status: "upcoming", publication_status: "published", registration_required: true };
  const past = { ...event, id: "event-past", title: "Previous forum", start_date: "2026-11-08", status: "completed" };
  const asset = { id: "asset-1", original_filename: "Agenda.pdf", status: "ready", content_type: "application/pdf", is_private: true, created_at: instant };
  await page.routeWebSocket("**/api/v1/realtime", () => {});
  await signInFixture(page);
  await mockApi(page, (url) => {
    if (url.pathname === "/api/v1/content/articles") return { body: list([article]) };
    if (url.pathname === "/api/v1/content/announcements") return { body: list([{ ...article, title: "Member notice", priority: "high" }]) };
    if (url.pathname === "/api/v1/events") return { body: list([url.searchParams.get("period") === "past" ? past : upcoming]) };
    if (url.pathname === "/api/v1/media") return { body: list([asset]) };
  }, { ...administrator, permissions: [...administrator.permissions, "media.manage"] });
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/dashboard/news");
  const news = page.getByRole("article").filter({ hasText: article.title });
  await expect(news.getByRole("heading", { name: article.title })).toBeVisible();
  await expect(news.getByText(/Published.*Dec 2026/)).toBeVisible();
  await expect(news.getByText(article.excerpt)).toBeVisible();
  await page.goto("/dashboard/announcements");
  const announcement = page.getByRole("article").filter({ hasText: "Member notice" });
  await expect(announcement.getByText("High priority")).toBeVisible();

  await page.goto("/dashboard/events");
  const agenda = page.getByRole("article").filter({ hasText: upcoming.title });
  await expect(agenda.getByText(/9:30 AM GMT/)).toBeVisible();
  await expect(agenda.getByText(upcoming.venue)).toBeVisible();
  await expect(agenda.getByText("Registration required")).toBeVisible();
  await page.getByRole("group", { name: "Event dates" }).getByRole("button", { name: "Past" }).click();
  await expect(page.getByRole("heading", { name: past.title })).toBeVisible();

  await page.goto("/dashboard/media");
  const layout = page.getByRole("group", { name: "Media layout" });
  await expect(layout.getByRole("button", { name: "Grid" })).toHaveAttribute("aria-pressed", "true");
  await layout.getByRole("button", { name: "List" }).click();
  await expect(page).toHaveURL(/\/dashboard\/media\?view=list/);
  await expect(layout.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  const file = page.getByRole("article").filter({ hasText: asset.original_filename });
  await expect(file.getByText("Ready", { exact: true })).toBeVisible();
  await expect(file.getByText(/Uploaded.*Dec 2026/)).toBeVisible();
  await expect(file.getByText("Private", { exact: true })).toBeVisible();
  await page.reload();
  await expect(layout.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
});

test.describe("dashboard frame and workflow links", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("keeps dashboard loading announcements out of the visible page", async ({ page }) => {
    await signInFixture(page);
    await mockApi(page);
    let releaseSession!: () => void;
    const sessionGate = new Promise<void>((resolve) => { releaseSession = resolve; });
    let releaseRecords!: () => void;
    const recordsGate = new Promise<void>((resolve) => { releaseRecords = resolve; });
    await page.route("**/api/v1/auth/me", async (route) => {
      await sessionGate;
      await route.fulfill({ json: administrator });
    });
    await page.route((url) => url.pathname === "/api/v1/executives", async (route) => {
      await recordsGate;
      await route.fulfill({ json: list() });
    });

    await page.goto("/dashboard/executives", { waitUntil: "domcontentloaded" });
    try {
      await expect(page.getByText("Loading dashboard…", { exact: true })).toHaveClass("sr-only");
      await expect(page.locator(".dashboard-status-panel")).toHaveCount(0);
      releaseSession();

      await expect(page.getByRole("heading", { level: 1, name: workspaces.executives.title })).toBeVisible();
      await expect(page.locator("main [role=status]")).toHaveClass("sr-only");
      await expect(page.locator(".dashboard-status-panel")).toHaveCount(0);
      await expect(page.getByText("0 executives on file")).toHaveCount(0);
    } finally {
      releaseSession();
      releaseRecords();
    }
    await expect(page.getByText("0 executives on file")).toBeVisible();
  });

  for (const width of [320, 1470]) {
    test(`shows only useful details and keeps row actions separate at ${width}px`, async ({ page }) => {
      const unit = {
        id: "school-1",
        name: "School of Languages",
        unit_type: "school",
        parent_id: "college-1",
        parent_name: "College of Humanities",
        is_active: true,
      };
      const colleges = [
        { id: "college-1", name: "College of Humanities", unit_type: "college", is_active: true },
        { id: "college-2", name: "College of Education", unit_type: "college", is_active: true },
      ];
      const audit = {
        id: "audit-details",
        action: "feature_flag.updated",
        actor_name: "Fixture Auditor",
        resource_type: "feature_flag",
        created_at: instant,
        outcome: "success",
      };
      const reason = "Enabled the feature for the next member intake";
      const writes: string[] = [];
      page.on("request", (request) => {
        if (request.url().includes(`/api/v1/organization/units/${unit.id}`) && request.method() !== "GET") {
          writes.push(request.method());
        }
      });
      await signInFixture(page);
      await mockApi(page, (url) => {
        if (url.pathname === "/api/v1/organization/units") return { body: [unit, ...colleges] };
        if (url.pathname === "/api/v1/admin/audit") {
          return { body: list([
            { ...audit, reason, changes: { enabled: { from: false, to: true } } },
            { ...audit, id: "audit-no-details", actor_name: "Summary Auditor", reason: "  ", changes: {} },
          ]) };
        }
      }, {
        ...administrator,
        permissions: [...administrator.permissions, "audit.view", "organization.manage", "records.delete"],
      });

      await page.setViewportSize({ width, height: 780 });
      await page.goto(organizationSettingsPath);
      const row = page.getByRole("row", { name: /School of Languages/ });
      await expect(row.getByRole("button", { name: "View", exact: true })).toHaveCount(0);
      await row.getByText("School of Languages", { exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Unit details" })).toHaveCount(0);

      const actions = row.getByRole("button", { name: "More actions" });
      await actions.click();
      await page.getByRole("menuitem", { name: "Deactivate unit" }).click();
      const confirmation = page.getByRole("alertdialog", { name: "Deactivate unit" });
      await expect(confirmation).toHaveCSS("border-radius", "10px");
      await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
      await expect(page.getByRole("menu", { name: "Row actions", includeHidden: true })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(confirmation).toHaveCount(0);
      await expect(actions).toBeFocused();

      await actions.click();
      await page.getByRole("menuitem", { name: "Edit unit" }).click();
      const editor = page.getByRole("dialog", { name: "Edit unit" });
      await editor.getByRole("combobox", { name: "Parent unit" }).click();
      await editor.getByRole("option", { name: /College of Education/ }).click();
      await page.keyboard.press("Escape");
      const discard = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
      await discard.getByRole("button", { name: "Discard changes" }).click();
      await expect(editor).toHaveCount(0);
      await expect(page.getByRole("dialog", { name: "Unit details" })).toHaveCount(0);
      await expect(actions).toBeFocused();
      expect(writes).toEqual([]);

      await page.getByRole("link", { name: "Activity log", exact: true }).click();
      const auditRow = page.getByRole("row", { name: /Fixture Auditor/ });
      const view = auditRow.getByRole("button", { name: "View", exact: true });
      await view.click();
      const details = page.getByRole("dialog", { name: "Audit entry details" });
      await expect(details).toHaveCSS("border-radius", "10px");
      await expect(details.getByText(reason, { exact: true })).toBeVisible();
      await expect(details.getByText("Changes", { exact: true })).toBeVisible();
      await expect(details.getByText(audit.actor_name, { exact: true })).toHaveCount(0);
      await expect(details.getByText("Success", { exact: true })).toHaveCount(0);
      await expect(details.getByRole("button", { name: "Close details" })).toBeFocused();
      const footer = details.locator("footer");
      await expect(footer.getByRole("button")).toHaveText(["Close"]);
      await footer.getByRole("button", { name: "Close", exact: true }).click();
      await expect(view).toBeFocused();
      const summaryRow = page.getByRole("row", { name: /Summary Auditor/ });
      await expect(summaryRow.getByRole("button", { name: "View", exact: true })).toHaveCount(0);
    });
  }

  test("opens and closes the media library within a document action", async ({ page }) => {
    await signInFixture(page);
    await mockApi(page, undefined, {
      ...administrator,
      permissions: [...administrator.permissions, "documents.manage", "media.manage"],
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/dashboard/documents/${documentFixture.id}`);
    const actions = page.getByRole("button", { name: "Actions", exact: true });
    await actions.click();
    await page.getByRole("menuitem", { name: "Add file version" }).click();
    const editor = page.getByRole("dialog", { name: "Add file version" });
    const browse = editor.getByRole("button", { name: /Browse media/ });
    await browse.click();
    const library = page.getByRole("dialog", { name: "Media library" });
    await expect(library).toHaveCSS("border-radius", "0px");
    const mediaSearch = library.getByRole("searchbox", { name: "Search media" });
    await expect(mediaSearch).toBeVisible();
    const idleShadow = await mediaSearch.evaluate((element) => getComputedStyle(element).boxShadow);
    await mediaSearch.focus();
    await expect(mediaSearch).toHaveCSS("outline-style", "none");
    await expect(mediaSearch).toHaveCSS("box-shadow", idleShadow);
    await page.keyboard.press("Escape");
    await expect(library).toHaveCount(0);
    await expect(browse).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(editor).toHaveCount(0);
    await expect(actions).toBeFocused();
  });

  test("chooses a member portrait from a responsive media drawer", async ({ page }) => {
    const portrait = {
      id: "portrait-1",
      original_filename: "Campus portrait.jpg",
      content_type: "image/jpeg",
      byte_size: 10240,
      status: "ready",
      is_private: false,
      alt_text: "A campus portrait",
    };
    await signInFixture(page);
    await mockApi(page, (url) => {
      if (url.pathname === "/api/v1/media") {
        expect(url.searchParams.get("status")).toBe("ready");
        expect(url.searchParams.get("kind")).toBe("image");
        expect(url.searchParams.get("is_private")).toBe("false");
        return { body: list(url.searchParams.get("q") === "missing" ? [] : [portrait]) };
      }
      if (url.pathname === `/api/v1/media/${portrait.id}`) return { body: portrait };
    }, {
      ...administrator,
      permissions: [...administrator.permissions, "members.create", "media.manage"],
    });
    await page.route(`**/api/v1/media/${portrait.id}/content?v=w480`, (route) =>
      route.fulfill({ path: "public/brand/hero-leadership.jpg", contentType: "image/jpeg" }),
    );
    await page.setViewportSize({ width: 1470, height: 900 });
    await page.goto("/dashboard/members/new");
    const names = page.getByRole("textbox", { name: "Other names" });
    const surname = page.getByRole("textbox", { name: "Surname" });
    await expect(names).toBeVisible();
    expect((await names.boundingBox())!.y).toBeCloseTo((await surname.boundingBox())!.y);
    const browse = page.getByRole("button", { name: /Browse media/ });
    await browse.click();
    const drawer = page.getByRole("dialog", { name: "Media library" });
    await expect(drawer.getByRole("button", { name: "Close media library" })).toBeFocused();
    const bounds = (await drawer.boundingBox())!;
    expect(bounds.width).toBeLessThan(1470);
    expect(bounds.x + bounds.width).toBeCloseTo(1470);
    const card = drawer.getByRole("button", { name: /Campus portrait\.jpg/ });
    await expect(card.locator("img")).toHaveJSProperty("complete", true);
    expect(await card.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(drawer.getByRole("button", { name: "Use selected" })).toBeDisabled();
    await card.click();
    await expect(card).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(browse).toBeFocused();

    await page.setViewportSize({ width: 320, height: 640 });
    await browse.click();
    const phoneBounds = (await drawer.boundingBox())!;
    expect(phoneBounds.x).toBeCloseTo(0);
    expect(phoneBounds.width).toBeCloseTo(320);
    const search = drawer.getByRole("searchbox", { name: "Search media" });
    await search.fill("missing");
    await expect(drawer.getByText("No matching media")).toBeVisible();
    await search.fill("Campus");
    await search.press("Enter");
    await expect(card).toHaveAttribute("aria-pressed", "false");
    await card.click();
    await drawer.getByRole("button", { name: "Use selected" }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole("button", { name: `Remove ${portrait.original_filename}` })).toBeVisible();
    expect((await names.boundingBox())!.y).toBeLessThan((await surname.boundingBox())!.y);
    await expect(page.getByRole("heading", { name: "Identity", level: 2 })).toBeVisible();
  });

  test("keeps gallery media selected across library pages", async ({ page }) => {
    const images = ["Library exterior.jpg", "Library entrance.jpg"].map((original_filename, index) => ({
      id: `gallery-image-${index + 1}`,
      original_filename,
      content_type: "image/jpeg",
      byte_size: 10240,
      status: "ready",
      is_private: false,
      alt_text: null,
    }));
    await signInFixture(page);
    await mockApi(page, (url) => {
      if (url.pathname === "/api/v1/media") {
        const page = Number(url.searchParams.get("page"));
        return { body: list([images[page - 1]], page, 2, 2) };
      }
      const image = images.find(({ id }) => url.pathname === `/api/v1/media/${id}`);
      if (image) return { body: image };
    }, { ...administrator, permissions: [...administrator.permissions, "media.manage"] });
    await page.route("**/api/v1/media/gallery-image-*/content?v=w480", (route) =>
      route.fulfill({ path: "public/brand/campus-main.jpg", contentType: "image/jpeg" }),
    );
    await page.goto("/dashboard/galleries/new");
    await page.getByRole("textbox", { name: "Title" }).fill("Library tour");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: /Browse media/ }).click();
    const drawer = page.getByRole("dialog", { name: "Media library" });
    await drawer.getByRole("button", { name: /Library exterior\.jpg/ }).click();
    await drawer.getByRole("button", { name: "Next page" }).click();
    await drawer.getByRole("button", { name: /Library entrance\.jpg/ }).click();
    await drawer.getByRole("button", { name: "Previous page" }).click();
    await expect(drawer.getByRole("button", { name: /Library exterior\.jpg/ })).toHaveAttribute("aria-pressed", "true");
    await drawer.getByRole("button", { name: "Use 2 files" }).click();
    for (const image of images) {
      await expect(page.getByRole("button", { name: `Remove ${image.original_filename}` })).toBeVisible();
    }
    await expect(page.getByRole("checkbox", { name: "Allow public download" })).toHaveCount(2);
  });

  test("keeps every dashboard section inside the viewport", async ({ page }) => {
    test.setTimeout(90_000);
    await signInFixture(page);
    await mockApi(page, undefined, {
      ...administrator,
      permissions: [
        ...new Set([
          ...administrator.permissions,
          ...navigation.map(({ permission }) => permission),
          "audit.view",
        ]),
      ],
    });

    const routes = [
      ...navigation.map(({ href }) => href),
      "/dashboard/adverts?tab=clients",
      "/dashboard/adverts?tab=placements",
      "/dashboard/adverts?tab=plans",
      "/dashboard/adverts?tab=orders",
      "/dashboard/moderation",
      "/dashboard/settings/system",
      "/dashboard/settings/activity-log",
      "/dashboard/settings/carousel",
    ];

    for (const href of routes) {
      await page.goto(href);
      const heading = page.locator(".dashboard-main").getByRole("heading", { level: 1 });
      await expect(heading, href).toBeVisible();
      for (const width of [320, 390, 820, 1024, 1470]) {
        await page.setViewportSize({ width, height: 844 });
        const layout = await heading.evaluate((element) => {
          const main = element.closest("main")!;
          const { paddingLeft, paddingRight } = getComputedStyle(main);
          const bounds = main.getBoundingClientRect();
          const title = element.getBoundingClientRect();
          const headingRow = document.querySelector("header.sticky .dashboard-frame")!;
          return {
            pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
            mainOverflow: main.scrollWidth - main.clientWidth,
            leftTitleOverflow: bounds.left + parseFloat(paddingLeft) - title.left,
            rightTitleOverflow: title.right - bounds.right + parseFloat(paddingRight),
            headerOverlap: headingRow.firstElementChild!.getBoundingClientRect().right -
              headingRow.lastElementChild!.getBoundingClientRect().left,
          };
        });
        for (const [name, overflow] of Object.entries(layout)) {
          expect(overflow, `${href} at ${width}px: ${name}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  test("keeps every create form inside both dashboard gutters", async ({ page }) => {
    test.setTimeout(90_000);
    const routes = Object.entries(workspacePresentations).flatMap(([key, presentation]) => {
      const create = workspaces[key]?.create;
      return presentation.createHref && create
        ? [{ href: presentation.createHref, heading: create.label, permission: create.permission }]
        : [];
    });
    routes.push({
      href: "/dashboard/polls/new",
      heading: "Create a poll",
      permission: "polls.manage",
    });

    await signInFixture(page);
    await mockApi(page, undefined, {
      ...administrator,
      permissions: [
        ...new Set([...administrator.permissions, ...routes.map(({ permission }) => permission)]),
      ],
    });
    await page.emulateMedia({ colorScheme: "dark" });

    for (const { href, heading } of routes) {
      await page.goto(href);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      const form = page.locator("main form");
      await expect(form).toBeVisible();
      if (href === "/dashboard/members/new") {
        await expect(form).toHaveCSS("border-radius", "8px");
        await expect(form.getByRole("textbox", { name: /Other names/i })).toHaveCSS("border-radius", "6px");
      }

      for (const width of [320, 390, 820, 1024, 1470, 2560]) {
        await page.setViewportSize({ width, height: 900 });
        const layout = await form.evaluate((element) => {
          const main = element.closest("main")!;
          const { left, right } = main.getBoundingClientRect();
          const { paddingLeft, paddingRight } = getComputedStyle(main);
          const formBounds = element.getBoundingClientRect();
          const progress = main.querySelector(".workspace-stepper");
          const contentBounds = element.querySelector(".dashboard-form-content")?.getBoundingClientRect();
          const footer = element.querySelector("footer")!;
          const footerBounds = footer.getBoundingClientRect();
          const lastField = footer.previousElementSibling!.getBoundingClientRect();
          return {
            leftGap: formBounds.left - left - parseFloat(paddingLeft),
            rightGap: right - parseFloat(paddingRight) - formBounds.right,
            formOverflow: element.scrollWidth - element.clientWidth,
            progressOverflow: progress ? progress.scrollWidth - progress.clientWidth : 0,
            pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
            contentLeftGap: contentBounds ? contentBounds.left - formBounds.left : 0,
            contentRightGap: contentBounds ? formBounds.right - contentBounds.right : 0,
            fieldOverlap: lastField.bottom - footerBounds.top,
          };
        });
        const context = `${href} at ${width}px`;
        expect(layout.leftGap, context).toBeCloseTo(0);
        expect(layout.rightGap, context).toBeCloseTo(0);
        expect(layout.formOverflow, context).toBeLessThanOrEqual(1);
        expect(layout.progressOverflow, context).toBeLessThanOrEqual(1);
        expect(layout.pageOverflow, context).toBeLessThanOrEqual(1);
        expect(layout.contentLeftGap, context).toBeLessThanOrEqual(1);
        expect(layout.contentRightGap, context).toBeLessThanOrEqual(1);
        expect(layout.fieldOverlap, context).toBeLessThanOrEqual(1);

        if (width <= 390) {
          await page.evaluate(() => window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: "instant",
          }));
          const nav = page.locator("[data-dashboard-bottom-nav]");
          const footer = form.locator("footer");
          const [navBounds, footerBounds] = await Promise.all([nav.boundingBox(), footer.boundingBox()]);
          expect(footerBounds!.y + footerBounds!.height, context).toBeLessThan(navBounds!.y);
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        }
      }
    }
  });

  test("keeps creation dialogs usable without clipping their actions", async ({ page }) => {
    await signInFixture(page);
    await mockApi(page, undefined, {
      ...administrator,
      permissions: [...administrator.permissions, "organization.manage"],
    });

    for (const [href, label] of [
      [organizationSettingsPath, "Add unit"],
      ["/dashboard/adverts?tab=clients", "New client"],
      ["/dashboard/adverts?tab=placements", "New placement"],
      ["/dashboard/adverts?tab=plans", "New plan"],
    ]) {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto(href);
      await page.getByRole("button", { name: label, exact: true }).click();
      const dialog = page.getByRole("dialog", { name: label });
      await expect(dialog).toBeVisible();
      const actions = dialog.locator("form > footer");

      for (const width of [320, 390, 820, 1470]) {
        await page.setViewportSize({ width, height: width < 640 ? 568 : 844 });
        const context = `${label} at ${width}px`;
        const layout = await dialog.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          const form = element.querySelector("form")!;
          return {
            left: bounds.left,
            right: bounds.right,
            top: bounds.top,
            bottom: bounds.bottom,
            height: window.innerHeight,
            overflow: form.scrollWidth - form.clientWidth,
          };
        });
        expect(layout.left, context).toBeGreaterThanOrEqual(0);
        expect(layout.right, context).toBeLessThanOrEqual(width);
        expect(layout.top, context).toBeGreaterThanOrEqual(0);
        expect(layout.bottom, context).toBeLessThanOrEqual(layout.height);
        expect(layout.overflow, context).toBeLessThanOrEqual(1);
        await actions.getByRole("button", { name: label, exact: true }).click({ trial: true });
      }
    }
  });

  test("aligns list, detail and form pages at every dashboard breakpoint", async ({
    page,
  }) => {
    await signInFixture(page);
    await mockApi(page);
    for (const [path, name, root] of [
      ["/dashboard", "Overview", "main > div"],
      ["/dashboard/members", "All members", "main > div"],
      ["/dashboard/galleries/gallery-1", gallery.title, "main > div"],
      ["/dashboard/events/event-1", event.title, "main > div"],
      ["/dashboard/polls/new", "Create a poll", "main .poll-workspace > div"],
      ["/dashboard/documents/document-1", documentFixture.title, "main > div"],
    ]) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { level: 1, name, exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }),
      ).toHaveCount(0);

      for (const width of [320, 390, 820, 1024, 1920, 2560]) {
        await page.setViewportSize({ width, height: 900 });
        const dimensions = await page
          .locator(root)
          .first()
          .evaluate((element) => {
            const main = document.querySelector("main")!;
            const gutter = Number.parseFloat(
              getComputedStyle(main).paddingLeft,
            );
            return {
              left: element.getBoundingClientRect().left,
              right: element.getBoundingClientRect().right,
              edge: main.getBoundingClientRect().left + gutter,
              end: main.getBoundingClientRect().right - gutter,
              header: document
                .querySelector("header.sticky .dashboard-frame")!
                .getBoundingClientRect().left,
              gutter,
              bottom: Number.parseFloat(getComputedStyle(main).paddingBottom),
              scroll: document.documentElement.scrollWidth,
              overflow: element.scrollWidth - element.clientWidth,
            };
          });
        const context = `${path} at ${width}px`;
        expect(dimensions.gutter, context).toBe(
          width < 640 ? 16 : width < 1024 ? 24 : 32,
        );
        expect(dimensions.left, context).toBeCloseTo(dimensions.edge);
        expect(dimensions.right, context).toBeCloseTo(dimensions.end);
        expect(dimensions.header + dimensions.gutter, context).toBeCloseTo(
          dimensions.edge,
        );
        expect(dimensions.bottom, context).toBe(width < 1024 ? 112 : 32);
        expect(dimensions.scroll, context).toBeLessThanOrEqual(width);
        expect(dimensions.overflow, context).toBeLessThanOrEqual(1);
      }
    }
  });

  test("opens individual records and retains filtered list destinations", async ({
    page,
  }) => {
    await signInFixture(page);
    await mockApi(page);
    await page.goto("/dashboard");
    const upcoming = page.getByRole("link", {
      name: /04 Dec Leadership forum/i,
    });
    await expect(upcoming).toHaveAttribute("href", "/dashboard/events/event-1");
    await upcoming.click();
    await expect(
      page.getByRole("heading", { level: 1, name: event.title }),
    ).toBeVisible();

    const galleryList =
      "/dashboard/galleries?q=orientation&status=draft&sort_by=title&sort_dir=asc&page=2";
    const galleryQuery = new URLSearchParams({ returnTo: galleryList });
    await page.goto(`/dashboard/galleries/gallery-1?${galleryQuery}`);
    await expect(
      page.getByRole("link", { name: "Back to galleries" }),
    ).toHaveAttribute("href", galleryList);
    await page.getByRole("link", { name: "Edit gallery" }).first().click();
    await page.getByRole("button", { name: "Back to gallery" }).click();
    await page.getByRole("link", { name: "Back to galleries" }).click();
    await expect(
      page.getByRole("textbox", { name: "Search galleries" }),
    ).toHaveValue("orientation");
    expect(new URL(page.url()).searchParams.get("page")).toBe("2");

    const documentList = "/dashboard/documents?q=circular&page=2";
    await page.goto(
      `/dashboard/documents/document-1/preview?${new URLSearchParams({ returnTo: documentList })}`,
    );
    const documentPreview = page.getByRole("dialog", {
      name: "Publishing preview",
    });
    await expect(
      documentPreview.getByRole("heading", { name: documentFixture.title }),
    ).toBeVisible();
    await documentPreview.getByRole("link", { name: "View details" }).click();
    await expect(page.getByRole("region", { name: "Files and version" })
      .getByText("No files are attached.", { exact: true })).toBeVisible();
    await expect(documentPreview).toHaveCount(0);
    await page.getByRole("link", { name: "Back to Documents", exact: true }).click();
    await expect(page).toHaveURL(`${base}${documentList}`);

    await page.goto("/dashboard/moderation");
    await expect(
      page
        .getByRole("group", { name: "Filter by status" })
        .getByRole("button", { name: /Needs review/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("article").filter({ hasText: event.title })
      .getByRole("button", { name: "Preview", exact: true }).click();
    await expect(
      page.getByRole("link", { name: "Edit", exact: true }),
    ).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: "Edit", exact: true }),
    ).toHaveAttribute("href", "/dashboard/events/event-1/edit");
  });
});

test("offers Profile and Log out from the desktop and mobile avatars", async ({ page }) => {
  await page.routeWebSocket("**/api/v1/realtime", () => {});
  await signInFixture(page);
  await mockApi(page, undefined, member);
  await page.route("**/api/v1/auth/logout", async (route) => {
    expect(route.request().method()).toBe("POST");
    await route.fulfill({ json: { message: "Signed out" } });
  });
  await page.setViewportSize({ width: 1470, height: 844 });
  await page.goto("/dashboard");

  const avatar = page.getByRole("button", { name: "Account menu" });
  const menu = page.getByRole("menu", { name: "Account", exact: true });
  await avatar.focus();
  await page.keyboard.press("Enter");
  const profile = menu.getByRole("menuitem", { name: "Profile" });
  const logout = menu.getByRole("menuitem", { name: "Log out", exact: true });
  await expect(profile).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(logout).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(avatar).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${base}/dashboard/profile`);
  await expect(menu).toBeHidden();

  await page.setViewportSize({ width: 320, height: 844 });
  await avatar.click();
  const bounds = (await menu.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
  await page.locator("main").click({ position: { x: 24, y: 8 } });
  await expect(menu).toBeHidden();
  await avatar.click();
  await logout.click();
  await expect(page).toHaveURL(`${base}/login`);
});

test("keeps keyboard focus in mobile navigation and page search", async ({
  page,
}) => {
  await signInFixture(page);
  await mockApi(page, undefined, member);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");

  const menuTrigger = page.getByRole("button", { name: "Open navigation" });
  await menuTrigger.click();
  const dialog = page.getByRole("dialog", {
    name: "Dashboard navigation menu",
  });
  await expect(
    dialog.getByRole("button", { name: "Close navigation" }),
  ).toBeFocused();
  await expect(dialog.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    dialog.getByRole("link", { name: "Members", exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Sign out" }).focus();
  await page.keyboard.press("Tab");
  await expect(dialog.locator("a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(menuTrigger).toBeFocused();

  const searchTrigger = page.getByRole("button", {
    name: "Search pages",
    exact: true,
  });
  await searchTrigger.click();
  const searchDialog = page.getByRole("dialog", { name: "Page search" });
  const input = searchDialog.getByRole("textbox", { name: "Search pages" });
  await expect(input).toBeFocused();
  await expect(input).toHaveCSS("outline-style", "none");
  await input.fill("not a dashboard page");
  await expect(searchDialog.getByRole("status")).toHaveText(
    "No pages match your search.",
  );
  await page.keyboard.press("Shift+Tab");
  await expect(
    searchDialog.getByRole("button", { name: "Close page search" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(input).toBeFocused();
  await expect(input).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Escape");
  await expect(searchTrigger).toBeFocused();
});

test("keeps search bars free of colored focus borders on mobile and desktop", async ({ page }) => {
  await signInFixture(page);
  await mockApi(page);

  for (const [path, name] of [
    ["/dashboard/members", "Search members"],
    ["/dashboard/polls", "Search polls"],
    ["/dashboard/chat", "Find a conversation"],
  ]) {
    await page.goto(path);
    const input = page.getByRole("textbox", { name, exact: true });
    const search = input.locator("..");
    for (const width of [390, 1470]) {
      await page.setViewportSize({ width, height: 844 });
      await input.blur();
      const idle = await search.evaluate((element) => {
        const style = getComputedStyle(element);
        return { border: style.borderColor, shadow: style.boxShadow };
      });
      await input.focus();
      await expect(input).toBeFocused();
      await expect(input).toHaveCSS("outline-style", "none");
      await expect(search).toHaveCSS("border-color", idle.border);
      await expect(search).toHaveCSS("box-shadow", idle.shadow);
    }
  }
});

test("opens the Activity log from Settings for users with only audit access", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1470, height: 923 });
  const entry = {
    id: "audit-fixture",
    action: "feature_flag.updated",
    actor_name: "Fixture Auditor",
    resource_type: "feature_flag",
    created_at: instant,
    outcome: "success",
  };
  let restrictedRequests = 0;
  await signInFixture(page);
  await mockApi(
    page,
    (url) => {
      if (url.pathname === "/api/v1/admin/audit") return { body: list([entry]) };
      if (url.pathname === "/api/v1/dashboard/overview") {
        return { body: {
          metrics: [], pulse: [], upcoming_events: [], recent_notifications: [],
          recent_activity: [entry], sections: ["activity"], executive_appointment: null,
        } };
      }
      if (["/api/v1/admin/settings", "/api/v1/admin/feature-flags", "/api/v1/admin/integrations/status"]
        .includes(url.pathname)) {
        restrictedRequests += 1;
        return { status: 403, body: {} };
      }
    },
    { ...member, permissions: [...member.permissions, "audit.view"] },
  );
  await page.goto("/dashboard");

  const activityPath = "/dashboard/settings/activity-log";
  const sidebar = page.getByRole("navigation", { name: "Dashboard sections" });
  await expect(sidebar.getByRole("link", { name: /^(Audit|Activity log)$/ })).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: "Activity log" }))
    .toHaveAttribute("href", activityPath);
  await sidebar.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(`${base}${activityPath}`);
  const settingsSections = page.getByRole("navigation", { name: "Settings sections" });
  await expect(settingsSections.getByRole("link")).toHaveText(["Activity log"]);
  await expect(page.getByText(entry.actor_name).first()).toBeVisible();
  const actionsHeading = page.getByRole("table", { name: "Activity log" })
    .getByRole("columnheader", { name: "Actions", exact: true });
  await expect(actionsHeading).toBeVisible();
  await expect.poll(() => actionsHeading.evaluate((heading) => {
    const text = heading.ownerDocument.createRange();
    text.selectNodeContents(heading);
    return text.getClientRects().length;
  })).toBe(1);

  await page.goto("/dashboard/settings/system");
  await expect(page.getByRole("status")).toHaveText("You need permission to view this section.");
  expect(restrictedRequests).toBe(0);

  await page.goto("/dashboard/audit?q=fixture");
  await expect(page).toHaveURL(`${base}${activityPath}?q=fixture`);
  await expect(page.getByRole("textbox", { name: "Search audit entries" })).toHaveValue("fixture");
});

for (const permission of ["members.view", "organization.manage"] as const) {
  test(`finds Organization in Settings with ${permission} alone`, async ({ page }) => {
    await page.setViewportSize({ width: 1470, height: 900 });
    await signInFixture(page);
    await mockApi(page, undefined, { ...member, permissions: [...member.permissions, permission] });
    await page.goto("/dashboard/organization?q=college");
    await expect(page).toHaveURL(`${base}${organizationSettingsPath}?q=college`);
    await expect(page.getByRole("heading", { name: "Organization", exact: true })).toBeVisible();
    const sections = page.getByRole("navigation", { name: "Settings sections" });
    await expect(sections.getByRole("link")).toHaveText(["Organization"]);
    const sidebar = page.getByRole("navigation", { name: "Dashboard sections" });
    await expect(sidebar.getByRole("link", { name: "Organization", exact: true })).toHaveCount(0);
    const settings = sidebar.getByRole("link", { name: "Settings", exact: true });
    await expect(settings).toHaveAttribute("aria-current", "location");
    await settings.click();
    await expect(page).toHaveURL(`${base}${organizationSettingsPath}`);
    await expect(page.getByRole("button", { name: "Add unit", exact: true })).toHaveCount(
      permission === "organization.manage" ? 1 : 0,
    );

    await page.getByRole("button", { name: "Search pages" }).click();
    const search = page.getByRole("dialog", { name: "Page search" });
    await search.getByRole("textbox", { name: "Search pages" }).fill("organization");
    await expect(search.getByRole("link", { name: /Organization/ })).toHaveAttribute("href", organizationSettingsPath);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("navigation", { name: "Dashboard navigation", exact: true })
      .getByRole("button", { name: "More" })).toHaveAttribute("aria-current", "location");
  });
}

test("requires audit permission for the Activity log even with Settings access", async ({
  page,
}) => {
  await signInFixture(page);
  let auditRequests = 0;
  await mockApi(
    page,
    (url) => {
      if (url.pathname !== "/api/v1/admin/audit") return undefined;
      auditRequests += 1;
      return { status: 403, body: {} };
    },
    { ...member, permissions: [...member.permissions, "settings.manage"] },
  );
  await page.goto("/dashboard/settings");
  const settingsSections = page.getByRole("navigation", { name: "Settings sections" });
  await expect(settingsSections.getByRole("link")).toHaveText([
    "Portal settings",
    "System configuration",
  ]);

  await page.goto("/dashboard/settings/activity-log");
  await expect(page.getByRole("status")).toHaveText("You need permission to view this section.");
  expect(auditRequests).toBe(0);
});

test("opens carousel slides from Portal settings and preserves list context", async ({ page }) => {
  const slide = {
    id: "3f8b4d35-aeea-425d-8772-9bd2b86b98ba",
    title: "Autumn update",
    description: "Association news from the homepage.",
    is_published: true,
    order: 0,
  };
  await signInFixture(page);
  await mockApi(page, (url) => {
    if (url.pathname === "/api/v1/admin/settings") {
      return { body: [{ key: "site.carousel", value: { slides: [slide] }, is_public: true }] };
    }
    if (url.pathname === "/api/v1/admin/carousel") return { body: [slide] };
    if (url.pathname === `/api/v1/admin/carousel/${slide.id}`) return { body: slide };
  });
  await page.goto("/dashboard/settings");

  const sidebar = page.getByRole("navigation", { name: "Dashboard sections" });
  await expect(sidebar.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Homepage carousel" })).toHaveCount(0);
  await page.getByRole("link", { name: "Homepage carousel", exact: true }).click();
  const listPath = "/dashboard/settings/carousel";
  await expect(page).toHaveURL(`${base}${listPath}`);
  await expect(page.getByRole("link", { name: "Portal settings", exact: true }))
    .toHaveAttribute("aria-current", "location");

  const search = page.getByRole("textbox", { name: "Search slides" });
  const filteredList = `${listPath}?q=Autumn`;
  await search.fill("Autumn");
  await expect(page).toHaveURL(`${base}${filteredList}`);
  await page.getByRole("button", { name: "New slide", exact: true }).click();
  await expect(page.getByRole("heading", { name: "New slide", exact: true })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`${listPath}/new`);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page).toHaveURL(`${base}${filteredList}`);

  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(page.getByRole("heading", { name: slide.title, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit slide", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit slide", exact: true })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`${listPath}/${slide.id}/edit`);
  await page.getByRole("button", { name: "Back to details", exact: true }).click();
  await expect(page.getByRole("link", { name: "Back to Homepage carousel" }))
    .toHaveAttribute("href", filteredList);

  await page.goto(`/dashboard/carousel/${slide.id}/edit`);
  await expect(page).toHaveURL(`${base}${listPath}/${slide.id}/edit`);
  await page.goto("/dashboard/carousel?q=Autumn");
  await expect(search).toHaveValue("Autumn");
  await expect(page).toHaveURL(`${base}${filteredList}`);
});

test("shows configuration status for email, SMS, and Google Drive", async ({
  page,
}) => {
  await signInFixture(page);
  let statusAvailable = false;
  await mockApi(page, (url) => {
    if (url.pathname !== "/api/v1/admin/integrations/status") return undefined;
    return statusAvailable
      ? { body: { email_delivery: true, sms_delivery: false, google_drive: true } }
      : { status: 503, body: { error: { message: "Unavailable" } } };
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/settings/system");

  const integrations = page.getByRole("region", { name: "Integration status" });
  await expect(integrations.getByRole("status")).toHaveText(
    "Integration status could not be loaded.",
  );
  statusAvailable = true;
  await integrations.getByRole("button", { name: "Try again" }).click();
  for (const [integration, status] of [
    ["Email", "Configured"],
    ["SMS", "Not configured"],
    ["Google Drive", "Configured"],
  ]) {
    const row = integrations.getByText(integration, { exact: true }).locator("..");
    await expect(row.getByText(status, { exact: true })).toBeVisible();
  }
});

test("switches Settings tabs without replacing the heading or reloading", async ({ page }) => {
  await signInFixture(page);
  await mockApi(page, undefined, {
    ...administrator,
    permissions: [...administrator.permissions, "audit.view"],
  });
  await page.goto("/dashboard/settings");
  const heading = page.getByRole("heading", { name: "Settings", exact: true, level: 1 });
  await expect(heading).toBeVisible();
  await heading.evaluate((element) => element.setAttribute("data-tab-test", "mounted"));
  const documentRequests: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "document") documentRequests.push(request.url());
  });
  const tabs = page.getByRole("navigation", { name: "Settings sections" });
  await tabs.getByRole("link", { name: "System configuration" }).press("Enter");
  await expect(tabs.getByRole("link", { name: "System configuration" }))
    .toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Feature flags", exact: true })).toBeVisible();
  await expect(heading).toHaveAttribute("data-tab-test", "mounted");
  await expect(page).toHaveTitle(/^Settings\b/);

  await tabs.getByRole("link", { name: "Activity log" }).click();
  await expect(page.getByRole("textbox", { name: "Search audit entries" })).toBeVisible();
  await expect(heading).toHaveAttribute("data-tab-test", "mounted");
  await expect(page).toHaveTitle(/^Settings\b/);
  await page.goBack();
  await expect(tabs.getByRole("link", { name: "System configuration" }))
    .toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Portal settings" }).click();
  await expect(page.getByRole("link", { name: "Homepage carousel" })).toBeVisible();
  await tabs.getByRole("link", { name: "Organization" }).click();
  await expect(tabs.getByRole("link", { name: "Organization" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Organization", exact: true })).toBeVisible();
  await expect(heading).toHaveAttribute("data-tab-test", "mounted");
  expect(documentRequests).toEqual([]);
});

test("saves email settings and sends a test from System configuration", async ({ page }) => {
  await signInFixture(page);
  const endpoint = "/api/v1/admin/integrations/email";
  const configuration = {
    sender_email: "no-reply@example.test",
    sender_name: "UTAG UG Portal",
    relay_host: "smtp.example.test",
    relay_port: 587,
    relay_ready: true,
    configured: false,
    test_recipient: administrator.email,
  };
  await mockApi(page, (url) => url.pathname === "/api/v1/admin/integrations/status"
    ? { body: { email_delivery: configuration.configured, sms_delivery: false, google_drive: false } }
    : undefined);
  await page.route(`**${endpoint}`, async (route) => {
    if (route.request().method() === "PUT") {
      expect(route.request().postDataJSON()).toEqual({
        sender_email: "secretariat@example.test",
        sender_name: "UTAG UG Portal",
        username: "smtp-fixture",
        password: "smtp-fixture-password",
      });
      configuration.sender_email = "secretariat@example.test";
      configuration.configured = true;
    }
    await route.fulfill({ json: configuration });
  });
  await page.route(`**${endpoint}/test`, async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postData()).toBeNull();
    await route.fulfill({ json: { message: "The SMTP relay accepted the test email." } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/settings/system");
  const setup = page.getByRole("region", { name: "Email setup" });
  const sectionLinks = page.getByRole("navigation", { name: "System configuration sections" });
  await expect(sectionLinks.getByRole("link", { name: "Email setup" })).toHaveAttribute("href", "#email-setup");
  await expect(setup.getByRole("group", { name: "Sender identity" })).toBeVisible();
  await expect(setup.getByRole("group", { name: "SMTP credentials" })).toBeVisible();
  await expect(setup.getByRole("heading", { name: "Test delivery" })).toBeVisible();
  const testEmail = setup.getByRole("button", { name: "Send test email" });
  await expect(testEmail).toBeDisabled();
  await setup.getByLabel("Sender email").fill("secretariat@example.test");
  await setup.getByLabel("SMTP username").fill("smtp-fixture");
  await setup.getByLabel("SMTP password").fill("smtp-fixture-password");
  await setup.getByRole("button", { name: "Save email settings" }).click();
  await expect(setup.getByRole("status")).toHaveText("Email settings saved.");
  await expect(setup.getByLabel("SMTP username")).toHaveValue("");
  await expect(setup.getByLabel("SMTP password")).toHaveValue("");
  await expect(page.getByRole("region", { name: "Integration status" })
    .getByText("Configured", { exact: true })).toBeVisible();

  await testEmail.click();
  await expect(setup.getByRole("status")).toHaveText("The SMTP relay accepted the test email.");
});

test("opens and edits feature flags under Settings", async ({ page }) => {
  const flag = {
    key: "fixture-flag",
    description: "Fixture rollout switch",
    enabled: false,
    rules: {},
  };
  await signInFixture(page);
  await mockApi(page, (url) => {
    if (url.pathname === "/api/v1/admin/settings") return { body: [] };
    if (url.pathname === "/api/v1/admin/feature-flags") return { body: [flag] };
  });
  await page.route("**/api/v1/admin/feature-flags/fixture-flag", async (route) => {
    expect(route.request().method()).toBe("PUT");
    expect(route.request().postDataJSON()).toMatchObject({ enabled: true });
    flag.enabled = true;
    await route.fulfill({ json: flag });
  });
  await page.goto("/dashboard");

  const sidebar = page.getByRole("navigation", { name: "Dashboard sections" });
  await sidebar.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(sidebar.getByRole("link", { name: "Feature flags" })).toHaveCount(0);
  const sections = page.getByRole("navigation", { name: "Settings sections" });
  await expect(sections.getByRole("link", { name: "Portal settings" }))
    .toHaveAttribute("aria-current", "page");
  await sections.getByRole("link", { name: "System configuration" }).click();
  await expect(page).toHaveURL(/\/dashboard\/settings\/system$/);
  await expect(sidebar.getByRole("link", { name: "Settings", exact: true }))
    .toHaveAttribute("aria-current", "location");
  await expect(page.getByRole("heading", { name: "Feature flags", exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Edit feature" }).click();
  const editor = page.getByRole("dialog", { name: "Edit feature" });
  await editor.getByRole("checkbox").check();
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Feature flag updated")).toBeVisible();

  await page.goto("/dashboard/feature-flags?q=fixture");
  await expect(page).toHaveURL(/\/dashboard\/settings\/system\?q=fixture$/);
  await expect(page.getByRole("textbox", { name: "Search features" })).toHaveValue("fixture");
});

test("keeps Analytics and the Pulse chart out of the dashboard", async ({ page }) => {
  await signInFixture(page);
  await mockApi(page, (url) => {
    if (url.pathname !== "/api/v1/dashboard/overview") return undefined;
    return { body: {
      metrics: [{ key: "events", label: "Upcoming events", value: 1 }],
      pulse: [{ at: date, engagement: 1, events: 1, publications: 0 }],
      sections: ["pulse"],
      upcoming_events: [event],
      recent_notifications: [],
      recent_activity: [],
    } };
  }, { ...administrator, permissions: [...administrator.permissions, "analytics.view"] });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Upcoming events", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Association activity" })).toHaveCount(0);
  await expect(page.locator('a[href="/dashboard/analytics"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Search pages" }).click();
  const search = page.getByRole("dialog", { name: "Page search" });
  await search.getByRole("textbox", { name: "Search pages" }).fill("Analytics");
  await expect(search.getByRole("status")).toHaveText("No pages match your search.");

  await page.goto("/dashboard/analytics");
  await expect(page.getByRole("heading", { name: "This page has moved on." })).toBeVisible();
});

test("keeps the background jobs workspace out of the dashboard", async ({
  page,
}) => {
  await signInFixture(page);
  await mockApi(page, undefined, {
    ...administrator,
    permissions: [...administrator.permissions, "jobs.manage"],
  });
  await page.goto("/dashboard");

  const sidebar = page.getByRole("navigation", { name: "Dashboard sections" });
  await expect(sidebar.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(sidebar.locator('a[href="/dashboard/jobs"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Search pages" }).click();
  const search = page.getByRole("dialog", { name: "Page search" });
  await search.getByRole("textbox", { name: "Search pages" }).fill("Jobs");
  await expect(search.getByRole("status")).toHaveText("No pages match your search.");

  await page.goto("/dashboard/jobs");
  await expect(
    page.getByRole("heading", { name: "This page has moved on." }),
  ).toBeVisible();
});

test.describe("device theme without JavaScript", () => {
  test.use({ javaScriptEnabled: false, colorScheme: "dark" });

  test("applies the device theme on the first sign-in render", async ({ page }) => {
    await page.goto("/login");

    const signIn = page.getByRole("region", { name: "Member sign in" });
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute(
      "content",
      "light dark",
    );
    await expect(signIn).toHaveCSS("color-scheme", "dark");
    await expect(signIn).toHaveCSS("background-color", "rgb(18, 31, 50)");

    await page.emulateMedia({ colorScheme: "light" });
    await expect(signIn).toHaveCSS("color-scheme", "light");
    await expect(signIn).toHaveCSS("background-color", "rgb(255, 255, 255)");
  });
});

test("uses the device theme when the saved theme is unrecognized", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("theme", "default"));
  await page.emulateMedia({ colorScheme: "dark" });
  await signInFixture(page);
  await mockApi(page);
  await page.goto("/dashboard");

  const dashboard = page.locator(".dashboard-canvas");
  await expect(dashboard).toHaveCSS("color-scheme", "dark");
  await expect(dashboard).toHaveCSS("background-color", "rgb(11, 20, 35)");

  await page.emulateMedia({ colorScheme: "light" });
  await expect(dashboard).toHaveCSS("color-scheme", "light");
  await expect(dashboard).toHaveCSS("background-color", "rgb(242, 245, 250)");
});

test("follows the device theme on sign-in and dashboard pages", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await signInFixture(page);
  await mockApi(page);
  await page.goto("/login");

  const signIn = page.getByRole("region", { name: "Member sign in" });
  const email = page.getByRole("textbox", { name: "Email", exact: true });
  const logo = signIn.getByRole("img", { name: "UTAG UG", exact: true });
  await expect(signIn).toHaveCSS("color-scheme", "dark");
  await expect(signIn).toHaveCSS("background-color", "rgb(18, 31, 50)");
  await expect(email).toHaveCSS("background-color", "rgb(14, 24, 41)");
  await expect(logo).toHaveAttribute("src", "/brand/logo-white.png");
  await expect(logo).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(logo.locator("..")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  await page.emulateMedia({ colorScheme: "light" });
  await expect(signIn).toHaveCSS("color-scheme", "light");
  await expect(signIn).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(email).toHaveCSS("background-color", "rgb(250, 251, 253)");
  await expect(logo).toHaveAttribute("src", "/brand/logo-blue.png");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  const dashboard = page.locator(".dashboard-canvas");
  const theme = page.getByRole("button", { name: "Theme", exact: true });
  const themeMenu = page.getByRole("menu", { name: "Theme" });
  const system = themeMenu.getByRole("menuitemradio", { name: "System" });
  const light = themeMenu.getByRole("menuitemradio", { name: "Light" });
  const dark = themeMenu.getByRole("menuitemradio", { name: "Dark" });
  const toolbarColor = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
        .find(({ media }) => !media || matchMedia(media).matches)?.content,
    );
  await expect(dashboard).toHaveCSS("background-color", "rgb(242, 245, 250)");
  await expect.poll(toolbarColor).toBe("#ffffff");

  await theme.press("Enter");
  await expect(system).toHaveAttribute("aria-checked", "true");
  await expect(system).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(dark).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(themeMenu).toBeHidden();
  await expect(theme).toBeFocused();
  await expect(dashboard).toHaveCSS("background-color", "rgb(11, 20, 35)");
  await expect.poll(toolbarColor).toBe("#08111f");

  await page.reload();
  await theme.click();
  await expect(dark).toHaveAttribute("aria-checked", "true");
  await expect(dashboard).toHaveCSS("color-scheme", "dark");
  await expect.poll(toolbarColor).toBe("#08111f");
  await page.keyboard.press("Escape");
  await expect(themeMenu).toBeHidden();
  await expect(theme).toBeFocused();

  await theme.click();
  await light.click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(dashboard).toHaveCSS("background-color", "rgb(242, 245, 250)");
  await expect.poll(toolbarColor).toBe("#ffffff");

  await theme.click();
  await system.click();
  await expect(dashboard).toHaveCSS("background-color", "rgb(11, 20, 35)");
  await expect.poll(toolbarColor).toBe("#08111f");
  await page.reload();
  await theme.click();
  await expect(system).toHaveAttribute("aria-checked", "true");
  await page.getByRole("heading", { name: "Overview", exact: true }).click();
  await expect(themeMenu).toBeHidden();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(dashboard).toHaveCSS("background-color", "rgb(242, 245, 250)");
  await expect.poll(toolbarColor).toBe("#ffffff");

  await page.goto("/login");
  await expect(signIn).toHaveCSS("color-scheme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(signIn).toHaveCSS("background-color", "rgb(18, 31, 50)");
});

test("uses the shared logo with no white box on dark portal surfaces", async ({
  page,
}) => {
  const visibleLogo = ".brand-artwork img:visible";
  async function expectDarkLogo(selector = visibleLogo) {
    const logo = page.locator(selector);
    await expect(logo).toHaveCount(1);
    await expect(logo).toHaveAttribute("src", "/brand/logo-white.png");
    await expect(logo).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(logo.locator("..")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect
      .poll(() => logo.evaluate((image: HTMLImageElement) => {
        const lettering = getComputedStyle(image.parentElement!, "::after");
        return {
          loaded: image.naturalWidth > 0,
          textColor: lettering.backgroundColor,
          usesWordmarkMask: lettering.maskImage.includes("/brand/logo-blue.png"),
        };
      }))
      .toEqual({
        loaded: true,
        textColor: "rgb(255, 255, 255)",
        usesWordmarkMask: true,
      });
  }

  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/login", "/reset-password", "/accept-invitation", "/forgot-password", "/offline"]) {
    await page.goto(path);
    await expectDarkLogo();
  }

  await page.goto("/about");
  await expect(page.locator(`header ${visibleLogo}`)).toHaveAttribute("src", "/brand/logo-blue.png");
  await expectDarkLogo(`footer ${visibleLogo}`);

  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/reset-password");
  await expectDarkLogo();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(visibleLogo)).toHaveAttribute("src", "/brand/logo-blue.png");

  await signInFixture(page);
  await mockApi(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  await expectDarkLogo(`aside ${visibleLogo}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expectDarkLogo(`dialog ${visibleLogo}`);
});

test("recovers from a session outage and retains the invitation URL across sign-in", async ({
  page,
}) => {
  const destination = "/dashboard/chat?invite=qa-fixture&source=email";
  let authStatus = 503;
  await signInFixture(page);
  await mockApi(page, (url) => {
    if (url.pathname === "/api/v1/auth/me" && authStatus !== 200) {
      return {
        status: authStatus,
        body: { error: { message: "Fixture session error" } },
      };
    }
    return undefined;
  });
  await page.goto(destination);
  await expect(
    page.getByRole("heading", { name: "Dashboard could not be loaded" }),
  ).toBeVisible();
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(
    destination,
  );
  authStatus = 200;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Chat" }),
  ).toBeVisible();

  await expect(page.getByText("Join Member discussion?")).toBeVisible();

  authStatus = 401;
  await page.goto(destination);
  await expect(page).toHaveURL(/\/login\?next=/);
  expect(new URL(page.url()).searchParams.get("next")).toBe(destination);

  await page.context().clearCookies();
  await page.goto(destination);
  expect(new URL(page.url()).searchParams.get("next")).toBe(destination);
  await page.route("**/api/v1/auth/login", async (route) => {
    authStatus = 200;
    await signInFixture(page);
    await route.fulfill({ json: { user: administrator } });
  });
  await page.getByLabel("Email", { exact: true }).fill("qa@example.test");
  await page.locator('input[name="password"]').fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(`${base}${destination}`);
  await expect(page.getByText("Join Member discussion?")).toBeVisible();
});

test("keeps the notification panel in view and recovers empty or failed pages", async ({
  page,
}) => {
  let showLastNotice = true;
  let unreadFailure = true;
  await signInFixture(page);
  await mockApi(page, (url) => {
    if (/\/notifications\/notice-1\/read$/.test(url.pathname)) {
      return {
        status: 500,
        body: { error: { message: "Fixture read failure" } },
      };
    }
    if (url.pathname !== "/api/v1/notifications") return;
    if (url.searchParams.has("unread_only")) {
      return unreadFailure ? { status: 503, body: {} } : { body: list() };
    }
    const index = Number(url.searchParams.get("page") ?? "1");
    if (index === 4 && !showLastNotice) return { body: list([], 4, 3, 90) };
    return { body: list([notice(index === 4 ? 101 : index)], index, 4, 101) };
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/dashboard/notifications");
  const inbox = page.getByRole("region", { name: "Notification list" });
  const firstNotice = inbox.getByRole("button", { name: /QA notice 1/ });
  await expect(firstNotice).toBeVisible();
  expect(await inbox.evaluate((node) => node.scrollWidth)).toBe(
    await inbox.evaluate((node) => node.clientWidth),
  );
  await firstNotice.click();
  const details = page.getByRole("region", { name: "Notification details" });
  await expect(details.getByRole("heading", { name: "QA notice 1" })).toBeFocused();
  await expect(inbox).toBeHidden();
  await expect(
    page.getByText("Could not mark the notification as read."),
  ).toBeVisible();
  await expect(details.getByRole("button", { name: "Mark notification as read" })).toBeEnabled();
  await details.getByRole("button", { name: "Back to notifications" }).click();
  await expect(firstNotice).toBeFocused();

  await page
    .getByRole("button", { name: "Notifications", exact: true })
    .click();
  const panel = page.getByRole("dialog", {
    name: "Recent unread notifications",
  });
  const bounds = (await panel.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(16);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(304);
  await expect(
    panel.getByText("Unread notifications could not be loaded."),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 260 });
  const shortBounds = (await panel.boundingBox())!;
  expect(shortBounds.y + shortBounds.height).toBeLessThanOrEqual(252);
  await page.setViewportSize({ width: 320, height: 844 });
  unreadFailure = false;
  await panel.getByRole("button", { name: "Retry" }).click();
  await expect(panel.getByText("You are all caught up")).toBeVisible();
  await page.keyboard.press("Escape");

  await inbox.getByRole("button", { name: "Unread", exact: true }).click();
  await expect(inbox.getByText("No unread notifications")).toBeVisible();
  await inbox.getByRole("button", { name: "All", exact: true }).click();
  await expect(firstNotice).toBeVisible();

  const pagination = page.getByRole("navigation", {
    name: "Notification pages",
  });
  for (const [pageNumber, index] of [
    [2, 2],
    [3, 3],
    [4, 101],
  ]) {
    await pagination.getByRole("button", { name: "Next page" }).click();
    await expect(
      inbox.getByRole("button", { name: new RegExp(`QA notice ${index}\\b`) }),
    ).toBeVisible();
    await expect(pagination.getByText(`Page ${pageNumber} of 4`)).toBeVisible();
  }
  showLastNotice = false;
  await page.getByRole("button", { name: "Refresh notifications" }).click();
  await expect(page.getByText("No notices on this page")).toBeVisible();
  await pagination.getByRole("button", { name: "Previous page" }).click();
  await expect(inbox.getByRole("button", { name: /QA notice 3\b/ })).toBeVisible();
});

test("publishers can search, select and alert recipients without loading the directory", async ({
  page,
}) => {
  await signInFixture(page);
  const lookups: string[] = [];
  let requestedDirectory = false;
  await mockApi(
    page,
    (url) => {
      if (url.pathname === "/api/v1/members") {
        requestedDirectory = true;
        return {
          status: 403,
          body: { error: { message: "Directory access denied" } },
        };
      }
      if (url.pathname !== "/api/v1/notifications/recipients") return;
      const pageNumber = Number(url.searchParams.get("page"));
      const query = url.searchParams.get("q") ?? "";
      lookups.push(query);
      const name =
        query === "Filtered"
          ? "Filtered recipient"
          : ["First recipient", "Second recipient"][pageNumber - 1];
      const pages = query === "Filtered" ? 1 : 2;
      return {
        body: list(
          [{ id: name, full_name: name }],
          pageNumber,
          pages,
          pages === 1 ? 1 : 26,
        ),
      };
    },
    {
      ...member,
      roles: ["publisher"],
      permissions: [...member.permissions, "notifications.manage"],
    },
  );
  await page.route("**/api/v1/notifications/send", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      user_ids: ["First recipient", "Second recipient"],
      title: "Publisher alert",
      category: "direct",
    });
    await route.fulfill({
      json: { message: "Notification sent to 2 members" },
    });
  });
  await page.goto("/dashboard/notifications");
  await expect(
    page
      .getByRole("navigation", { name: "Dashboard sections" })
      .getByRole("link", { name: "Members", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Send direct alert" }).click();
  const dialog = page.getByRole("dialog", { name: "Send direct alert" });
  const search = dialog.getByRole("textbox", { name: "Search active members" });
  await search.fill("r");
  await expect(
    dialog.getByText(/enter at least two characters/i),
  ).toBeVisible();
  expect(lookups).toEqual([]);

  await search.fill("recipient");
  await dialog.getByRole("button", { name: "First recipient" }).click();
  await dialog.getByRole("button", { name: "Next page" }).click();
  await dialog.getByRole("button", { name: "Second recipient" }).click();
  await search.fill("Filtered");
  await expect(
    dialog.getByRole("button", { name: "Filtered recipient" }),
  ).toBeVisible();
  await expect(dialog.getByText("2 selected")).toBeVisible();
  await dialog.getByRole("textbox", { name: "Title" }).fill("Publisher alert");
  await dialog.getByRole("textbox", { name: /Message/ }).fill("Member update");
  await dialog.getByRole("button", { name: "Send direct alert" }).click();
  await expect(page.getByText("Direct alert sent to 2 members")).toBeVisible();
  expect(lookups).toEqual(["recipient", "recipient", "Filtered"]);
  expect(requestedDirectory).toBe(false);
});

test("supports arrow keys in the advert tabs", async ({ page }) => {
  await signInFixture(page);
  await mockApi(page);
  await page.goto("/dashboard/adverts");
  const tabs = page.getByRole("tablist", { name: "Advert sections" });
  await tabs.getByRole("tab", { name: "Campaigns" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    tabs.getByRole("tab", { name: "Clients", selected: true }),
  ).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Clients" })).toBeVisible();
  await page.keyboard.press("End");
  await expect(
    tabs.getByRole("tab", { name: "Orders", selected: true }),
  ).toBeFocused();
  await expect(page).toHaveURL(/tab=orders/);
});

test("keeps mobile member shortcuts focused on member tasks", async ({
  page,
}) => {
  await signInFixture(page);
  await mockApi(page, undefined, member);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/dashboard");

  const shortcuts = page.getByRole("navigation", {
    name: "Dashboard navigation",
    exact: true,
  });
  await expect(shortcuts.getByRole("link")).toHaveText([
    "Overview",
    "Events",
    "Polls",
    "Chat",
  ]);
  await expect(
    shortcuts.getByRole("link", { name: "Overview" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Review content" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("link", { name: "Browse polls" })).toHaveCSS("border-radius", "6px");
  await expect(page.getByRole("link", { name: "Open chat" })).toHaveCSS("border-radius", "6px");

  await shortcuts.getByRole("link", { name: "Polls" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Polls" }),
  ).toBeVisible();
  await expect(shortcuts.getByRole("link", { name: "Polls" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("manages profile details and signs out another device", async ({ page }) => {
  await signInFixture(page);
  const user = {
    ...member,
    full_name: "DR. AMA MENSAH",
    title: "Dr.",
    other_name: "Ama",
    surname: "Mensah",
    staff_id: "UTAG-001",
    academic_rank: "SENIOR LECTURER",
    phone_number: null as string | null,
  };
  const devices = [
    { id: "current-session", current: true, user_agent: "Macintosh Safari/17.0" },
    { id: "other-session", current: false, user_agent: "Windows Chrome/120.0 Safari/537.36" },
  ].map((device) => ({ ...device, last_seen_at: instant, expires_at: "2026-12-10T12:00:00Z" }));
  await mockApi(page, (url) => {
    if (url.pathname === "/api/v1/auth/me") return { body: user };
    if (url.pathname === "/api/v1/auth/executive-profile") return { body: null };
    if (url.pathname === "/api/v1/auth/sessions") return { body: devices };
  });
  await page.route("**/api/v1/auth/profile", async (route) => {
    expect(route.request().method()).toBe("PATCH");
    user.phone_number = route.request().postDataJSON().phone_number;
    await route.fulfill({ json: user });
  });
  await page.route("**/api/v1/auth/sessions/other-session", async (route) => {
    expect(route.request().method()).toBe("DELETE");
    devices.pop();
    await route.fulfill({ json: { message: "Session revoked" } });
  });

  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/dashboard/profile");
  await expect(page.getByRole("heading", { name: "Dr. Ama Mensah" })).toBeVisible();
  await expect(page.getByText("Senior lecturer", { exact: true })).toBeVisible();
  const account = page.getByRole("form", { name: "Account details" });
  const phone = account.getByLabel("Phone number");
  const save = account.getByRole("button", { name: "Save account" });
  await expect(save).toBeDisabled();
  await phone.fill("0240000000");
  await expect(account.getByText("Unsaved changes")).toBeVisible();
  await account.getByRole("button", { name: "Discard changes" }).click();
  await expect(phone).toHaveValue("");
  await phone.fill("0240000001");
  await save.click();
  await expect(save).toBeDisabled();
  await expect(phone).toHaveValue("0240000001");

  const photo = page.getByRole("button", { name: "Change photo" });
  await photo.click();
  const photoEditor = page.getByRole("dialog", { name: "Change profile photo" });
  await expect(photoEditor.getByRole("button", { name: "Close photo editor" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(photoEditor).toHaveCount(0);
  await expect(photo).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  const accountTab = page.getByRole("tab", { name: "Account" });
  await accountTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Security", selected: true })).toBeFocused();
  const sessions = page.getByRole("region", { name: "Signed-in devices" });
  await expect(sessions.getByText("This device", { exact: true })).toBeVisible();
  await expect(sessions.getByRole("button", { name: "Sign out Safari on Mac" })).toHaveCount(0);
  await sessions.getByRole("button", { name: "Sign out Chrome on Windows" }).click();
  const confirmation = page.getByRole("alertdialog", { name: "Sign out this device?" });
  await confirmation.getByRole("button", { name: "Sign out device" }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(sessions.getByText("Chrome on Windows", { exact: true })).toHaveCount(0);
  await expect(sessions.getByRole("heading", { name: "Signed-in devices" })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.setViewportSize({ width: 1470, height: 900 });
  await expect(sessions).toBeVisible();
  const passwordForm = page.getByRole("form", { name: "Change password" });
  const [formBounds, sessionsBounds] = await Promise.all([passwordForm.boundingBox(), sessions.boundingBox()]);
  expect(formBounds!.x + formBounds!.width).toBeLessThan(sessionsBounds!.x);
});

test("keeps populated member lists and the publishing queue inside the phone viewport", async ({
  page,
}) => {
  await signInFixture(page);
  await mockApi(page, (url) => {
    if (url.pathname === "/api/v1/auth/me") {
      return {
        body: {
          ...administrator,
          permissions: [
            ...administrator.permissions,
            "members.create",
            "members.export",
            "members.roles",
          ],
        },
      };
    }
    if (url.pathname === "/api/v1/members") {
      const statuses = url.searchParams.getAll("status");
      const records = Array.from({ length: 15 }, (_, index) => ({
        id: `member-${index + 1}`,
        full_name: index === 0 ? "DR. AMA MENSAH" : `Member ${index + 1}`,
        email: "a.long.member.email.address.for.this.fixture@example.test",
        academic_rank: "ASSOCIATE PROFESSOR",
        roles: ["member"],
        status: index % 2 === 0 ? "active" : "invited",
      }));
      return { body: list(records.filter(({ status }) => !statuses.length || statuses.includes(status))) };
    }
    return undefined;
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/dashboard/members");

  const create = page.getByRole("button", { name: "Create member" });
  await expect(create).toBeVisible();
  const bounds = (await create.boundingBox())!;
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(304);
  const membersTable = page.getByRole("table", { name: "All members" });
  await expect(membersTable).toBeVisible();
  await expect(page.locator(".dashboard-grid-card")).toHaveCSS("border-radius", "8px");
  const memberRow = membersTable.getByRole("row", { name: /Dr\. Ama Mensah/ });
  await expect(memberRow.getByText("Dr. Ama Mensah", { exact: true })).toBeVisible();
  await expect(memberRow.getByText("Associate professor", { exact: true })).toBeVisible();
  await expect(memberRow.locator(".workspace-table-chip").filter({ hasText: /^Active$/ })).toHaveCSS("border-radius", "999px");
  const scrollArea = page.getByRole("region", { name: "All members scroll area" });
  const memberCell = memberRow.getByRole("rowheader");
  const rankHeading = membersTable.getByRole("columnheader", { name: "Rank", exact: true });
  const selectAll = membersTable.getByRole("checkbox", { name: "Select all rows on this page" });
  const selection = memberRow.getByRole("checkbox", { name: /Select.*Ama Mensah/i });
  expect((await selectAll.boundingBox())!.x).toBeCloseTo((await selection.boundingBox())!.x, 0);
  const initialRecordX = (await memberCell.boundingBox())!.x;
  const initialHeaderY = (await rankHeading.boundingBox())!.y;
  await scrollArea.evaluate((element) => element.scrollTo(180, 180));
  await expect.poll(() => scrollArea.evaluate((element) => [element.scrollLeft, element.scrollTop])).toEqual([180, 180]);
  expect((await memberCell.boundingBox())!.x).toBeCloseTo(initialRecordX, 0);
  expect((await rankHeading.boundingBox())!.y).toBeCloseTo(initialHeaderY, 0);
  const sort = page.getByRole("combobox", { name: "Sort members" });
  await sort.selectOption("full_name:desc");
  await expect(page).toHaveURL(/sort_by=full_name&sort_dir=desc/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );

  await page.setViewportSize({ width: 1470, height: 844 });
  const memberHeading = membersTable.getByRole("columnheader", { name: "Member", exact: true });
  const memberSort = memberHeading.getByRole("button", { name: "Member", exact: true });
  await expect(memberSort).toHaveCSS("text-transform", "none");
  await expect(membersTable.getByRole("columnheader", { name: "Actions", exact: true }))
    .toHaveCSS("text-transform", "none");
  await expect(create).toHaveCSS("border-radius", "6px");
  await memberSort.focus();
  await page.keyboard.press("Enter");
  await expect(memberHeading).toHaveAttribute("aria-sort", "ascending");
  await expect(memberSort).toBeFocused();

  const quick = page.getByRole("group", { name: "Quick filters" });
  await quick.getByRole("button", { name: "Active", exact: true }).click();
  await quick.getByRole("button", { name: "Invited", exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.getAll("status")).toEqual(["active", "invited"]);

  await page.route("**/api/v1/members/exports/csv?*", (route) =>
    route.fulfill({ contentType: "text/csv", body: "email\r\nfixture@example.test\r\n" }),
  );
  await selection.check();
  await expect(selectAll).toHaveJSProperty("indeterminate", true);
  await page.getByRole("button", { name: "Export selected" }).click();
  const exportDialog = page.getByRole("dialog", { name: "Export members" });
  await expect(exportDialog.getByText("Choose fields for the 1 selected row.")).toBeVisible();
  const exportRequest = page.waitForRequest((request) => new URL(request.url()).pathname.endsWith("/exports/csv"));
  const download = page.waitForEvent("download");
  await exportDialog.getByRole("button", { name: "Download CSV" }).click();
  expect(new URL((await exportRequest).url()).searchParams.getAll("ids")).toEqual(["member-1"]);
  expect((await download).suggestedFilename()).toBe("ug-utag-members.csv");

  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/dashboard/moderation");
  await expect(
    page.getByRole("heading", { name: event.title, exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("keeps a wide member directory readable and groups related fields", async ({ page }) => {
  const department = "Department of Adult Education and Human Resource Development Studies";
  const email = "ama.mensah@example.test";
  await page.routeWebSocket("**/api/v1/realtime", () => {});
  await signInFixture(page);
  await mockApi(page, (url) => url.pathname === "/api/v1/members" ? {
    body: list([{
      id: "member-1",
      full_name: "Dr. Ama Mensah",
      email,
      staff_id: "001278",
      academic_rank: "Senior Lecturer",
      status: "active",
      roles: ["administrator", "member"],
      email_verified: true,
      last_login_at: instant,
      college_name: "College of Education",
      school_name: "School of Continuing and Distance Education",
      department_name: department,
    }]),
  } : undefined, {
    ...administrator,
    permissions: [...administrator.permissions, "members.update", "members.credentials", "members.export"],
  });
  await page.setViewportSize({ width: 1470, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/dashboard/members");

  const table = page.getByRole("table", { name: "All members" });
  const region = page.getByRole("region", { name: "All members scroll area" });
  const memberHeading = table.getByRole("columnheader", { name: "Member", exact: true });
  const row = table.getByRole("row", { name: /Ama Mensah/ });
  const identity = row.getByRole("rowheader");
  const nameBounds = (await identity.getByText("Dr. Ama Mensah").boundingBox())!;
  const emailBounds = (await identity.getByText(email).boundingBox())!;
  expect(emailBounds.y).toBeGreaterThan(nameBounds.y);

  await memberHeading.getByRole("button", { name: "Email", exact: true }).click();
  await expect(page).toHaveURL(/sort_by=email/);
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  const picker = page.getByRole("group", { name: "Visible columns" });
  await picker.getByRole("checkbox", { name: "Email", exact: true }).uncheck();
  await expect(identity.getByText(email)).toHaveCount(0);
  await expect(page).not.toHaveURL(/sort_by=email/);
  await picker.getByRole("checkbox", { name: "Email", exact: true }).check();
  for (const name of ["Department", "Staff ID", "School", "College", "Last sign-in", "Email verified"]) {
    await picker.getByRole("checkbox", { name, exact: true }).check();
  }
  await page.getByRole("button", { name: "Columns", exact: true }).click();

  const headers = await table.getByRole("columnheader").allTextContents();
  expect(headers.slice(2)).toEqual([
    "MemberEmail", "Staff ID", "Status", "Roles", "Email verified", "Last sign-in",
    "Rank", "College", "School", "Department", "Actions",
  ]);
  await expect(page.getByText("Scroll for columns")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1470);

  const actions = table.getByRole("columnheader", { name: "Actions" });
  const initialIdentityX = (await identity.boundingBox())!.x;
  const initialActionsX = (await actions.boundingBox())!.x;
  expect(initialActionsX).toBeLessThan(1470);
  await region.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
  expect((await identity.boundingBox())!.x).toBeCloseTo(initialIdentityX, 0);
  expect((await actions.boundingBox())!.x).toBeCloseTo(initialActionsX, 0);

  const longValue = row.getByText(department, { exact: true });
  await expect(longValue).toHaveAttribute("title", department);
  expect((await row.boundingBox())!.height).toBeLessThan(75);
  await expect(row.getByText("Administrator", { exact: true })).toHaveCSS("white-space", "nowrap");
});

test("keeps the executive roster table scrollable on a narrow screen", async ({
  page,
}) => {
  await signInFixture(page);
  await mockApi(page, (url) => url.pathname === "/api/v1/executives"
    ? { body: list([{
        id: "executive-1",
        full_name: "AMA MENSAH",
        title: "Dr.",
        position: "ASSISTANT SECRETARY",
        portfolio: "ExternalPartnershipsAndInstitutionalCommunications",
        appointed_on: date,
        term_number: 1,
        is_active: true,
      }]) }
    : undefined);

  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/dashboard/executives/print");
  const table = page.getByRole("table");
  const portfolio = table.getByRole("columnheader", { name: "Portfolio" });
  await expect(portfolio).toBeVisible();
  await expect(portfolio).toHaveCSS("text-transform", "none");
  await expect(table.getByText("Dr. Ama Mensah", { exact: true })).toBeVisible();
  await expect(table.getByText("Assistant secretary", { exact: true })).toBeVisible();
  const scrollArea = table.locator("..");
  await expect(scrollArea).toHaveCSS("overflow-x", "auto");
  expect(await scrollArea.evaluate((element) => element.scrollWidth))
    .toBeGreaterThan(await scrollArea.evaluate((element) => element.clientWidth));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.emulateMedia({ media: "print" });
  await expect(scrollArea).toHaveCSS("overflow-x", "visible");
});

test("keeps long source labels, filenames and actions inside their cards", async ({ page }) => {
  const filename = `PRESS_RELEASE_${"SAFEGUARDING_UNIVERSITY_AUTONOMY_".repeat(6)}2026.pdf`;
  const sourceName = `ASSOCIATION_${"ACADEMIC_FREEDOM_".repeat(8)}STATEMENT`;
  const sourceUrl = "https://example.test/statement";
  const attachmentUrl = "/api/v1/media/long-filename/content";
  const article = {
    id: "article-attachments",
    slug: "long-attachment-name",
    title: "Article with a long attachment name",
    excerpt: "",
    content_html: "<p>Read the <strong>statement and accompanying file</strong>.</p>",
    featured_media_id: "story-cover",
    tags: [],
    citations: [{ source_name: sourceName, url: sourceUrl }],
    attachments: [{
      media_asset_id: "long-filename",
      filename,
      content_type: "application/pdf",
      byte_size: 1_363_148,
      content_url: attachmentUrl,
    }],
    published_at: instant,
    status: "published",
  };
  await page.routeWebSocket("**/api/v1/realtime", () => {});
  await signInFixture(page);
  await mockApi(page, (url) =>
    url.pathname === "/api/v1/content/articles/article-attachments"
      ? { body: article }
      : undefined,
  );
  await page.route(`**${attachmentUrl}`, (route) =>
    route.fulfill({ body: attachmentPdf(), contentType: "application/pdf" }),
  );
  await page.route("**/api/v1/media/story-cover/content", (route) =>
    route.fulfill({
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="navy"/></svg>',
      contentType: "image/svg+xml",
    }),
  );
  await page.goto("/dashboard/news/article-attachments");

  const story = page.getByRole("region", { name: "Story" });
  await expect(story.locator("strong")).toHaveText("statement and accompanying file");
  await expect(story.getByText("Summary", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Media", exact: true })).toBeVisible();
  expect(await page.locator('main section[aria-label]').evaluateAll((sections) =>
    sections.map((section) => section.getAttribute("aria-label")),
  )).toEqual(["Story", "Publishing", "Sources and attachments", "Media"]);

  const details = page.locator("#record-sources");
  const widths = [320, 820, 1470];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expect(details.getByText(filename, { exact: true })).toBeVisible();
    const card = details.getByText(filename, { exact: true }).locator("..");
    expect(await card.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(
      (await card.evaluate((node) => node.clientWidth)) + 1,
    );
    const filenameLines = await details.getByText(filename, { exact: true }).evaluate((node) => {
      const text = document.createRange();
      text.selectNodeContents(node);
      return [...text.getClientRects()].filter((rect) => rect.width > 0).length;
    });
    expect(filenameLines).toBeGreaterThan(1);
    await expect(details.getByText(sourceName, { exact: true })).toBeVisible();
    await expect(details.getByRole("link", { name: `Open ${sourceName}` })).toHaveAttribute("href", sourceUrl);
    await expect(details.getByRole("link", { name: `Open ${filename}` })).toHaveAttribute("href", attachmentUrl);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }

  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Publishing preview" });
  const files = preview.getByRole("region", { name: "Supporting documents" });
  const card = files.getByRole("article");
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expect(card.getByText(`1.3 MB · ${filename}`, { exact: true })).toBeVisible();
    expect(await card.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(
      (await card.evaluate((node) => node.clientWidth)) + 1,
    );
    await expect(card.getByRole("link", { name: "Open", exact: true })).toBeVisible();
    await expect(card.getByRole("link", { name: "Download" })).toHaveAttribute("download", filename);
    await expect(preview.getByRole("link", { name: sourceName })).toHaveAttribute("href", sourceUrl);
  }
});

test("shows descriptions and resources on event, document, media, and gallery detail pages", async ({ page }) => {
  const filename = "forum-programme.pdf";
  const fileUrl = "/api/v1/media/programme/content";
  const file = { filename, content_type: "application/pdf", content_url: fileUrl };
  const registrationUrl = "https://example.test/forum/registration";
  const media = {
    id: "forum-cover",
    original_filename: "forum-cover.png",
    content_type: "image/png",
    alt_text: "Members at the annual forum",
    caption: "Questions from the floor after the opening address.",
    credit: "Association communications team",
  };
  const records = {
    "/api/v1/events/event-1": {
      ...event,
      description_html: "<p>The forum is open to all members.</p>",
      registration_url: registrationUrl,
      organizer: { name: "Programme committee" },
      attachments: [file],
    },
    "/api/v1/documents/document-1": {
      ...documentFixture,
      description_html: "<p>The official programme and briefing notes.</p>",
      version: 2,
      files: [file],
    },
    "/api/v1/media/forum-cover": media,
    "/api/v1/galleries/gallery-1": {
      ...gallery,
      status: "published",
      description: "<p>A record of the orientation activities.</p>",
    },
  };
  await page.routeWebSocket("**/api/v1/realtime", () => {});
  await signInFixture(page);
  await mockApi(page, (url) => {
    const record = records[url.pathname as keyof typeof records];
    return record ? { body: record } : undefined;
  }, { ...member, permissions: [...member.permissions, "media.view"] });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/events/event-1");
  await expect(page.getByText("The forum is open to all members.")).toBeVisible();
  await expect(page.getByText("Programme committee", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: registrationUrl })).toHaveAttribute("href", registrationUrl);
  await expect(page.getByRole("region", { name: "Event resources" })
    .getByRole("link", { name: `Open ${filename}` })).toHaveAttribute("href", fileUrl);

  await page.goto("/dashboard/documents/document-1");
  await expect(page.getByText("The official programme and briefing notes.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Files and version" })
    .getByRole("link", { name: `Open ${filename}` })).toHaveAttribute("href", fileUrl);

  await page.goto("/dashboard/media/forum-cover");
  const description = page.getByRole("region", { name: "Description and credit" });
  await expect(description.getByText(media.alt_text)).toBeVisible();
  await expect(description.getByText(media.caption)).toBeVisible();
  await expect(description.getByText(media.credit)).toBeVisible();

  await page.goto("/dashboard/galleries/gallery-1");
  const introduction = page.getByRole("region", { name: "Introduction" });
  await expect(introduction.getByText("A record of the orientation activities.")).toBeVisible();
  const images = page.getByRole("region", { name: "Gallery images" });
  await expect(images).toBeVisible();
  expect((await introduction.boundingBox())!.y).toBeLessThan((await images.boundingBox())!.y);
});

test("includes placement dimensions and visibility in the advertising record view", async ({ page }) => {
  await signInFixture(page);
  await mockApi(page, (url) => url.pathname === "/api/v1/adverts/slots"
    ? { body: [{
        id: "news-rail",
        key: "news_sidebar",
        name: "News listing rail",
        location: "News sidebar",
        size: "300 × 250",
        width: 300,
        height: 250,
        description: "Sidebar slot for association notices.",
        is_active: true,
      }] }
    : undefined);
  await page.goto("/dashboard/adverts?tab=placements");
  const row = page.getByRole("row", { name: /News listing rail/ });
  await row.getByRole("button", { name: "View", exact: true }).click();
  const details = page.getByRole("dialog", { name: "Placement details" });
  await expect(details.locator("dl")).toContainText("Site location");
  await expect(details.locator("dl")).toContainText("News sidebar");
  await expect(details.locator("dl")).toContainText(/Width \(px\)300/);
  await expect(details.locator("dl")).toContainText(/Height \(px\)250/);
  await expect(details.getByText("Active", { exact: true })).toBeVisible();
});

test("lets members open the latest protected document file from the list and detail page", async ({ page }) => {
  const contentUrl = "/api/v1/documents/document-1/files/file-1/content";
  const document = {
    ...documentFixture,
    latest_media_asset_id: "private-document-asset",
    files: [{ filename: "Circular.pdf", content_url: contentUrl }],
  };
  await signInFixture(page);
  await mockApi(page, (url) => {
    if (url.pathname === "/api/v1/documents") return { body: list([document]) };
    if (url.pathname === "/api/v1/documents/document-1") return { body: document };
    return undefined;
  }, member);
  await page.context().route(`**${contentUrl}`, (route) =>
    route.fulfill({ body: "Member document attachment", contentType: "text/plain" }),
  );
  await page.context().route("**/api/v1/media/private-document-asset/content", (route) =>
    route.fulfill({ status: 404 }),
  );

  for (const [path, menu] of [
    ["/dashboard/documents", "More actions"],
    ["/dashboard/documents/document-1", "Actions"],
  ]) {
    await page.goto(path);
    await page.getByRole("button", { name: menu, exact: true }).click();
    const [fileTab] = await Promise.all([
      page.waitForEvent("popup"),
      page.getByRole("menuitem", { name: "Open latest file", exact: true }).click(),
    ]);
    await expect(fileTab).toHaveURL(`${base}${contentUrl}`);
    await expect(fileTab.getByText("Member document attachment")).toBeVisible();
    await fileTab.close();
  }
});

function attachmentPdf() {
  const drawing = "0 0 0 rg\n20 20 160 160 re f\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>",
    `<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 5\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf);
}

test("renders authenticated PDF attachments without framing them", async ({ page }) => {
  const article = {
    id: "article-pdfs",
    slug: "attachment-preview",
    title: "Article with two PDFs",
    excerpt: "Supporting documents for review.",
    content_html: "<p>Review the attached documents.</p>",
    status: "published",
    tags: [],
    citations: [],
    attachments: ["First", "Second"].map((name) => ({
      media_asset_id: name,
      filename: `${name} document.pdf`,
      content_type: "application/pdf",
      content_url: `/api/v1/media/${name}/content`,
    })),
    published_at: instant,
  };
  await page.routeWebSocket("**/api/v1/realtime", () => {});
  await signInFixture(page);
  await mockApi(page, (url) => url.pathname === "/api/v1/content/articles/article-pdfs"
    ? { body: article }
    : undefined);
  await page.route("**/api/v1/media/*/content", (route) =>
    route.fulfill({
      body: attachmentPdf(),
      contentType: "application/pdf",
      headers: {
        "content-security-policy": "frame-ancestors 'none'",
        "x-frame-options": "DENY",
      },
    }),
  );

  await page.goto("/dashboard/news/article-pdfs");
  const story = page.getByRole("region", { name: "Story" });
  await expect(story.getByText(article.excerpt)).toBeVisible();
  await expect(story.getByText("Review the attached documents.")).toBeVisible();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Publishing preview" });
  const attachments = preview.getByRole("region", { name: "Supporting documents" });
  const first = attachments.getByRole("article").filter({ hasText: "First document" });
  const second = attachments.getByRole("article").filter({ hasText: "Second document" });
  async function expectRendered(card: typeof first) {
    await expect.poll(() => card.locator("canvas").evaluate((element: HTMLCanvasElement) =>
      element.getContext("2d")?.getImageData(
        Math.floor(element.width / 2),
        Math.floor(element.height / 2),
        1,
        1,
      ).data[3],
    )).toBe(255);
  }
  await expectRendered(first);
  await expectRendered(second);
  await expect(attachments.locator("iframe")).toHaveCount(0);
  await first.getByRole("button", { name: "Hide" }).click();
  await expect(first.locator("canvas")).toHaveCount(0);
  await expectRendered(second);
  await first.getByRole("button", { name: "Show" }).click();
  await expectRendered(first);
});

test("moderation previews the five publishing formats in a responsive queue", async ({
  page,
}) => {
  const article = {
    id: "article-1",
    slug: "committee-note",
    title: "Committee note",
    excerpt: "A short summary for the public site",
    content_html:
      "<p>The committee reviewed the proposed arrangements and confirmed the next meeting date.</p>",
    featured_media_id: "draft-cover",
    tags: ["Committee"],
    citations: [
      { source_name: "Committee source", url: "https://example.test/source" },
    ],
    attachments: [],
    published_at: null,
  };
  const announcement = {
    id: "announcement-1",
    title: "Office hours",
    priority: "high",
    content_html: "<p>The office will close at <strong>noon</strong>.</p>",
  };
  const galleryWithPhotos = {
    ...gallery,
    items: [
      {
        id: "photo-1",
        media_asset_id: "approved-photo",
        caption: "Members at orientation",
        alt_text: "Attendees seated at orientation",
        credit: "UTAG UG",
        publishing_visible: true,
      },
      {
        id: "photo-2",
        media_asset_id: "restricted-photo",
        caption: "Hidden image",
        publishing_visible: false,
      },
    ],
  };
  const draftEvent = {
    ...event,
    short_description: "Draft public description",
    description_html: "<p>Join the academic forum.</p>",
    event_type: "forum",
    organizer: { name: "UTAG Events" },
    speakers: [{ name: "Guest speaker" }],
    schedule: [{ title: "Opening remarks" }],
    registration_url: null,
    registration_required: true,
  };
  const queueRecords = [
    { kind: "news", ...article },
    { kind: "announcement", ...announcement },
    { kind: "event", ...draftEvent },
    { kind: "gallery", ...galleryWithPhotos },
    { kind: "document", ...documentFixture },
  ].map((item) => ({
    id: item.id,
    kind: item.kind,
    title: item.title,
    status: "review",
    updated_at: instant,
  }));
  await signInFixture(page);
  let retryArticle = true;
  await mockApi(page, (url) => {
    switch (url.pathname) {
      case "/api/v1/moderation":
        return { body: queueRecords };
      case "/api/v1/content/articles/article-1":
        return retryArticle ? { status: 503, body: {} } : { body: article };
      case "/api/v1/content/announcements/announcement-1":
        return { body: announcement };
      case "/api/v1/events/event-1":
        return { status: 404, body: {} };
      case "/api/v1/moderation/event/event-1/preview":
        return { body: { event: draftEvent } };
      case "/api/v1/galleries/gallery-1":
        return { body: galleryWithPhotos };
    }
  });
  await page.route(/\/api\/v1\/media\/[^/]+\/content(?:\?v=w(?:480|960|1600))?$/, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="navy"/></svg>',
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/moderation");
  const preview = page.getByRole("region", {
    name: "Publishing preview",
    exact: true,
  });
  const queue = page.getByRole("region", { name: "Publishing queue" });
  const entries = queue.getByRole("button", { name: "Preview", exact: true });
  for (const [index, title] of [
    article.title,
    announcement.title,
    draftEvent.title,
    gallery.title,
    documentFixture.title,
  ].entries()) {
    const trigger = entries.nth(index);
    await trigger.click();
    await expect(queue).toBeHidden();
    await expect(preview.getByRole("heading", { name: "Publishing preview" })).toBeFocused();
    await expect(page).toHaveURL(/\/dashboard\/moderation\?review=/);
    await expect(page.getByRole("dialog", { name: "Publishing preview" })).toHaveCount(0);
    if (index === 0) {
      await expect(
        preview.getByText("Preview could not be loaded."),
      ).toBeVisible();
      retryArticle = false;
      await preview.getByRole("button", { name: "Try again" }).click();
      await expect(
        preview.getByRole("link", { name: "Committee source" }),
      ).toBeVisible();
    }
    await expect(
      preview.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    if (index === 1) {
      await expect(
        preview.getByText(/Official announcement · High/),
      ).toBeVisible();
    } else if (index === 2) {
      await expect(
        preview.getByRole("heading", { name: "Speakers" }),
      ).toBeVisible();
      await expect(
        preview.getByText("Opening remarks", { exact: true }),
      ).toBeVisible();
      await expect(
        preview.getByRole("button", { name: "Sign in to register" }),
      ).toBeDisabled();
    } else if (index === 3) {
      await expect(preview.getByText("Hidden image")).toHaveCount(0);
      await expect(
        preview.getByRole("img", { name: "Attendees seated at orientation" }),
      ).toHaveAttribute("src", "/api/v1/media/approved-photo/content?v=w480");
      const imageOpener = preview.getByRole("button", { name: "Open image 1 of 1" });
      await imageOpener.click();
      await expect(page.getByRole("button", { name: "Close image viewer" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(preview).toBeVisible();
      await expect(imageOpener).toBeFocused();
    } else if (index === 4) {
      await expect(preview.getByText("Protected member preview")).toBeVisible();
    }
    await preview.getByRole("button", { name: "Back to queue" }).click();
    await expect(preview).toBeHidden();
    await expect(page).toHaveURL(`${base}/dashboard/moderation`);
    await expect(trigger).toBeFocused();
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await entries.first().click();
  await expect(queue).toBeVisible();
  await expect(preview.getByRole("heading", { name: article.title })).toBeVisible();
  await preview.getByRole("button", { name: "Close preview" }).click();
  await expect(entries.first()).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  const modal = page.getByRole("dialog", { name: "Publishing preview", exact: true });
  await page.goto("/dashboard/galleries/gallery-1");
  const galleryPreview = page.getByRole("button", {
    name: "Preview",
    exact: true,
  });
  await galleryPreview.click();
  await expect(
    modal.getByRole("heading", { name: gallery.title }),
  ).toBeVisible();
  await expect(page).toHaveURL(`${base}/dashboard/galleries/gallery-1`);
  await modal.getByRole("button", { name: "Close preview" }).click();
  await expect(galleryPreview).toBeFocused();

  await page.goto("/dashboard/news/article-1");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(
    modal.getByRole("heading", { name: article.title }),
  ).toBeVisible();
  await expect(page).toHaveURL(`${base}/dashboard/news/article-1`);
});
