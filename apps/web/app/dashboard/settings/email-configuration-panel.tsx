"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { type FormEvent, useState } from "react";

import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";

type EmailConfiguration = {
  sender_email: string;
  sender_name: string;
  relay_host: string | null;
  relay_port: number;
  relay_ready: boolean;
  configured: boolean;
  test_recipient: string | null;
};

const endpoint = "/api/v1/admin/integrations/email";
const queryKey = ["settings", "email-configuration"];
const inputClassName =
  "min-h-11 w-full rounded-lg border border-line bg-panel px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-coral disabled:opacity-60 sm:text-sm";

export function EmailConfigurationPanel() {
  const configuration = useQuery({
    queryKey,
    queryFn: () => api<EmailConfiguration>(endpoint),
    retry: false,
  });

  return (
    <section aria-labelledby="email-configuration-heading">
      <Card className="overflow-hidden">
        <h2
          id="email-configuration-heading"
          className="border-b border-line px-4 py-3 text-lg font-semibold tracking-tight sm:px-5"
        >
          Email setup
        </h2>
        {configuration.isPending ? (
          <DashboardLoading label="Loading email setup…" />
        ) : configuration.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <p role="status" className="text-sm text-muted">Email setup could not be loaded.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void configuration.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <EmailConfigurationForm configuration={configuration.data} />
        )}
      </Card>
    </section>
  );
}

function EmailConfigurationForm({ configuration }: { configuration: EmailConfiguration }) {
  const queryClient = useQueryClient();
  const [senderEmail, setSenderEmail] = useState(configuration.sender_email);
  const [senderName, setSenderName] = useState(configuration.sender_name);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [action, setAction] = useState<"save" | "test" | null>(null);
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);
  const { configured, relay_ready: relayReady, test_recipient: testRecipient } = configuration;
  const dirty =
    senderEmail !== configuration.sender_email ||
    senderName !== configuration.sender_name ||
    Boolean(username || password);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action || !relayReady) return;
    setAction("save");
    setFeedback(null);
    try {
      const result = await api<EmailConfiguration>(endpoint, {
        method: "PUT",
        body: {
          sender_email: senderEmail,
          sender_name: senderName,
          username: username || null,
          password: password || null,
        },
      });
      queryClient.setQueryData(queryKey, result);
      setSenderEmail(result.sender_email);
      setSenderName(result.sender_name);
      setUsername("");
      setPassword("");
      setFeedback({ error: false, message: "Email settings saved." });
      void queryClient.invalidateQueries({ queryKey: ["settings", "integration-status"] });
      void queryClient.invalidateQueries({ queryKey: ["public", "capabilities"] });
    } catch (error) {
      setFeedback({
        error: true,
        message: error instanceof Error ? error.message : "Email settings could not be saved.",
      });
    } finally {
      setAction(null);
    }
  }

  async function sendTest() {
    if (action || dirty || !relayReady || !configured || !testRecipient) return;
    setAction("test");
    setFeedback(null);
    try {
      const result = await api<{ message: string }>(`${endpoint}/test`, { method: "POST" });
      setFeedback({ error: false, message: result.message });
    } catch (error) {
      setFeedback({
        error: true,
        message: error instanceof Error ? error.message : "The test email could not be sent.",
      });
    } finally {
      setAction(null);
    }
  }

  return (
    <>
    <form aria-label="Email settings" onSubmit={save} className="grid gap-4 px-4 py-4 sm:px-5">
      <p className="text-sm text-muted">
        {relayReady ? (
          <>SMTP relay <span className="font-medium text-ink">{configuration.relay_host}:{configuration.relay_port}</span></>
        ) : (
          "Configure an SMTP relay with STARTTLS in the deployment to enable email setup."
        )}
      </p>
      <fieldset disabled={!relayReady || action !== null} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Sender identity</legend>
        <label className="grid gap-1.5 text-sm font-medium">
          Sender name
          <input
            className={inputClassName}
            value={senderName}
            onChange={(event) => setSenderName(event.target.value)}
            maxLength={120}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Sender email
          <input
            className={inputClassName}
            type="email"
            value={senderEmail}
            onChange={(event) => setSenderEmail(event.target.value)}
            maxLength={254}
            required
          />
        </label>
      </fieldset>
      <fieldset disabled={!relayReady || action !== null} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">SMTP credentials</legend>
        <label className="grid gap-1.5 text-sm font-medium">
          SMTP username
          <input
            className={inputClassName}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            maxLength={320}
            required={!configured || Boolean(password)}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          SMTP password
          <input
            className={inputClassName}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            maxLength={1024}
            required={!configured || Boolean(username)}
          />
        </label>
      </fieldset>
      {configured && relayReady && (
        <p className="text-sm text-muted">Leave both SMTP fields blank to keep the saved credentials.</p>
      )}
      <div>
        <Button type="submit" disabled={!dirty || !relayReady || action !== null}>
          {action === "save" ? "Saving…" : "Save email settings"}
        </Button>
      </div>
    </form>
    <section aria-label="Test email delivery" className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-panel px-4 py-4 sm:px-5">
      <div>
        <h3 className="text-sm font-semibold">Test delivery</h3>
        <p className="mt-1 text-sm text-muted">
          {dirty ? "Save your email settings to test delivery." : testRecipient
            ? <>Test emails go to <span className="break-all font-medium text-ink">{testRecipient}</span>.</>
            : "Verify your account email to send a test."}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={!relayReady || !configured || !testRecipient || dirty || action !== null}
        onClick={() => void sendTest()}
      >
        <Send aria-hidden="true" className="size-4" />
        {action === "test" ? "Sending…" : "Send test email"}
      </Button>
    </section>
      {feedback && (
        <p
          role={feedback.error ? "alert" : "status"}
          className={feedback.error ? "px-4 py-3 text-sm text-red-700 dark:text-red-300 sm:px-5" : "px-4 py-3 text-sm font-medium text-ink sm:px-5"}
        >
          {feedback.message}
        </p>
      )}
    </>
  );
}
