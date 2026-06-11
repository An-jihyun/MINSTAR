// 별자리 일기 — 데이터 스토어
// 로컬(localStorage) + 클라우드(Supabase)를 같은 공개 API 뒤에 둔다.
//   - 게스트(로그인 없음): 기존처럼 localStorage 에만 저장.
//   - 로그인: Supabase 의 본인 계정에 저장(RLS 로 본인만 열람), localStorage 는 백업 미러.
// app.jsx 는 seedIfEmpty()/save() 시그니처에만 의존하므로 컴포넌트는 무수정이다.
// bootstrap() 이 React 렌더 전에 호출되어 _cache 를 데워 둔다(boot.js 참고).
(function () {
  const KEY = 'starDiary.entries.v1';
  const SEED_FLAG = 'starDiary.seeded.v1';
  const ONBOARD_FLAG = 'starDiary.onboarded.v1';

  const COLORS = [
    { name: '흰빛', value: '#FFFFFF' },
    { name: '은하 파랑', value: '#8FB8FF' },
    { name: '새벽 청록', value: '#7EE6D2' },
    { name: '라일락', value: '#C9A6FF' },
    { name: '장미', value: '#FF9EB5' },
    { name: '노을', value: '#FFB37E' },
    { name: '금빛', value: '#FFE08A' },
  ];

  function uid() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // ---- 좌표 마이그레이션 ----
  const REF_W = 1920, REF_H = 696;
  function migrateEntry(e) {
    if (e.anchor) return e;
    const pts = e.stars.map((s) => ({ px: s.x * REF_W, py: s.y * REF_H }));
    const cpx = pts.reduce((a, p) => a + p.px, 0) / pts.length;
    const cpy = pts.reduce((a, p) => a + p.py, 0) / pts.length;
    return Object.assign({}, e, {
      anchor: { x: cpx / REF_W, y: cpy / REF_H },
      stars: e.stars.map((s, i) => ({
        dx: pts[i].px - cpx,
        dy: pts[i].py - cpy,
        s: s.s || 1,
        note: s.note || '',
      })),
    });
  }

  // ---- 미니 토스트 (스토어 자체 알림 — app.jsx 무수정 유지용) ----
  function toast(msg) {
    try {
      let el = document.getElementById('minstar-store-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'minstar-store-toast';
        el.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);' +
          'z-index:2147483647;background:rgba(10,8,30,.92);color:#ebeeff;' +
          'font:14px/1.4 "Nanum Myeongjo","Apple SD Gothic Neo",serif;letter-spacing:.04em;' +
          'padding:12px 22px;border:1px solid rgba(255,255,255,.18);border-radius:99px;' +
          'box-shadow:0 8px 30px rgba(0,0,0,.5);max-width:80vw;text-align:center;transition:opacity .5s;';
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.style.opacity = '1';
      clearTimeout(toast._t);
      toast._t = setTimeout(() => { el.style.opacity = '0'; }, 3200);
    } catch (e) { console.warn('[MINSTAR]', msg); }
  }

  // ---- 로컬 저장소 ----
  function loadLocal() {
    try {
      const raw = localStorage.getItem(KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return arr.map(migrateEntry);
    } catch (e) {
      return [];
    }
  }
  // 리뷰 지적 반영: setItem 을 try/catch 로 감싸 용량초과/저장불가 시에도 앱이 죽지 않게.
  function saveLocal(entries) {
    try {
      localStorage.setItem(KEY, JSON.stringify(entries));
      return true;
    } catch (e) {
      console.error('[MINSTAR] local save failed', e);
      toast('저장 공간이 가득 찼어요');
      return false;
    }
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function fmtK(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return y + '년 ' + m + '월 ' + d + '일';
  }

  function entriesOfMonth(entries, y, m) {
    const p = y + '-' + String(m).padStart(2, '0');
    return entries.filter((e) => e.date.startsWith(p));
  }

  function entriesOfYear(entries, y) {
    return entries.filter((e) => e.date.startsWith(String(y)));
  }

  // ---------- 예시 데이터 ----------
  const SEED = [
    {
      date: '2026-06-02', name: '퇴근길 노을', color: '#FFB37E',
      text: '버스 창밖으로 하늘이 온통 주황색이었다. 별일 없는 하루였는데, 그 노을 하나로 충분히 괜찮은 날이 됐다.',
      stars: [
        { x: 0.13, y: 0.27, s: 1.0, note: '6시 반의 버스 정류장' },
        { x: 0.17, y: 0.21, s: 1.2, note: '' },
        { x: 0.225, y: 0.235, s: 0.9, note: '하늘이 주황색으로 물들던 순간' },
        { x: 0.255, y: 0.30, s: 1.1, note: '' },
        { x: 0.215, y: 0.345, s: 0.85, note: '' },
      ],
    },
    {
      date: '2026-06-04', name: '오늘도 버텼다', color: '#FFFFFF',
      text: '잘한 것도 망친 것도 없는 날. 그래도 끝까지 자리에 앉아 있었다. 그거면 됐다.',
      stars: [
        { x: 0.41, y: 0.15, s: 0.9, note: '' },
        { x: 0.45, y: 0.21, s: 1.15, note: '점심의 김치찌개' },
        { x: 0.49, y: 0.14, s: 0.95, note: '' },
        { x: 0.535, y: 0.19, s: 1.05, note: '' },
      ],
    },
    {
      date: '2026-06-05', name: '짜장면의 위로', color: '#FFE08A',
      text: '실수해서 한참 혼났다. 점심에 먹은 짜장면이 아니었으면 오후를 못 버텼을 거다. 음식의 힘은 위대하다.',
      stars: [
        { x: 0.65, y: 0.28, s: 1.2, note: '오전의 실수' },
        { x: 0.70, y: 0.235, s: 1.0, note: '짜장면 곱빼기' },
        { x: 0.725, y: 0.325, s: 0.9, note: '' },
      ],
    },
    {
      date: '2026-06-07', name: '비 오는 일요일', color: '#8FB8FF',
      text: '하루 종일 비. 약속이 취소돼서 내심 다행이라고 생각했다. 창문 두드리는 소리를 들으며 낮잠을 잤다.',
      stars: [
        { x: 0.27, y: 0.50, s: 0.85, note: '' },
        { x: 0.305, y: 0.535, s: 1.0, note: '' },
        { x: 0.34, y: 0.58, s: 1.15, note: '취소된 약속' },
        { x: 0.38, y: 0.605, s: 0.9, note: '긴 낮잠' },
        { x: 0.42, y: 0.595, s: 1.0, note: '' },
        { x: 0.445, y: 0.55, s: 0.85, note: '' },
      ],
    },
    {
      date: '2026-06-08', name: '한 점의 안부', color: '#FFFFFF',
      text: '오랜만에 엄마한테 먼저 전화를 걸었다. 별 얘기 안 했는데도 마음이 한결 가벼워졌다.',
      stars: [{ x: 0.84, y: 0.45, s: 1.3, note: '엄마의 목소리' }],
    },
    {
      date: '2026-06-10', name: '작은 화해', color: '#FF9EB5',
      text: '먼저 미안하다고 말했다. 생각보다 어렵지 않았고, 생각보다 훨씬 후련했다.',
      stars: [
        { x: 0.565, y: 0.60, s: 1.1, note: '먼저 보낸 메시지' },
        { x: 0.615, y: 0.645, s: 1.1, note: '다시 웃으며 한 통화' },
      ],
    },
    {
      date: '2026-05-28', name: '여름의 문턱', color: '#7EE6D2',
      text: '퇴근하는데 공기에서 여름 냄새가 났다. 올여름엔 바다에 꼭 가야지.',
      stars: [
        { x: 0.72, y: 0.13, s: 0.9, note: '' },
        { x: 0.76, y: 0.10, s: 1.1, note: '' },
        { x: 0.80, y: 0.14, s: 1.0, note: '여름 냄새' },
        { x: 0.825, y: 0.20, s: 0.9, note: '' },
        { x: 0.79, y: 0.235, s: 1.0, note: '' },
      ],
    },
    {
      date: '2026-05-21', name: '늦은 산책', color: '#C9A6FF',
      text: '잠이 안 와서 밤 11시에 동네를 한 바퀴 걸었다. 가로등 아래 고양이 한 마리가 나를 한참 쳐다봤다.',
      stars: [
        { x: 0.08, y: 0.58, s: 0.9, note: '' },
        { x: 0.115, y: 0.63, s: 1.05, note: '가로등 아래 고양이' },
        { x: 0.16, y: 0.655, s: 0.9, note: '' },
        { x: 0.19, y: 0.61, s: 1.0, note: '' },
      ],
    },
    {
      date: '2026-05-14', name: '아무 일도 없던 날', color: '#FFFFFF',
      text: '기록할 게 없는 날도 기록한다. 아무 일 없음, 그것도 나의 하루니까.',
      stars: [
        { x: 0.48, y: 0.38, s: 0.85, note: '' },
        { x: 0.515, y: 0.42, s: 0.9, note: '' },
        { x: 0.55, y: 0.39, s: 0.85, note: '' },
      ],
    },
    {
      date: '2026-05-07', name: '합격 소식', color: '#FFE08A',
      text: '메일을 열기까지 5분을 망설였다. 합격. 소리를 지르고 나서 한참을 웃었다. 이 별자리는 오래 기억하고 싶다.',
      stars: [
        { x: 0.58, y: 0.085, s: 0.9, note: '떨리던 5분' },
        { x: 0.615, y: 0.13, s: 1.0, note: '' },
        { x: 0.65, y: 0.10, s: 1.25, note: '합격 메일' },
        { x: 0.69, y: 0.145, s: 1.0, note: '' },
        { x: 0.665, y: 0.20, s: 0.9, note: '소리 지른 순간' },
        { x: 0.62, y: 0.225, s: 0.95, note: '' },
        { x: 0.585, y: 0.18, s: 0.85, note: '' },
      ],
    },
    {
      date: '2026-05-02', name: '흐린 봄밤', color: '#8FB8FF',
      text: '이유 없이 가라앉는 날이 있다. 오늘이 그랬다. 그래도 별 두 개는 띄워 둔다.',
      stars: [
        { x: 0.875, y: 0.62, s: 0.9, note: '' },
        { x: 0.91, y: 0.67, s: 0.85, note: '' },
      ],
    },
    {
      date: '2026-04-22', name: '흔들린 마음', color: '#8FB8FF',
      text: '계속 이 길이 맞나 싶은 하루. 답은 못 찾았지만 질문을 적어두는 것만으로도 조금 정리가 됐다.',
      stars: [
        { x: 0.225, y: 0.72, s: 0.9, note: '' },
        { x: 0.26, y: 0.76, s: 1.0, note: '오래된 질문' },
        { x: 0.30, y: 0.745, s: 0.9, note: '' },
        { x: 0.33, y: 0.79, s: 0.85, note: '' },
      ],
    },
    {
      date: '2026-04-08', name: '벚꽃 끝', color: '#FF9EB5',
      text: '바람이 불 때마다 꽃잎이 눈처럼 내렸다. 끝나는 것도 이렇게 예쁠 수 있구나.',
      stars: [
        { x: 0.66, y: 0.70, s: 1.0, note: '' },
        { x: 0.70, y: 0.665, s: 1.1, note: '꽃잎 눈' },
        { x: 0.745, y: 0.69, s: 0.9, note: '' },
        { x: 0.775, y: 0.745, s: 0.95, note: '' },
        { x: 0.73, y: 0.775, s: 0.85, note: '' },
      ],
    },
    {
      date: '2026-04-01', name: '새 시작', color: '#FFFFFF',
      text: '4월 1일. 거짓말처럼 새로 시작하는 기분이 들었다. 책상을 정리하고 일찍 잤다.',
      stars: [
        { x: 0.44, y: 0.78, s: 0.95, note: '' },
        { x: 0.475, y: 0.82, s: 1.05, note: '깨끗해진 책상' },
        { x: 0.515, y: 0.795, s: 0.9, note: '' },
      ],
    },
    {
      date: '2025-12-31', name: '한 해의 끝', color: '#FFE08A',
      text: '올해의 마지막 밤. 잘한 일 세 가지와 아쉬운 일 세 가지를 적었다. 내년의 밤하늘은 더 빼곡하기를.',
      stars: [
        { x: 0.42, y: 0.22, s: 0.9, note: '' },
        { x: 0.46, y: 0.18, s: 1.1, note: '잘한 일 세 가지' },
        { x: 0.51, y: 0.21, s: 1.0, note: '' },
        { x: 0.545, y: 0.27, s: 0.95, note: '아쉬운 일 세 가지' },
        { x: 0.50, y: 0.31, s: 0.9, note: '' },
        { x: 0.45, y: 0.285, s: 0.85, note: '' },
      ],
    },
  ];

  function seedArray() {
    return SEED.map((e) => Object.assign({ id: uid() }, migrateEntry(e)));
  }

  // 게스트(로컬) 첫 실행 시 예시를 심는다 (기존 동작 보존).
  function loadLocalSeeded() {
    try {
      if (localStorage.getItem(SEED_FLAG)) return loadLocal();
    } catch (e) { return loadLocal(); }
    const existing = loadLocal();
    if (existing.length > 0) {
      try { localStorage.setItem(SEED_FLAG, '1'); } catch (e) {}
      return existing;
    }
    const seeded = seedArray();
    saveLocal(seeded);
    try { localStorage.setItem(SEED_FLAG, '1'); } catch (e) {}
    return seeded;
  }

  function isOnboarded() {
    try { return !!localStorage.getItem(ONBOARD_FLAG); } catch (e) { return false; }
  }
  function setOnboarded() {
    try { localStorage.setItem(ONBOARD_FLAG, '1'); } catch (e) {}
  }

  // ================= 클라우드(Supabase) =================
  let _sb = null;        // supabase client
  let _mode = 'local';   // 'local' | 'cloud'
  let _uid = null;       // 로그인 사용자 id
  let _cache = [];       // 메모리상의 현재 엔트리 배열(앱이 렌더하는 진실)

  function client() {
    if (_sb) return _sb;
    if (window.MINSTAR_CONFIG && window.supabase) {
      _sb = window.supabase.createClient(
        window.MINSTAR_CONFIG.SUPABASE_URL,
        window.MINSTAR_CONFIG.SUPABASE_ANON_KEY,
        { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }
      );
    }
    return _sb;
  }

  function rowToEntry(r) {
    return {
      id: r.id, date: r.date, name: r.name || '', text: r.text || '',
      color: r.color || '#FFFFFF',
      anchor: r.anchor || { x: 0.5, y: 0.5 },
      stars: Array.isArray(r.stars) ? r.stars : [],
    };
  }
  function entryToRow(e) {
    return {
      id: e.id, user_id: _uid, date: e.date,
      name: (e.name || '').slice(0, 20), text: e.text || '',
      color: e.color || '#FFFFFF',
      anchor: e.anchor || { x: 0.5, y: 0.5 },
      stars: e.stars || [],
    };
  }

  function backupLocal(entries) {
    if (!_uid) return;
    try { localStorage.setItem('starDiary.backup.' + _uid, JSON.stringify(entries)); } catch (e) {}
  }

  async function loadCloud() {
    const { data, error } = await _sb.from('entries').select('*').order('date', { ascending: true });
    if (error) { console.error('[MINSTAR] cloud load failed', error); return null; }
    return data.map(rowToEntry);
  }

  // 첫 로그인 시 기존 localStorage 기록을 본인 계정으로 1회 이관(멱등: PK upsert).
  async function migrateLocalToCloud() {
    const flag = 'starDiary.migrated.' + _uid;
    try { if (localStorage.getItem(flag)) return; } catch (e) { return; }
    let legacy = [];
    try {
      const raw = localStorage.getItem(KEY);
      legacy = raw ? JSON.parse(raw).map(migrateEntry) : [];
    } catch (e) { legacy = []; }
    if (legacy.length) {
      const rows = legacy.map(entryToRow);
      const { error } = await _sb.from('entries').upsert(rows, { onConflict: 'id' });
      if (error) { console.error('[MINSTAR] migration failed', error); return; } // 플래그 안 세움 → 다음 부팅 때 재시도
    }
    try { localStorage.setItem(flag, '1'); } catch (e) {}
  }

  // 빈 계정 첫 진입 시 예시 별자리를 심는다(기존 첫 실행 경험 보존).
  async function seedCloud() {
    const seeded = seedArray();
    const { error } = await _sb.from('entries').upsert(seeded.map(entryToRow), { onConflict: 'id' });
    if (error) { console.error('[MINSTAR] cloud seed failed', error); return; }
    try { await _sb.from('profiles').update({ seeded: true }).eq('id', _uid); } catch (e) {}
  }

  // boot.js 가 React 렌더 전에 await 한다.
  async function bootstrap() {
    const sb = client();
    if (sb) {
      try {
        const { data: { session } } = await sb.auth.getSession();
        if (session) {
          _mode = 'cloud';
          _uid = session.user.id;
          await migrateLocalToCloud();
          let entries = await loadCloud();
          if (entries === null) {            // 네트워크/RLS 오류 → 로컬로 폴백해서라도 렌더
            _mode = 'local';
            _cache = loadLocalSeeded();
            toast('서버에 연결하지 못해 오프라인으로 열었어요');
            return _cache;
          }
          if (entries.length === 0) {
            await seedCloud();
            entries = (await loadCloud()) || [];
          }
          _cache = entries;
          backupLocal(_cache);
          return _cache;
        }
      } catch (e) {
        console.error('[MINSTAR] cloud bootstrap error', e);
      }
    }
    _mode = 'local';
    _cache = loadLocalSeeded();
    return _cache;
  }

  // app.jsx 의 useState 초기화에서 동기적으로 호출 → bootstrap 이 데워둔 캐시 반환.
  function seedIfEmpty() {
    return _cache;
  }

  // ---- 저장(동기 반환 유지) ----
  let _timer = null, _prevSnapshot = null, _dirty = false, _syncing = false;

  function save(next) {
    const prev = _cache;
    _cache = next;
    if (_mode === 'cloud') {
      backupLocal(next);
      if (_prevSnapshot === null) _prevSnapshot = prev; // 동기화 baseline(첫 미동기화 변경 직전 상태)
      _dirty = true;
      if (_timer) clearTimeout(_timer);
      _timer = setTimeout(flush, 450); // 드래그/연속 저장 합치기
    } else {
      saveLocal(next);
    }
  }

  function cmp(e) {
    return JSON.stringify([e.date, e.name, e.text, e.color, e.anchor, e.stars]);
  }

  async function flush() {
    if (_syncing) { _timer = setTimeout(flush, 300); return; }
    if (!_dirty) return;
    const prev = _prevSnapshot || [];
    const next = _cache;
    _prevSnapshot = null; _dirty = false; _syncing = true;
    try {
      await diffSync(prev, next);
      _syncing = false;
      if (_dirty) flush();
    } catch (err) {
      console.error('[MINSTAR] diff sync failed → full reconcile', err);
      _syncing = false;
      reconcile(0);
    }
  }

  async function diffSync(prev, next) {
    const prevById = {}; prev.forEach((e) => { prevById[e.id] = e; });
    const nextIds = {}; next.forEach((e) => { nextIds[e.id] = true; });
    const ups = [], dels = [];
    next.forEach((e) => { const o = prevById[e.id]; if (!o || cmp(o) !== cmp(e)) ups.push(entryToRow(e)); });
    prev.forEach((e) => { if (!nextIds[e.id]) dels.push(e.id); });
    if (ups.length) { const { error } = await _sb.from('entries').upsert(ups, { onConflict: 'id' }); if (error) throw error; }
    if (dels.length) { const { error } = await _sb.from('entries').delete().in('id', dels); if (error) throw error; }
  }

  // 실패 시 멱등 풀 동기화: _cache 전체 upsert + 캐시에 없는 서버 행 삭제. 데이터 유실 불가.
  async function reconcile(n) {
    if (_syncing) { setTimeout(() => reconcile(n), 300); return; }
    _syncing = true;
    try {
      const want = _cache;
      if (want.length) {
        const { error } = await _sb.from('entries').upsert(want.map(entryToRow), { onConflict: 'id' });
        if (error) throw error;
      }
      const { data, error: e2 } = await _sb.from('entries').select('id');
      if (e2) throw e2;
      const keep = {}; want.forEach((e) => { keep[e.id] = true; });
      const stale = data.map((r) => r.id).filter((id) => !keep[id]);
      if (stale.length) { const { error } = await _sb.from('entries').delete().in('id', stale); if (error) throw error; }
      _syncing = false;
      if (_dirty) flush();
    } catch (err) {
      _syncing = false;
      if (n < 4) {
        setTimeout(() => reconcile(n + 1), 1000 * (n + 1));
      } else {
        console.error('[MINSTAR] reconcile gave up', err);
        toast('동기화에 실패했어요 — 기록은 이 기기에 백업돼 있어요');
      }
    }
  }

  function getMode() { return _mode; }
  async function signOut() { if (_sb) { try { await _sb.auth.signOut(); } catch (e) {} } }

  window.StarDiary = {
    COLORS, uid, todayISO, fmtK,
    entriesOfMonth, entriesOfYear, isOnboarded, setOnboarded,
    REF_W, REF_H, migrateEntry,
    bootstrap, seedIfEmpty, save,
    client, getMode, signOut,
  };
})();
