import type { Metadata, Viewport } from "next";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/kaushan-script/400.css";
import "@fontsource/anton/400.css";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import "./globals.css";
import { SkyBackground } from "@/components/sky-background";
import { INSTALL_SCRIPT } from "@/lib/install-script";

export const metadata: Metadata = {
  title: "Bingo de la Mort",
  description: "Le jeu privé de la ligue.",
  appleWebApp: { capable: true, title: "Bingo", statusBarStyle: "black" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#060920",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full">
        <script dangerouslySetInnerHTML={{ __html: INSTALL_SCRIPT }} />
        <SkyBackground />
        <div className="relative z-10 mx-auto min-h-dvh w-full max-w-[480px] d:max-w-none">{children}</div>
      </body>
    </html>
  );
}
