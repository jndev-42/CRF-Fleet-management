import type { Metadata, Viewport } from "next";
import { Poppins, Anton, Ultra } from 'next/font/google';
import Link from 'next/link';
import "./globals.css";
import "@/styles/seasons/base.css";
import "@/styles/seasons/vendanges-montmartre.css";
import "@/styles/seasons/halloween.css";
import "@/styles/seasons/noel.css";
import { auth } from "@/auth";
import { ThemeProvider } from "@/components/ThemeProvider";
import { SessionProvider } from "next-auth/react";
import FooterChangelog from "@/components/FooterChangelog";
import { PushProvider } from "@/components/PushProvider";
import Navbar from "@/components/Navbar";
import DemoBanner from "@/components/DemoBanner";
import GuidedTour from "@/components/GuidedTour";
import KonamiEasterEgg from "@/components/KonamiEasterEgg";
import BugReportButton from "@/components/BugReportButton";
import ReferentielChatButton from '@/components/referentiel/ReferentielChatButton';
import LicenseBanner from "@/components/LicenseBanner";
import UlAutoAssign from '@/components/UlAutoAssign';
import UlFeatureRouteGuard from '@/components/UlFeatureRouteGuard';
import CommunicationBanner from "@/components/CommunicationBanner";
import ImpersonationBanner from "@/components/admin/ImpersonationBanner";
import { MenuSettingsProvider } from "@/lib/contexts/MenuSettingsContext";
import { DemoProvider } from "@/lib/contexts/DemoContext";
import { ULProvider } from "@/lib/contexts/ULContext";
import { SeasonalThemeProvider } from "@/lib/contexts/SeasonalThemeContext";

// Les trois polices de la charte, hébergées avec l'appli par next/font :
// Poppins pour le texte, Ultra pour les titres d'écran, Anton pour les intertitres et les chiffres.
const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-poppins',
});
const ultra = Ultra({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-ultra' });
const anton = Anton({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-anton' });

export const metadata: Metadata = {
  title: "Martine | Croix-Rouge Paris 18",
  description: "Martine - Application de compte rendus véhicules et missions pour la Croix-Rouge Française, Unité Locale de Paris 18.",
  manifest: "/manifest.json",
  icons: {
    icon: { url: "/icons/martine-onglet.svg", type: "image/svg+xml" },
    // PNG à fond plein : iOS n'accepte pas le SVG et arrondit lui-même les coins.
    apple: { url: "/icons/martine-apple-180.png", sizes: "180x180" },
  },
  appleWebApp: {
    capable: true,
    title: "Martine",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#19191c",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();
  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || '';
  const roles = session?.user?.roles || [];

  return (
    // `suppressHydrationWarning` sur <html> et non seulement sur <body> :
    // `ThemeProvider` est configuré en `attribute="class"` (plus bas), donc
    // next-themes écrit la classe du thème sur <html> depuis un script inline,
    // AVANT l'hydratation. Le serveur rend `className="…"`, le client relit
    // `className="… dark"` : React signalait l'écart à chaque page. L'attribut
    // ne masque que cet élément-ci, pas ses descendants — un vrai décalage
    // d'hydratation dans l'arbre reste donc signalé.
    <html lang="fr" className={`${poppins.variable} ${ultra.variable} ${anton.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <DemoProvider>
          <DemoBanner />
          <SessionProvider session={session}>
            <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
              <MenuSettingsProvider>
                <SeasonalThemeProvider>
                <ULProvider>
                <PushProvider vapidPublicKey={vapidPublicKey}>
                <div className="app-container" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
                  <Navbar user={session?.user} />
                  {session?.user && <ImpersonationBanner />}
                  {session?.user && <LicenseBanner />}
                  {session?.user && <UlAutoAssign />}
                  {session?.user && <UlFeatureRouteGuard />}
                  <CommunicationBanner />
                  <main id="main-content" className="main-content" role="main" style={{ flexGrow: 1 }}>
                    {children}
                  </main>
                  {session?.user && <GuidedTour roles={roles} />}
                  {session?.user && <KonamiEasterEgg />}
                  {session?.user && <ReferentielChatButton />}
                  {session?.user && <BugReportButton />}
                  <footer role="contentinfo" style={{
                    textAlign: 'center',
                    padding: '24px 16px',
                    fontSize: '12px',
                    color: 'var(--text-tertiary)',
                    borderTop: '1px solid var(--border-primary)',
                    marginTop: 'auto'
                  }}>
                    <div>
                      © 2026 - Jean-Noël DURAND pour le compte de la Croix Rouge (unité locale de Paris 18). Tous droits réservés.
                      {" - "}
                      <Link href="/mentions-legales" style={{ color: 'var(--text-secondary)', textDecoration: 'underline' }}>
                        Mentions Légales
                      </Link>
                    </div>
                    <FooterChangelog />
                  </footer>
                </div>
                </PushProvider>
                </ULProvider>
                </SeasonalThemeProvider>
              </MenuSettingsProvider>
            </ThemeProvider>
          </SessionProvider>
        </DemoProvider>
      </body>
    </html>
  );
}
