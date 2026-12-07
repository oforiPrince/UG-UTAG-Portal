import type { Metadata } from "next";
import { Suspense } from "react";

import { LogoArtwork } from "@/components/logo";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Member sign in" };

export default function LoginPage() {
  return (
    <main
      id="main-content"
      className="relative isolate grid min-h-svh min-w-0 place-items-center overflow-x-clip bg-paper px-4 py-8 text-ink before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:bg-[radial-gradient(ellipse_at_50%_12%,#fffbf1,transparent_60%),linear-gradient(155deg,#f7f8fb_10%,#e9f0f8)] sm:px-8 sm:py-12 dark:[--coral:var(--sky)] dark:before:bg-[radial-gradient(ellipse_at_50%_12%,#1d2d43,transparent_60%),linear-gradient(155deg,#101b2b_10%,#080f1b)]"
    >
      <section
        aria-labelledby="sign-in-title"
        className="w-full max-w-[27rem] rounded-[1.75rem] border border-line bg-paper px-6 py-8 shadow-[0_24px_64px_-28px_rgba(23,43,69,0.3),0_2px_6px_rgba(23,43,69,0.04)] sm:px-10 sm:py-10 dark:bg-[#121f32] dark:shadow-[0_24px_64px_-24px_rgba(0,0,0,0.65)]"
      >
        <h1 id="sign-in-title" className="sr-only">
          Member sign in
        </h1>
        <LogoArtwork
          alt="UTAG UG"
          className="mx-auto mb-8 w-60 sm:mb-9 sm:w-64"
        />
        <p className="mb-6 text-center text-sm leading-6 text-muted">
          Sign in to your member dashboard, documents, events, and association
          communications.
        </p>
        <Suspense fallback={<div aria-hidden="true" className="h-64" />}>
          <LoginForm />
        </Suspense>
      </section>
    </main>
  );
}
