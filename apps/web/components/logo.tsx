import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

type LogoSurface = "light" | "dark" | "theme";

function LogoImage({
  alt,
  surface,
  className,
  loading = "eager",
}: {
  alt: string;
  surface: Exclude<LogoSurface, "theme">;
  className?: string;
  loading?: "eager" | "lazy";
}) {
  const inverse = surface === "dark";

  return (
    <span
      className={cn(
        "brand-artwork relative inline-block max-w-full",
        inverse && "brand-artwork-inverse",
        className,
      )}
    >
      <Image
        src={inverse ? "/brand/logo-white.png" : "/brand/logo-blue.png"}
        alt={alt}
        width={inverse ? 1128 : 1099}
        height={inverse ? 221 : 227}
        loading={loading}
        unoptimized
        className="block h-auto w-full"
      />
    </span>
  );
}

export function LogoArtwork({
  alt = "University Teachers Association of Ghana, University of Ghana Branch",
  surface = "theme",
  className,
}: {
  alt?: string;
  surface?: LogoSurface;
  className?: string;
}) {
  if (surface !== "theme") {
    return <LogoImage alt={alt} surface={surface} className={className} />;
  }

  return (
    <span className={cn("block max-w-full", className)}>
      <LogoImage
        alt={alt}
        surface="light"
        className="block w-full dark:hidden"
      />
      <LogoImage
        alt={alt}
        surface="dark"
        className="hidden w-full dark:block"
        loading="lazy"
      />
    </span>
  );
}

export function Logo({
  surface = "theme",
  compact = false,
}: {
  surface?: LogoSurface;
  compact?: boolean;
}) {
  return (
    <Link
      href="/"
      className="inline-flex shrink-0 items-center"
      aria-label="UG UTAG home"
    >
      <LogoArtwork
        surface={surface}
        className={compact ? "w-48" : "w-52 sm:w-56"}
      />
    </Link>
  );
}
