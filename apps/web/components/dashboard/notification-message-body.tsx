export function NotificationMessageBody({ html }: { html: string }) {
  return (
    <div
      className="mt-1 text-xs leading-6 text-muted [overflow-wrap:anywhere] [&_a]:font-bold [&_a]:text-coral [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-gold [&_blockquote]:pl-3 [&_li]:ml-4 [&_li]:list-disc [&_p+p]:mt-2"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
