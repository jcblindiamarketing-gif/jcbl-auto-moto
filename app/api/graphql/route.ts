import { NextResponse } from "next/server";
import {
  cacheGetFresh,
  cacheGetStale,
  cacheSet,
} from "@/lib/serverCache";

const WORDPRESS_GRAPHQL_URL =
  "https://api.jcblautomoto.com/graphql";
const CACHE_TTL_MS = 10 * 60 * 1000;

type CachedGraphQLResponse = {
  body: string;
  contentType: string;
};

function graphqlResponse(
  cachedResponse: CachedGraphQLResponse,
  cacheStatus: "HIT" | "MISS" | "STALE"
) {
  return new NextResponse(cachedResponse.body, {
    status: 200,
    headers: {
      "Content-Type": cachedResponse.contentType,
      "X-Cache": cacheStatus,
    },
  });
}

function isMutation(query: unknown): boolean {
  return (
    typeof query === "string" &&
    /^\s*(?:#[^\n]*\n\s*)*mutation\b/i.test(query)
  );
}

export async function POST(request: Request) {
  let bodyText: string;
  let body: { query?: unknown };

  try {
    bodyText = await request.text();
    body = JSON.parse(bodyText) as { query?: unknown };
  } catch {
    return NextResponse.json(
      {
        errors: [
          {
            message: "Invalid GraphQL request body",
          },
        ],
      },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      {
        errors: [
          {
            message: "Invalid GraphQL request body",
          },
        ],
      },
      { status: 400 }
    );
  }

  const freshResponse = cacheGetFresh<CachedGraphQLResponse>(
    bodyText
  );

  if (freshResponse) {
    return graphqlResponse(freshResponse, "HIT");
  }

  try {
    const wordpressResponse = await fetch(WORDPRESS_GRAPHQL_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: bodyText,
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });

    const responseText = await wordpressResponse.text();

    if (!wordpressResponse.ok) {
      throw new Error(
        `WordPress GraphQL API responded with ${wordpressResponse.status}`
      );
    }

    let responseJson: unknown;

    try {
      responseJson = JSON.parse(responseText);
    } catch {
      throw new Error("WordPress GraphQL API returned invalid JSON");
    }

    const response = {
      body: responseText,
      contentType:
        wordpressResponse.headers.get("content-type") ||
        "application/json",
    };

    if (
      !isMutation(body.query) &&
      responseJson &&
      typeof responseJson === "object" &&
      "data" in responseJson &&
      responseJson.data !== null
    ) {
      cacheSet(bodyText, response, CACHE_TTL_MS);
    }

    return graphqlResponse(response, "MISS");
  } catch (error) {
    console.error("WordPress GraphQL proxy error:", error);

    const staleResponse = cacheGetStale<CachedGraphQLResponse>(
      bodyText
    );

    if (staleResponse) {
      return graphqlResponse(staleResponse, "STALE");
    }

    return NextResponse.json(
      {
        errors: [
          {
            message: "WordPress GraphQL API connection failed",
          },
        ],
      },
      {
        status: 502,
      }
    );
  }
}
