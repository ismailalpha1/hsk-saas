import "./globals.css";
export const metadata = { title: "HSK Learn", description: "Learn Chinese HSK 1-6 in English, Arabic or French" };
export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
