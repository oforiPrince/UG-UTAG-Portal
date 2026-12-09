"use client";

import {
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ExternalLink,
  Mail,
  Phone,
  UserRound,
  X,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";

import {
  formatExecutivePosition,
  publishedExecutiveEmail,
  publishedExecutivePhone,
  type PublicExecutiveProfile,
} from "@/lib/leadership";
import { publicMediaUrl } from "@/lib/public-media";
import { cn, formatPersonName, formatRankForName, humanize, initials } from "@/lib/utils";

type ExecutiveProfileButtonProps = {
  profile: PublicExecutiveProfile;
  className?: string;
};

const SOCIAL_LINK_LABELS: Record<string, string> = {
  facebook: "Facebook",
  linkedin: "LinkedIn",
  twitter: "X / Twitter",
  x: "X / Twitter",
  website: "Personal website",
  personal_website: "Personal website",
};

function safeExternalUrl(value: string) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function formatAppointmentDate(value: string | null) {
  if (!value) return "Not provided";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Not provided";
  return new Intl.DateTimeFormat("en-GH", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function ExecutiveProfileModal({
  profile,
  onDismiss,
}: {
  profile: PublicExecutiveProfile;
  onDismiss: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const affiliation = [
    profile.department_name,
    profile.school_name,
    profile.college_name,
  ].filter((value): value is string => Boolean(value));
  const publicEmail = publishedExecutiveEmail(profile);
  const publicPhone = publishedExecutivePhone(profile);
  const socialLinks = Object.entries(profile.social_links)
    .map(([name, value]) => ({
      name: SOCIAL_LINK_LABELS[name.toLowerCase()] ?? humanize(name),
      url: safeExternalUrl(value),
    }))
    .filter((link): link is { name: string; url: string } => link.url !== null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-describedby={profile.summary ? descriptionId : undefined}
      aria-labelledby={titleId}
      className="m-auto max-h-none w-[calc(100%-2rem)] max-w-[46rem] overflow-hidden rounded-xl bg-white p-0 text-left text-[#172b45] shadow-xl backdrop:bg-[#07182c]/40 backdrop:backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
      onClose={onDismiss}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          dialogRef.current?.close();
        }
      }}
    >
      <div className="flex max-h-[min(85dvh,40rem)] flex-col">
        <header className="flex shrink-0 items-center gap-3 bg-[#172f4d] px-4 py-3 text-white sm:gap-4 sm:px-6 sm:py-4">
          {profile.profile_media_id ? (
            <Image
              alt=""
              className="size-14 shrink-0 rounded-full object-cover sm:size-18"
              height={72}
              src={publicMediaUrl(profile.profile_media_id, "w480")!}
              unoptimized
              width={72}
            />
          ) : (
            <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-white/10 text-lg font-black text-gold sm:size-18 sm:text-xl">
              {initials(profile.full_name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2
              className="display-type text-lg leading-tight wrap-anywhere sm:text-2xl"
              id={titleId}
            >
              {formatPersonName(profile.full_name)}
            </h2>
            <p className="mt-1 text-xs font-semibold text-gold sm:text-sm">
              {profile.is_acting ? "Acting " : ""}
              {formatExecutivePosition(profile.position)}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            aria-label={`Close ${profile.full_name}'s profile`}
            className="grid size-11 shrink-0 self-start place-items-center rounded-md text-white transition hover:bg-white/12 focus-visible:outline-white"
            onClick={() => dialogRef.current?.close()}
            type="button"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <div
          aria-label="Profile details"
          className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 focus-visible:-outline-offset-2 sm:px-6 sm:py-6"
          role="region"
          tabIndex={0}
        >
          {profile.portfolio ? (
            <p className="mb-4 text-sm leading-6 text-muted">{profile.portfolio}</p>
          ) : null}
          {publicEmail || publicPhone ? (
            <div className="mb-5 flex min-w-0 flex-wrap gap-2">
              {publicEmail ? (
                <a
                  className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-line px-3 text-sm font-semibold text-coral hover:bg-panel"
                  href={`mailto:${publicEmail}`}
                >
                  <Mail aria-hidden="true" className="size-4 shrink-0" />
                  <span className="wrap-anywhere">{publicEmail}</span>
                </a>
              ) : null}
              {publicPhone ? (
                <a
                  className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-line px-3 text-sm font-semibold text-coral hover:bg-panel"
                  href={`tel:${publicPhone.replace(/[^\d+]/g, "")}`}
                >
                  <Phone aria-hidden="true" className="size-4 shrink-0" />
                  <span className="wrap-anywhere">{publicPhone}</span>
                </a>
              ) : null}
            </div>
          ) : null}

          <section aria-labelledby={`${titleId}-about`}>
            <h3
              className="flex items-center gap-2 text-sm font-extrabold tracking-wide text-[#172f4d] uppercase"
              id={`${titleId}-about`}
            >
              <UserRound aria-hidden="true" className="size-4 text-coral" />
              About
            </h3>
            {profile.summary ? (
              <p className="mt-3 text-sm leading-6 text-muted" id={descriptionId}>
                {profile.summary}
              </p>
            ) : null}
            {profile.biography_html ? (
              <div
                className="mt-3 text-sm leading-6 text-muted [&_a]:font-bold [&_a]:text-coral [&_a]:underline [&_li]:ml-5 [&_li]:list-disc [&_p+p]:mt-3"
                dangerouslySetInnerHTML={{ __html: profile.biography_html }}
              />
            ) : !profile.summary ? (
              <p className="mt-3 text-sm leading-6 text-muted">
                No public biography has been added yet.
              </p>
            ) : null}
          </section>

          <section
            aria-labelledby={`${titleId}-appointment`}
            className="mt-6 border-t border-line pt-5"
          >
            <h3
              className="flex items-center gap-2 text-sm font-extrabold tracking-wide text-[#172f4d] uppercase"
              id={`${titleId}-appointment`}
            >
              <BriefcaseBusiness
                aria-hidden="true"
                className="size-4 text-coral"
              />
              Appointment details
            </h3>
            <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <div>
                <dt className="text-[.68rem] font-extrabold tracking-wide text-muted uppercase">
                  Academic rank
                </dt>
                <dd className="mt-1 text-sm font-bold text-[#172f4d]">
                  {profile.academic_rank
                    ? formatRankForName(profile.full_name, profile.academic_rank)
                    : "Not provided"}
                </dd>
              </div>
              <div>
                <dt className="text-[.68rem] font-extrabold tracking-wide text-muted uppercase">
                  Term
                </dt>
                <dd className="mt-1 text-sm font-bold text-[#172f4d]">
                  Term {profile.term_number}
                  {profile.is_acting ? " · Acting" : ""}
                </dd>
              </div>
              <div>
                <dt className="text-[.68rem] font-extrabold tracking-wide text-muted uppercase">
                  Appointed
                </dt>
                <dd className="mt-1 flex items-center gap-2 text-sm font-bold text-[#172f4d]">
                  <CalendarDays
                    aria-hidden="true"
                    className="size-4 text-coral"
                  />
                  {formatAppointmentDate(profile.appointed_on)}
                </dd>
              </div>
              <div>
                <dt className="text-[.68rem] font-extrabold tracking-wide text-muted uppercase">
                  Appointment status
                </dt>
                <dd className="mt-1 text-sm font-bold text-[#172f4d]">
                  {profile.is_active ? "Current" : "Past"}
                </dd>
              </div>
            </dl>
          </section>

          {affiliation.length > 0 ? (
            <section
              aria-labelledby={`${titleId}-affiliation`}
              className="mt-6 border-t border-line pt-5"
            >
              <h3
                className="flex items-center gap-2 text-sm font-extrabold tracking-wide text-[#172f4d] uppercase"
                id={`${titleId}-affiliation`}
              >
                <Building2 aria-hidden="true" className="size-4 text-coral" />
                University affiliation
              </h3>
              <p className="mt-4 text-sm leading-7 text-muted">
                {affiliation.join(" · ")}
              </p>
            </section>
          ) : null}

          {socialLinks.length > 0 ? (
            <section
              aria-labelledby={`${titleId}-links`}
              className="mt-6 border-t border-line pt-5"
            >
              <h3
                className="text-sm font-extrabold tracking-wide text-[#172f4d] uppercase"
                id={`${titleId}-links`}
              >
                Professional links
              </h3>
              <div className="mt-4 flex flex-wrap gap-3">
                {socialLinks.map((link) => (
                  <a
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-bold text-[#172f4d] transition hover:border-[#172f4d]/30 hover:bg-[#f5f8fb]"
                    href={link.url}
                    key={`${link.name}-${link.url}`}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {link.name}
                    <ExternalLink aria-hidden="true" className="size-4" />
                  </a>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}

export function ExecutiveProfileButton({
  profile,
  className,
}: ExecutiveProfileButtonProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={triggerRef}
        aria-haspopup="dialog"
        className={cn(
          "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-line px-4 text-sm font-extrabold text-[#172f4d] transition hover:border-[#172f4d]/30 hover:bg-[#f5f8fb]",
          className,
        )}
        onClick={() => setOpen(true)}
        type="button"
      >
        View full profile
        <ArrowUpRight aria-hidden="true" className="size-4" />
      </button>
      {open ? (
        <ExecutiveProfileModal
          onDismiss={() => {
            setOpen(false);
            requestAnimationFrame(() => triggerRef.current?.focus());
          }}
          profile={profile}
        />
      ) : null}
    </>
  );
}
