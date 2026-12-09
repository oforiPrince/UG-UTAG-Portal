"use client";

/**
 * Legacy PDF.js build includes polyfills for APIs like
 * Map.prototype.getOrInsertComputed that modern builds assume.
 */
import { GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

export * from "pdfjs-dist/legacy/build/pdf.mjs";
