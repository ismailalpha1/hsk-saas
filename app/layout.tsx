import "./globals.css";
export const metadata = {
  title: "Xuevia",
  description: "A clearer path to real-life Chinese.",
  icons: {
    icon: [
      { url: "/assets/favicons/favicon.svg", type: "image/svg+xml" },
      { url: "/assets/favicons/favicon.ico", sizes: "any" },
      { url: "/assets/app-icons/xuevia-app-dark-192.png", sizes: "192x192", type: "image/png" },
      { url: "/assets/app-icons/xuevia-app-dark-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/assets/app-icons/xuevia-app-light-180.png",
  },
  openGraph: {
    title: "Xuevia",
    description: "A clearer path to real-life Chinese.",
    images: ["/assets/social/xuevia-social-cover-1500x500.png"],
    type: "website",
  },
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
