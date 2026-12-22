
import type { Metadata } from "next";
import Home from "@/components/Home";
import { getCategories } from "@/lib/getCategories";
import { cleanWpmString } from "@/lib/metadata";
import { homeLocalBusinessSchema } from "@/lib/homeLocalBusinessSchema";
import {
  getYoastSEO,
  getYoastRobots,
} from "@/lib/yoast";

const FRONTEND_URL = "https://www.jcblautomoto.com";

export async function generateMetadata(): Promise<Metadata> {
  const fallbackCanonical = `${FRONTEND_URL}/`;

  // Get homepage robots directives from custom WordPress API.
  const robots = await getYoastRobots("home");

  try {
    const seo = await getYoastSEO(
      "https://api.jcblautomoto.com/"
    );

    if (!seo?.json) {
      return {
        title: "JCBL Auto Moto",
        description: "",
        alternates: {
          canonical: fallbackCanonical,
        },
        robots,
      };
    }

    // Clean multilingual tags from Yoast SEO fields.
    const cleanDescription = cleanWpmString(
      seo.json.description
    );

    const cleanOgTitle =
      cleanWpmString(seo.json.og_title) ||
      cleanWpmString(seo.json.title) ||
      "JCBL Auto Moto";

    const cleanOgDescription =
      cleanWpmString(seo.json.og_description) ||
      cleanDescription;

    const cleanTwitterDescription =
      cleanWpmString(seo.json.twitter_description) ||
      cleanOgDescription ||
      cleanDescription;

    return {
      title: seo.json.title || "JCBL Auto Moto",

      description: cleanDescription,

      alternates: {
        canonical: fallbackCanonical,
      },

      // Robots directives controlled by Yoast Advanced.
      robots,

      openGraph: {
        title: cleanOgTitle,
        description: cleanOgDescription,
        url: fallbackCanonical,
        siteName:
          seo.json.og_site_name ||
          "JCBL Auto Moto",
        type: "website",
      },

      twitter: {
        card:
          seo.json.twitter_card ||
          "summary_large_image",
        description: cleanTwitterDescription,
      },
    };

  } catch (error) {
    console.error(
      "Homepage SEO fetch failed:",
      error
    );

    return {
      title: "JCBL Auto Moto",
      description: "",
      alternates: {
        canonical: fallbackCanonical,
      },
      robots,
    };
  }
}

export default async function Page() {
  const categories = await getCategories();

  return (
    <>
      {/* Homepage-only LocalBusiness structured data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(homeLocalBusinessSchema).replace(/</g, "\\u003c"),
        }}
      />

      <Home categories={categories} />
    </>
  );
}
