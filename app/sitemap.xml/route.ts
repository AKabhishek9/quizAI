import { NextRequest } from "next/server";
import { siteOrigin } from "@/lib/public-page-metadata";

export function GET(request: NextRequest) {
  const origin = siteOrigin ?? request.nextUrl.origin;
  const pages = ["/", "/pricing"].map(path => `<url><loc>${new URL(path, origin).href}</loc></url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.join("")}</urlset>`, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
