import type { Metadata } from "next";
import StructuredData from "@/components/StructuredData";
import { createPageMetadata, getSiteUrl } from "@/lib/seo";

const title = "Practical Chinese Dialogues for Everyday Situations";
const description =
  "Practice real-life Chinese with 15 HSK 1–3 dialogues, pinyin, translations, key vocabulary, quizzes, and sentence-building exercises.";

export const metadata: Metadata = createPageMetadata({
  title,
  description,
  path: "/dialogues",
});

export default function DialoguesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StructuredData
        data={{
          "@context": "https://schema.org",
          "@type": "LearningResource",
          name: title,
          description,
          url: getSiteUrl("/dialogues"),
          learningResourceType: "Interactive Chinese dialogue practice",
          educationalLevel: "HSK 1–3",
          inLanguage: ["en", "fr", "ar", "zh"],
          provider: { "@id": `${getSiteUrl("/")}#organization` },
        }}
      />
      {children}
    </>
  );
}
