import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdSlotBanner } from "@/components/public/ad-slot-banner";
import { PublicShell } from "@/components/public/public-shell";
import { publicApi } from "@/lib/api";
import {
  ArticleContent,
  type Article,
  type RelatedArticle,
} from "@/components/public/article-content";

type Page<T> = { items: T[]; total: number };

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await publicApi<Article | null>(
    `/api/v1/public/articles/${encodeURIComponent(slug)}`,
    null,
    { revalidate: false },
  );
  if (!article) return { title: "News" };
  return {
    title: article.title,
    description: article.excerpt || undefined,
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [article, listing] = await Promise.all([
    publicApi<Article | null>(
      `/api/v1/public/articles/${encodeURIComponent(slug)}`,
      null,
      { revalidate: false },
    ),
    publicApi<Page<RelatedArticle>>(
      "/api/v1/public/articles?page_size=6",
      { total: 0, items: [] },
      { revalidate: false },
    ),
  ]);
  if (!article) notFound();

  const related = listing.items
    .filter((item) => item.slug !== article.slug)
    .slice(0, 3);
  return (
    <PublicShell>
      <ArticleContent
        article={article}
        related={related}
        inlineAd={<AdSlotBanner slotKey="content-inline" context="article" />}
      />
    </PublicShell>
  );
}
