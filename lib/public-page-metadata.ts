import type { Metadata } from "next";

// A custom domain takes precedence over Vercel's stable production domain.
const origin = process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);

export const siteOrigin = origin ? new URL(origin).origin : undefined;

export function publicPageMetadata(path: string, title: string, description: string): Metadata {
  const url = siteOrigin && new URL(path, siteOrigin).href;
  return {
    title: { absolute: title },
    description,
    robots: { index: true, follow: true },
    alternates: url ? { canonical: url } : undefined,
    openGraph: { type: "website", siteName: "QuizAI", locale: "en_US", title, description, url },
    twitter: { card: "summary", title, description },
  };
}
