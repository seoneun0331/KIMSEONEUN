import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

// 구글 Inter 폰트 설정
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

// SEO 최적화를 위한 글로벌 메타데이터 정의
export const metadata: Metadata = {
  title: "나만의 교육용 웹앱 - EduPlatform Boilerplate",
  description: "Next.js 15와 Tailwind CSS v4 기반의 초경량, 초고속 교육용 웹 서비스 기본 뼈대 코드입니다. Vercel 즉시 배포를 지원합니다.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`${inter.variable} antialiased scroll-smooth`}>
      <body className="flex min-h-screen flex-col bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-300 font-sans">
        {/* 상단 공통 네비게이션 헤더 */}
        <Header />
        
        {/* 각 페이지의 컨텐츠가 렌더링되는 메인 영역 */}
        <main id="main-content" className="flex-grow">
          {children}
        </main>

        {/* 하단 공통 푸터 */}
        <Footer />
      </body>
    </html>
  );
}
