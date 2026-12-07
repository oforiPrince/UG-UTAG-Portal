import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  PublicGalleryViewer,
  type PublicGalleryImage,
} from "./public-gallery-viewer";

const images: PublicGalleryImage[] = [
  {
    id: "image-1",
    url: "/image-1.jpg",
    alt_text: "Opening address",
    caption: "The opening address",
    credit: "UTAG Media",
    allow_download: true,
    download_url: "/download/image-1",
    original_filename: "opening-address.jpg",
  },
  {
    id: "image-2",
    url: "/image-2.jpg",
    alt_text: "Members at lunch",
    caption: null,
    credit: null,
    allow_download: false,
    download_url: null,
    original_filename: null,
  },
  {
    id: "image-3",
    url: "/image-3.jpg",
    alt_text: "Closing group photograph",
    caption: null,
    credit: null,
    allow_download: true,
    download_url: "/download/image-3",
    original_filename: "group-photo.jpg",
  },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value() {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    },
  });
});

describe("PublicGalleryViewer", () => {
  it("opens images in a navigable, keyboard-accessible lightbox", () => {
    render(<PublicGalleryViewer galleryTitle="Member forum" images={images} />);

    fireEvent.click(screen.getByRole("button", { name: "Open image 1 of 3" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Image 1 of 3")).toBeTruthy();
    expect(
      within(dialog).getByRole("link", { name: "Download image 1" }),
    ).toBeTruthy();
    fireEvent(dialog, new Event("close"));
    expect(screen.getByRole("dialog")).toBe(dialog);

    fireEvent.keyDown(dialog, { key: "ArrowRight" });

    expect(within(dialog).getByText("Image 2 of 3")).toBeTruthy();
    expect(
      within(dialog).queryByRole("link", { name: "Download image 2" }),
    ).toBeNull();

    fireEvent.keyDown(dialog, { key: "End" });
    expect(within(dialog).getByText("Image 3 of 3")).toBeTruthy();

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("mounts one photo page at a time and can jump to the last photo", () => {
    const album = Array.from({ length: 181 }, (_, index) => ({
      ...images[0],
      id: `photo-${index + 1}`,
      alt_text: `Forum picture ${index + 1}`,
    }));
    render(<PublicGalleryViewer appearance="dashboard" galleryTitle="Member forum" images={album} />);

    const toolbar = within(
      screen.getByRole("navigation", { name: "Photo pages" }),
    );
    expect(screen.getAllByRole("button", { name: /Open image/ })).toHaveLength(
      18,
    );
    expect(screen.getByRole("status").textContent).toBe("1–18 of 181 photos");
    expect(
      screen
        .getByRole("img", { name: "Forum picture 1" })
        .getAttribute("fetchpriority"),
    ).toBe("high");
    expect(
      screen.queryByRole("button", { name: "Open image 19 of 181" }),
    ).toBeNull();

    fireEvent.click(toolbar.getByRole("button", { name: "Next photo page" }));
    expect(screen.getByRole("status").textContent).toBe("19–36 of 181 photos");
    expect(
      screen.queryByRole("button", { name: "Open image 1 of 181" }),
    ).toBeNull();

    fireEvent.change(toolbar.getByRole("combobox", { name: "Photo page" }), {
      target: { value: "10" },
    });
    expect(screen.getByRole("status").textContent).toBe("181 of 181 photos");
    fireEvent.click(
      screen.getByRole("button", { name: "Open image 181 of 181" }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Home" });
    expect(within(dialog).getByText("Image 1 of 181")).toBeTruthy();
  });

  it("appends photos in the public grid when the visitor scrolls or uses Load more", () => {
    const album = Array.from({ length: 38 }, (_, index) => ({
      ...images[0],
      id: `photo-${index + 1}`,
    }));
    let intersect: (entries: { isIntersecting: boolean }[]) => void;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: typeof intersect) {
        intersect = callback;
      }

      observe() {}
      disconnect() {}
    });
    render(<PublicGalleryViewer galleryTitle="Member forum" images={album} />);

    expect(screen.queryByRole("navigation", { name: "Photo pages" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("18 of 38 photos");
    expect(screen.getAllByRole("button", { name: /Open image/ })).toHaveLength(18);
    const firstPhoto = screen.getByRole("button", { name: "Open image 1 of 38" });

    act(() => intersect([{ isIntersecting: true }]));

    expect(screen.getByRole("status").textContent).toBe("36 of 38 photos");
    expect(screen.getByRole("button", { name: "Open image 1 of 38" })).toBe(firstPhoto);
    expect(screen.getAllByRole("button", { name: /Open image/ })).toHaveLength(36);

    fireEvent.click(screen.getByRole("button", { name: "Load more photos" }));

    expect(screen.getByRole("status").textContent).toBe("38 of 38 photos");
    expect(screen.queryByRole("button", { name: "Load more photos" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open image 38 of 38" }));
    expect(within(screen.getByRole("dialog")).getByText("Image 38 of 38")).toBeTruthy();
  });

  it("keeps a failed viewing request recoverable without leaving the gallery", () => {
    render(<PublicGalleryViewer galleryTitle="Member forum" images={images} />);
    fireEvent.click(screen.getByRole("button", { name: "Open image 1 of 3" }));
    const viewer = within(screen.getByRole("dialog"));
    fireEvent.error(viewer.getByRole("img", { name: "Opening address" }));
    expect(viewer.getByText("Photo unavailable")).toBeTruthy();

    fireEvent.click(viewer.getByRole("button", { name: "Retry photo" }));
    const photo = viewer.getByRole("img", { name: "Opening address" });
    expect(photo.getAttribute("src")).toBe(
      "/api/v1/public/media/image-1?v=w1600&retry=1",
    );
    fireEvent.load(photo);
    expect(viewer.queryByText("Photo unavailable")).toBeNull();
    expect(viewer.getByText("Image 1 of 3")).toBeTruthy();
  });
});
