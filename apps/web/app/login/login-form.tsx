"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { dashboardReturnTo } from "@/lib/dashboard-paths";

const schema = z.object({ email: z.email(), password: z.string().min(1) });
type Values = z.infer<typeof schema>;
type AuthResponse = {
  user: {
    must_change_password: boolean;
    must_complete_executive_profile: boolean;
  };
};
const input =
  "h-[3.25rem] w-full rounded-xl border bg-[#fafbfd] px-4 text-base transition-[border-color,box-shadow,background-color] [--line:#8393a8] focus:bg-white focus:ring-2 focus:ring-coral/20 focus:[--line:var(--coral)] aria-invalid:[--line:#dc2626] dark:bg-[#0e1829] dark:[--line:#687f9d] dark:focus:bg-[#0c1625] dark:aria-invalid:[--line:#fb7185]";

export function LoginForm() {
  const [show, setShow] = useState(false);
  const router = useRouter();
  const search = useSearchParams();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });
  const submit = handleSubmit(async (values) => {
    try {
      const session = await api<AuthResponse>("/api/v1/auth/login", {
        method: "POST",
        body: values,
      });
      const next = search.get("next");
      const destination = session.user.must_change_password
        ? "/dashboard/profile?password=required"
        : session.user.must_complete_executive_profile
          ? "/dashboard/profile?executive=required"
          : dashboardReturnTo(next, "/dashboard");
      router.replace(destination);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sign in failed");
    }
  });
  return (
    <form className="grid gap-5" onSubmit={submit} noValidate>
      <div className="grid gap-2">
        <label htmlFor="login-email" className="text-sm font-semibold">
          Email
        </label>
        <input
          id="login-email"
          className={input}
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          required
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "login-email-error" : undefined}
          {...register("email")}
        />
        {errors.email && (
          <p id="login-email-error" className="text-xs font-medium text-red-700 dark:text-red-300">
            Enter a valid email
          </p>
        )}
      </div>
      <div className="grid gap-2">
        <label htmlFor="login-password" className="text-sm font-semibold">
          Password
        </label>
        <div className="relative">
          <input
            id="login-password"
            className={`${input} pr-14`}
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password ? "login-password-error" : undefined
            }
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShow((value) => !value)}
            className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink focus-visible:outline-coral"
            aria-controls="login-password"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
          </button>
        </div>
        {errors.password && (
          <p
            id="login-password-error"
            className="text-xs font-medium text-red-700 dark:text-red-300"
          >
            Enter your password
          </p>
        )}
      </div>
      <Button
        className="mt-1 h-[3.25rem] w-full rounded-xl focus-visible:outline-coral motion-reduce:transition-none motion-reduce:hover:translate-y-0"
        type="submit"
        disabled={isSubmitting}
        aria-busy={isSubmitting}
      >
        {isSubmitting && (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        )}
        {isSubmitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
