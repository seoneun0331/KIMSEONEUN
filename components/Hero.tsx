"use client";

import Link from "next/link";

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-blue-50/50 via-white to-white dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 py-20 sm:py-28 lg:py-32">
      
      {/* 백그라운드 장식용 블러 그래디언트 (프리미엄 감성) */}
      <div className="absolute top-0 left-1/2 -z-10 h-[600px] w-[1000px] -translate-x-1/2 [mask-image:radial-gradient(100%_100%_at_top_center,white,transparent)]">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-400/20 to-indigo-400/20 opacity-40 blur-3xl dark:from-blue-600/10 dark:to-indigo-600/10"></div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
        
        {/* 배지 피드 */}
        <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 mb-6 border border-blue-100/80 dark:border-blue-900/50 animate-fade-in">
          🚀 Next.js 15 & Tailwind CSS v4 보일러플레이트
        </div>

        {/* 메인 타이틀 */}
        <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl md:text-6xl dark:text-white max-w-4xl mx-auto leading-[1.15]">
          나만의{" "}
          <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
            교육용 웹앱
          </span>{" "}
          만들기
        </h1>

        {/* 서브 설명 문구 */}
        <p className="mt-6 text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
          이 뼈대 코드를 사용하여 학습 관리, 퀴즈 앱, 플래시 카드, 교육용 시뮬레이션 등 다양한 학습 서비스를 손쉽게 시작할 수 있습니다. Vercel에서 즉시 배포 가능한 최적화된 초기 구조입니다.
        </p>

        {/* 메인 액션 버튼 (Placeholder 버튼 1개) */}
        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
          <button 
            id="hero-btn-action"
            onClick={() => alert("새로운 교육 기능 추가를 시작해 보세요!")}
            className="group relative inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-8 py-4 text-base font-bold text-white shadow-lg hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer w-full sm:w-auto"
          >
            기능 추가 시작하기
            <svg 
              className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" 
              fill="none" 
              viewBox="0 0 24 24" 
              stroke="currentColor" 
              strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
            </svg>
          </button>
        </div>

        {/* 향후 확장성을 위한 카드 컨테이너 예시 (친절한 주석 포함) */}
        <div className="mt-20 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto text-left">
          
          {/* 카드 1 */}
          <div className="relative rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm hover:shadow-md transition-shadow dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 mb-4 font-bold">
              📚
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">학습 교재 관리</h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">학습 강의 목록과 PDF 자료, 비디오 등의 콘텐츠를 유기적으로 배치할 수 있습니다.</p>
          </div>

          {/* 카드 2 */}
          <div className="relative rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm hover:shadow-md transition-shadow dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400 mb-4 font-bold">
              ✏️
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">실시간 퀴즈 및 평가</h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">학생들이 스스로 개념을 점검할 수 있도록 다양한 문항 형식의 퀴즈 컴포넌트를 설계해 보세요.</p>
          </div>

          {/* 카드 3 (펭귄 게임 카드) */}
          <Link 
            href="/game"
            id="hero-card-game"
            className="group relative rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm hover:shadow-md hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900/50 transition-all duration-200"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 mb-4 font-bold text-xl group-hover:scale-110 transition-transform">
              🐧
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex items-center gap-1.5">
              아이스 점퍼 펭귄
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                PLAY
              </span>
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              움직이는 유빙 타이밍에 맞춰 점프하는 미니 게임입니다. Supabase 데이터베이스와 연동된 실시간 랭킹을 확인해보세요!
            </p>
            <div className="mt-4 flex items-center text-xs font-bold text-blue-600 dark:text-blue-400 group-hover:translate-x-1 transition-transform">
              게임 플레이하러 가기 &rarr;
            </div>
          </Link>

        </div>

      </div>
    </section>
  );
}
