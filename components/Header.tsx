import Link from "next/link";

export default function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/80 transition-all duration-300">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        
        {/* 로고 영역 */}
        <div className="flex items-center gap-2">
          <Link href="/" id="header-logo" className="group flex items-center gap-2">
            {/* 교육 서비스를 연상시키는 미니 심볼 */}
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-lg shadow-md group-hover:scale-105 transition-transform duration-200">
              E
            </span>
            <span className="text-xl font-extrabold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent dark:from-white dark:to-slate-300">
              EduPlatform
            </span>
          </Link>
        </div>

        {/* 네비게이션 바 공간 (PC 환경 데스크톱 메뉴) */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <Link href="/" id="header-link-home" className="hover:text-blue-600 transition-colors">홈</Link>
          <Link href="/game" id="header-link-game" className="hover:text-blue-600 text-blue-600 dark:text-blue-400 font-bold transition-colors">펭귄 게임 🐧</Link>
          <Link href="#" id="header-link-guide" className="hover:text-blue-600 transition-colors">학습 가이드</Link>
          <Link href="#" id="header-link-lessons" className="hover:text-blue-600 transition-colors">수업 정보</Link>
        </nav>

        {/* 우측 로그인 / 회원가입 및 확장 영역 */}
        <div className="flex items-center gap-4">
          <button id="header-btn-login" className="hidden sm:inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-all duration-200 dark:text-slate-300 dark:hover:bg-slate-800">
            로그인
          </button>
          <button id="header-btn-start" className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 hover:shadow-md transition-all duration-200 cursor-pointer">
            시작하기
          </button>
          {/* // 여기에 사용자 아바타, 테마 전환기(다크모드 토글) 또는 알림 컴포넌트를 추가하세요 */}
        </div>

      </div>
    </header>
  );
}
