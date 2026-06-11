// MINSTAR — 부팅 게이트
// app.jsx 는 `useState(() => StarDiary.seedIfEmpty())` 로 데이터를 "동기적으로" 읽는다.
// 따라서 React 컴포넌트들을 Babel 로 변환·실행하기 "전에" Supabase 세션 확인 +
// (클라우드면) 마이그레이션 + 엔트리 로드를 끝내 _cache 를 데워 둬야 한다.
// 그래서 5개 컴포넌트 스크립트를 정적 HTML 에 두지 않고, bootstrap() 이 resolve 된
// 뒤에 순서대로 fetch→Babel.transform→실행한다. (정적 <script type=text/babel> 의
// 자동 변환을 쓰지 않으므로 주입 순서가 100% 결정적이다.)
(async function () {
  var splash = document.getElementById('boot-splash');
  try {
    await StarDiary.bootstrap();
  } catch (e) {
    // bootstrap 내부에서 실패 시 로컬 모드로 이미 폴백한다. 여기서는 로그만.
    console.error('[MINSTAR] bootstrap error (falling back):', e);
  }

  var files = [
    'js/tweaks-panel.jsx',
    'js/sky.jsx',
    'js/panels.jsx',
    'js/calendar.jsx',
    'js/app.jsx',
  ];
  try {
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var res = await fetch(f);
      if (!res.ok) throw new Error('fetch ' + f + ' -> ' + res.status);
      var src = await res.text();
      var out = Babel.transform(src, { presets: ['react'], filename: f }).code;
      var s = document.createElement('script');
      s.textContent = out;
      // inline classic script: appendChild 시점에 동기 실행 → 문서 순서 보존
      document.body.appendChild(s);
    }
  } catch (e) {
    console.error('[MINSTAR] failed to load app modules:', e);
    if (splash) splash.querySelector('.boot-msg').textContent = '앱을 불러오지 못했어요. 새로고침 해주세요.';
    return;
  }

  if (splash) splash.remove();
})();
