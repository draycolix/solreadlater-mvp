import { NextRequest, NextResponse } from "next/server";

/**
 * Article fetch API - bypasses CORS for client-side URL fetching.
 * Two modes:
 * - ?url=X&mode=title  → return just the page title (for bookmark form)
 * - ?url=X&mode=full   → return extracted article body (text only, no HTML)
 *
 * Server-side fetch avoids browser CORS. We use a custom text extractor
 * based on common HTML patterns (no external dep = small bundle).
 */

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
}

function extractTitle(html: string): string | null {
  // Try <title> first
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    return decodeHtmlEntities(titleMatch[1].trim());
  }
  // Fallback to og:title
  const ogMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i);
  if (ogMatch) return decodeHtmlEntities(ogMatch[1].trim());
  return null;
}

function extractArticleText(html: string): string {
  // Remove script/style/nav/footer/header/aside
  let cleaned = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, "")
    .replace(/<footer\b[\s\S]*?<\/footer>/gi, "")
    .replace(/<header\b[\s\S]*?<\/header>/gi, "")
    .replace(/<aside\b[\s\S]*?<\/aside>/gi, "");

  // Try to find <article> or <main> content
  const articleMatch = cleaned.match(/<article\b[\s\S]*?<\/article>/i);
  const mainMatch = cleaned.match(/<main\b[\s\S]*?<\/main>/i);
  let body = articleMatch?.[0] || mainMatch?.[0] || cleaned;

  // Strip remaining tags
  const text = body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return decodeHtmlEntities(text).slice(0, 50000); // cap at 50KB
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const url = searchParams.get("url");
  const mode = searchParams.get("mode") || "title";

  if (!url) {
    return NextResponse.json({ error: "url required" }, { status: 400 });
  }

  // Validate URL
  let parsed: URL;
  try {
    parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return NextResponse.json({ error: "invalid protocol" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "invalid url" }, { status: 400 });
  }

  try {
    // Fetch with timeout + realistic UA + accept header
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: controller.signal,
      redirect: "follow",
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return NextResponse.json({ error: `upstream ${res.status}` }, { status: 502 });
    }

    const html = await res.text();

    if (mode === "title") {
      const title = extractTitle(html);
      return NextResponse.json({ title: title || url, url });
    }

    if (mode === "full") {
      const title = extractTitle(html);
      const body = extractArticleText(html);
      return NextResponse.json({
        title: title || url,
        body,
        size: body.length,
        url,
      });
    }

    return NextResponse.json({ error: "invalid mode" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "fetch failed", fallback: { title: url } },
      { status: 200 }, // Return 200 with fallback so client can degrade gracefully
    );
  }
}
