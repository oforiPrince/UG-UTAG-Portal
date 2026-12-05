import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PublishingPreviewDialog } from "@/components/dashboard/publishing-preview-dialog";
import { api } from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: vi.fn(),
}));

vi.mock("@/components/dashboard/dashboard-overlay", () => ({
  DashboardOverlay: ({
    label,
    children,
  }: {
    label: string;
    children: ReactNode;
  }) => (
    <div role="dialog" aria-label={label}>
      {children}
    </div>
  ),
}));

vi.mock("@/components/documents/document-preview", () => ({
  DocumentPreview: ({
    document,
    privateView,
  }: {
    document: { title: string; files: { filename: string }[] };
    privateView: boolean;
  }) => (
    <>
      <h1>{document.title}</h1>
      <span>{privateView ? "Protected preview" : "Public preview"}</span>
      {document.files.map((file) => (
        <span key={file.filename}>{file.filename}</span>
      ))}
    </>
  ),
}));

function renderDialog(kind: "news" | "document" | "gallery", id: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PublishingPreviewDialog
        target={{ kind, id }}
        opener={null}
        onClose={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe("publishing preview", () => {
  it("renders the saved article with the public layout and authenticated media", async () => {
    vi.mocked(api).mockResolvedValue({
      id: "news-1",
      title: "Theme-safe article",
      excerpt: "A preview of the saved article.",
      content_html:
        "<h2>Readable heading</h2><p>The content is long enough for the article body to appear.</p>",
      featured_media_id: "draft-cover",
      published_at: null,
      tags: ["Association news"],
      citations: [
        { source_name: "Statement", url: "https://example.test/statement" },
      ],
      attachments: [],
    });
    const { container } = renderDialog("news", "news-1");
    expect(
      await screen.findByRole("heading", { name: "Readable heading" }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Statement" })).toBeTruthy();
    expect(
      container.querySelector('img[src="/api/v1/media/draft-cover/content"]'),
    ).toBeTruthy();
    expect(api).toHaveBeenCalledWith("/api/v1/content/articles/news-1");
  });

  it("uses the authorized document endpoint and renders its current files", async () => {
    vi.mocked(api).mockResolvedValue({
      id: "document-1",
      public_id: "UTAG-001",
      title: "Member circular",
      category: "internal",
      description_html: "<p>Complete circular.</p>",
      status: "published",
      audiences: [{ type: "all_members", value: "all" }],
      version: 1,
      files: ["circular.pdf", "appendix.txt"].map((filename) => ({
        media_asset_id: filename,
        filename,
        content_type: "text/plain",
        byte_size: 512,
        content_url: `/api/v1/documents/document-1/files/${filename}/content`,
      })),
    });
    renderDialog("document", "document-1");
    expect(
      await screen.findByRole("heading", { name: "Member circular" }),
    ).toBeTruthy();
    expect(screen.getByText("Protected preview")).toBeTruthy();
    expect(screen.getByText("circular.pdf")).toBeTruthy();
    expect(screen.getByText("appendix.txt")).toBeTruthy();
    expect(api).toHaveBeenCalledWith("/api/v1/documents/document-1");
  });

  it("uses signed-in image variants for a draft gallery and keeps original downloads", async () => {
    const original = "/api/v1/media/draft-photo/content";
    vi.mocked(api).mockResolvedValue({
      id: "gallery-1",
      title: "Draft gallery",
      status: "draft",
      items: [
        {
          id: "item-1",
          media_asset_id: "draft-photo",
          media_name: "group.jpg",
          alt_text: "Group photo",
          publishing_visible: true,
          allow_download: true,
        },
      ],
    });
    renderDialog("gallery", "gallery-1");

    const photo = await screen.findByRole("img", { name: "Group photo" });
    expect(photo.getAttribute("src")).toBe(`${original}?v=w960`);
    expect(photo.getAttribute("srcset")).toBe(
      `${original}?v=w480 480w, ${original}?v=w960 960w, ${original}?v=w1600 1600w`,
    );
    const download = screen.getByRole("link", { name: "Download" });
    expect(download.getAttribute("href")).toBe(original);
    expect(download.getAttribute("download")).toBe("group.jpg");
  });
});
