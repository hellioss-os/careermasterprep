import type { Metadata, Viewport } from "next";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { ServiceWorker } from "@/components/shell/service-worker";

const sans = Public_Sans({ subsets: ["latin"], variable: "--font-public-sans", display: "swap" });
const title = Source_Serif_4({ subsets: ["latin"], variable: "--font-source-serif", display: "swap", weight: ["600"] });

export const metadata: Metadata = {
  title: { default: "MasterPrep Career", template: "%s | MasterPrep Career" },
  description: "Track applications, tailor truthful CVs and practise case interviews in one place.",
  applicationName: "MasterPrep Career",
  appleWebApp: { capable: true, title: "MasterPrep", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#172b4d", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${title.variable}`}>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
