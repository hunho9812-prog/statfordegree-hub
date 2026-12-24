import type { Metadata } from "next";
import "./globals.css";
import DarkModeSync from "@/components/DarkModeSync";
import SupabaseInit from "@/components/SupabaseInit";
import { AuthProvider } from "@/components/AuthProvider";
import ConditionalLayout from "@/components/ConditionalLayout";

export const metadata: Metadata = {
  title: "Statfordegree Hub",
  description: "팀 지식관리 시스템 — 업무 메뉴얼 & 업무 관리",
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>📚</text></svg>",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Besley:ital,wght@0,500;0,700;1,500&family=Noto+Serif+KR:wght@500;700&family=Gothic+A1:wght@400;500;700;900&family=Spline+Sans+Mono:wght@400;500&display=swap"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var s = JSON.parse(localStorage.getItem('statfordegree-hub-storage') || '{}');
                if (s.state && s.state.darkMode) {
                  document.documentElement.classList.add('dark');
                }
              } catch(e) {}
            `,
          }}
        />
      </head>
      <body className="bg-white dark:bg-[#191919] text-[#37352f] dark:text-[#e6e6e4] antialiased">
        <DarkModeSync />
        <AuthProvider>
          <SupabaseInit />
          <ConditionalLayout>{children}</ConditionalLayout>
        </AuthProvider>
      </body>
    </html>
  );
}
