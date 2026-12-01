import "./globals.css";
export const metadata = {
  title: "Xuevia",
  description: "A clearer path to real-life Chinese.",
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
