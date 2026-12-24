import type { MetadataRoute } from "next";
import { DOCUMENTOS_LEGALES, LEGAL_VERSION } from "@/lib/legal/empresa";

const BASE = process.env.NEXT_PUBLIC_APP_URL || "https://management.sophiagrouph.com";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${BASE}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${BASE}/demo`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${BASE}/login`, changeFrequency: "yearly", priority: 0.4 },
    ...DOCUMENTOS_LEGALES.map((d) => ({ url: `${BASE}${d.ruta}`, lastModified: LEGAL_VERSION, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
