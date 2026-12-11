import "./globals.css";
import type { Metadata, Viewport } from "next";
import StructuredData from "@/components/StructuredData";
import { getSiteUrl, SOCIAL_IMAGE_PATH } from "@/lib/seo";

const siteName = "Xuevia";
const siteDescription =
  "Learn Chinese with structured HSK vocabulary, practical dialogues, flashcards, quizzes and personalized learning tools. Start learning with Xuevia.";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "Learn Chinese Online | Xuevia",
    template: "%s | Xuevia",
  },
  description: siteDescription,
  robots: { index: false, follow: false },
  applicationName: siteName,
  keywords: [
    "learn Chinese online",
    "HSK vocabulary",
    "Chinese dialogues",
    "Chinese flashcards",
    "Chinese quizzes",
  ],
  icons: {
    icon: [
      { url: "/assets/favicons/favicon.svg", type: "image/svg+xml" },
      { url: "/assets/favicons/favicon.ico", sizes: "any" },
      { url: "/assets/app-icons/xuevia-app-dark-192.png", sizes: "192x192", type: "image/png" },
      { url: "/assets/app-icons/xuevia-app-dark-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/assets/app-icons/xuevia-app-light-180.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    url: getSiteUrl(),
    siteName,
    title: "Learn Chinese Online | Xuevia",
    description: siteDescription,
    locale: "en_US",
    images: [{
      url: getSiteUrl(SOCIAL_IMAGE_PATH),
      width: 1200,
      height: 630,
      alt: "Xuevia — Learn Chinese for the moments that matter.",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Learn Chinese Online | Xuevia",
    description: siteDescription,
    images: [getSiteUrl(SOCIAL_IMAGE_PATH)],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${getSiteUrl()}#organization`,
  name: siteName,
  url: getSiteUrl(),
  logo: getSiteUrl("/assets/app-icons/xuevia-app-dark-512.png"),
};

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${getSiteUrl()}#website`,
  name: siteName,
  url: getSiteUrl(),
  publisher: { "@id": `${getSiteUrl()}#organization` },
  inLanguage: ["en", "fr", "ar"],
};

const softwareApplication = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${getSiteUrl()}#software`,
  name: siteName,
  url: getSiteUrl(),
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  description:
    "A Chinese-learning web application with HSK vocabulary, practical dialogues, flashcards, quizzes, spaced review, and learning progress.",
  provider: { "@id": `${getSiteUrl()}#organization` },
};

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <StructuredData data={organization} />
        <StructuredData data={website} />
        <StructuredData data={softwareApplication} />
        {children}
      </body>
    </html>
  );
}
