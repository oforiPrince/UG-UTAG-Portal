"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider, useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";

import { RealtimeProvider } from "@/components/realtime-provider";
import { ServiceWorkerRegistration } from "@/components/service-worker-registration";

function BrowserThemeColor() {
  const { theme } = useTheme();

  useEffect(() => {
    if (theme !== "light" && theme !== "dark") return;

    const deviceColor = document.head.querySelector<HTMLMetaElement>(
      `meta[name="theme-color"][media="(prefers-color-scheme: ${theme})"]`,
    )?.content;
    if (!deviceColor) return;

    const override = document.createElement("meta");
    override.name = "theme-color";
    override.content = deviceColor;
    // The first matching tag takes priority over the device-based tags.
    document.head.prepend(override);
    return () => override.remove();
  }, [theme]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: true,
            retry: 2,
          },
        },
      }),
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <BrowserThemeColor />
      <QueryClientProvider client={queryClient}>
        <RealtimeProvider>{children}</RealtimeProvider>
        <ServiceWorkerRegistration />
        <Toaster richColors closeButton position="top-right" />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
