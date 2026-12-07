"use client";

import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function ErrorPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5 text-center">
      <div>
        <AlertTriangle aria-hidden="true" className="mx-auto size-8 text-coral" />
        <h1 className="display-type mt-6 text-6xl">Something interrupted the page.</h1>
        <p className="mt-4 text-sm text-muted">Reload this page to try again.</p>
        <Button className="mt-7" onClick={() => window.location.reload()}>
          Reload page
        </Button>
      </div>
    </main>
  );
}
