// 별자리 일기 — 데이터 스토어 (localStorage)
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
  // 예전 포맷: stars[{x,y}] (가로/세로 각각 정규화 → 화면 비율 바뀌면 모양 일그러짐)
  // 새 포맷: anchor{x,y}(위치, 정규화) + stars[{dx,dy}](디자인 px 오프셋, 균일 스케일)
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

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return arr.map(migrateEntry);
    } catch (e) {
      return [];
    }
  }

  function save(entries) {
    localStorage.setItem(KEY, JSON.stringify(entries));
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
  // stars: x 0..1 (화면 가로), y 0..1 (하늘 영역: 0=꼭대기, 1=수평선)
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

  function seedIfEmpty() {
    if (localStorage.getItem(SEED_FLAG)) return load();
    const existing = load();
    if (existing.length > 0) {
      localStorage.setItem(SEED_FLAG, '1');
      return existing;
    }
    const seeded = SEED.map((e) => Object.assign({ id: uid() }, migrateEntry(e)));
    save(seeded);
    localStorage.setItem(SEED_FLAG, '1');
    return seeded;
  }

  function isOnboarded() {
    return !!localStorage.getItem(ONBOARD_FLAG);
  }
  function setOnboarded() {
    localStorage.setItem(ONBOARD_FLAG, '1');
  }

  window.StarDiary = {
    COLORS, uid, load, save, todayISO, fmtK,
    entriesOfMonth, entriesOfYear, seedIfEmpty, isOnboarded, setOnboarded,
    REF_W, REF_H, migrateEntry,
  };
})();
