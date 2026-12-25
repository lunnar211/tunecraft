import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

const ROUTES = ["", "/create", "/explore", "/learn", "/voice", "/lyrics", "/privacy", "/terms"];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((route) => ({
    url: `${BRAND.url}${route}`,
    changeFrequency: "weekly" as const,
    priority: route === "" ? 1 : 0.7,
  }));
}
