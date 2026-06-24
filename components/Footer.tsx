export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950 transition-colors duration-300">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row text-center sm:text-left">
          
          {/* 서비스명 및 카피라이트 */}
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              EduPlatform
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              © {new Date().getFullYear()} EduPlatform. All rights reserved.
            </p>
          </div>

          {/* 하단 보조 링크 공간 */}
          <div className="flex flex-wrap justify-center gap-6 text-xs text-slate-500 dark:text-slate-400">
            <a href="#" className="hover:text-blue-600 transition-colors">이용약관</a>
            <a href="#" className="hover:text-blue-600 transition-colors">개인정보처리방침</a>
            <a href="#" className="hover:text-blue-600 transition-colors">고객지원</a>
            {/* // 여기에 추가적인 법적 정보나 패밀리 사이트 링크 컴포넌트를 추가하세요 */}
          </div>

        </div>
      </div>
    </footer>
  );
}
