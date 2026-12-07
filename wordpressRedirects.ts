export type WordPressRedirect = {
  source: string;
  target: string;
  statusCode?: number;
  matchType?: string;
  regex?: boolean;
};

type WordPressRedirectResponse = {
  redirects: WordPressRedirect[];
};

const WORDPRESS_REDIRECT_API =
  "https://api.jcblautomoto.com/wp-json/headless/v1/redirects";

const REDIRECT_CACHE_TTL_MS = 10 * 60 * 1000;

let cachedRedirects: WordPressRedirect[] | null = null;
let redirectsExpireAt = 0;
let refreshPromise: Promise<WordPressRedirect[]> | null = null;

async function refreshRedirects(): Promise<WordPressRedirect[]> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(WORDPRESS_REDIRECT_API, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(4_000),
      });

      const contentType =
        response.headers.get("content-type") || "";

      if (!response.ok) {
        console.error(
          "WordPress redirect API failed:",
          response.status
        );

        return cachedRedirects ?? [];
      }

      if (
        !contentType
          .toLowerCase()
          .includes("application/json")
      ) {
        console.error(
          "WordPress redirect API returned non-JSON content:",
          contentType
        );

        return cachedRedirects ?? [];
      }

      let data: unknown;

      try {
        data = await response.json();
      } catch (error) {
        console.error(
          "WordPress redirect API returned invalid JSON:",
          error
        );

        return cachedRedirects ?? [];
      }

      if (
        !data ||
        typeof data !== "object" ||
        !("redirects" in data) ||
        !Array.isArray(data.redirects)
      ) {
        console.error("Invalid redirect API format:", data);

        return cachedRedirects ?? [];
      }

      const apiData = data as WordPressRedirectResponse;

      const validRedirects = apiData.redirects.filter(
        (redirect) => {
          return (
            redirect &&
            typeof redirect.source === "string" &&
            typeof redirect.target === "string" &&
            redirect.source.trim() !== "" &&
            redirect.target.trim() !== ""
          );
        }
      );

      cachedRedirects = validRedirects;
      redirectsExpireAt = Date.now() + REDIRECT_CACHE_TTL_MS;

      return cachedRedirects;
    } catch (error) {
      console.error("WordPress redirect fetch error:", error);

      return cachedRedirects ?? [];
    }
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function getWordPressRedirects(): Promise<
  WordPressRedirect[]
> {
  if (cachedRedirects && Date.now() < redirectsExpireAt) {
    return cachedRedirects;
  }

  if (cachedRedirects) {
    void refreshRedirects();
    return cachedRedirects;
  }

  return refreshRedirects();
}
