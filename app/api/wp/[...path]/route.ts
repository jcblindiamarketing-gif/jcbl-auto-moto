import { NextRequest, NextResponse } from "next/server";
import {
  cacheGetFresh,
  cacheGetStale,
  cacheSet,
} from "@/lib/serverCache";

const WORDPRESS_REST_URL = "https://api.jcblautomoto.com/wp-json";
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
const SEARCH_CACHE_TTL_MS = 60 * 1000;

const ALLOWED_ROUTE_PREFIXES = [
  "wp/v2/posts",
  "wp/v2/product",
  "wp/v2/product_cat",
  "jcbl/v1/search",
];

type CachedWordPressResponse = {
  body: string;
  contentType: string;
  total: string | null;
  totalPages: string | null;
};

function isAllowedRoute(route: string): boolean {
  return ALLOWED_ROUTE_PREFIXES.some(
    (prefix) => route === prefix || route.startsWith(`${prefix}/`)
  );
}

function responseFromCache(
  cachedResponse: CachedWordPressResponse,
  cacheStatus: "HIT" | "MISS" | "STALE",
  ttlMs: number
) {
  const ttlSeconds = Math.floor(ttlMs / 1_000);
  const headers = new Headers({
    "Content-Type": cachedResponse.contentType,
    "Cache-Control": `public, max-age=60, s-maxage=${ttlSeconds}, stale-while-revalidate=${ttlSeconds * 6}`,
    "X-Cache": cacheStatus,
  });

  if (cachedResponse.total) {
    headers.set("X-WP-Total", cachedResponse.total);
  }

  if (cachedResponse.totalPages) {
    headers.set("X-WP-TotalPages", cachedResponse.totalPages);
  }

  return new NextResponse(cachedResponse.body, {
    status: 200,
    headers,
  });
}

export async function GET(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ path: string[] }>;
  }
) {
  const { path } = await params;
  const route = path.join("/");

  if (!isAllowedRoute(route)) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const upstreamUrl = new URL(`${WORDPRESS_REST_URL}/${route}`);
  upstreamUrl.search = request.nextUrl.search;

  const ttlMs =
    route === "jcbl/v1/search"
      ? SEARCH_CACHE_TTL_MS
      : DEFAULT_CACHE_TTL_MS;
  const cacheKey = upstreamUrl.toString();
  const freshResponse = cacheGetFresh<CachedWordPressResponse>(
    cacheKey
  );

  if (freshResponse) {
    return responseFromCache(freshResponse, "HIT", ttlMs);
  }

  try {
    const wordpressResponse = await fetch(upstreamUrl, {
      next: { revalidate: Math.floor(ttlMs / 1_000) },
      signal: AbortSignal.timeout(25_000),
    });

    if (!wordpressResponse.ok) {
      throw new Error(
        `WordPress REST API responded with ${wordpressResponse.status}`
      );
    }

    const response = {
      body: await wordpressResponse.text(),
      contentType:
        wordpressResponse.headers.get("content-type") ||
        "application/json",
      total: wordpressResponse.headers.get("X-WP-Total"),
      totalPages: wordpressResponse.headers.get("X-WP-TotalPages"),
    };

    cacheSet(cacheKey, response, ttlMs);

    return responseFromCache(response, "MISS", ttlMs);
  } catch (error) {
    console.error("WordPress REST proxy error:", error);

    const staleResponse = cacheGetStale<CachedWordPressResponse>(
      cacheKey
    );

    if (staleResponse) {
      return responseFromCache(staleResponse, "STALE", ttlMs);
    }

    return NextResponse.json(
      { error: "WordPress REST API connection failed" },
      { status: 502 }
    );
  }
}
