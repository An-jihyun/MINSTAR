# ✦ MINSTAR

> 별빛 따라 마음을 민, 지금 — **하루는 별자리가 된다.**

MINSTAR는 하루를 "글"이 아니라 **"별자리"로 남기는 기록 서비스**입니다.

밤하늘을 클릭해 오늘의 순간들 — 점심에 먹은 맛있는 짜장면, 친구와 다퉈 속상했던 순간, 퇴근길에 본 노을 — 을 별로 띄우고, 별들을 이어 이름과 일기를 붙이면 하나의 별자리가 완성됩니다.

좋았던 날도, 울었던 날도 모두 별이 됩니다. 하루하루의 별자리가 쌓일수록 당신만의 밤하늘은 점점 더 빼곡하게 빛납니다. 시간이 지나 다시 밤하늘을 올려다보면, 내가 살아온 시간의 형태가 눈에 보입니다.

> 하루는 사라지지 않는다.
> 순간은 별이 되고, 하루는 별자리가 되고, 삶은 하나의 밤하늘이 된다.

---

## 주요 기능

| 기능 | 설명 |
|---|---|
| **별자리 그리기** | 밤하늘을 클릭해 별을 띄우고, 클릭할 때마다 자동으로 이어집니다. 별 하나짜리 별자리도 가능 |
| **일기 쓰기** | 별자리에 이름 · 일기 · 빛깔(7가지 + 자유 색상)을 붙여 완성. 별 하나하나에 "순간 메모"도 남길 수 있음 |
| **몰입형 돌아보기** | 별자리를 클릭하면 하늘이 그 별자리로 줌인되고, 일기와 순간 메모가 밤하늘 위에 떠오름 |
| **이 달 / 전체 보기** | 월별 하늘과 연(年) 단위 전체 하늘. 달력에서 날짜별로 다시 열어보기 |
| **별자리 이동** | 겹친 별자리를 드래그로 자유롭게 재배치 (모양은 그대로 유지) |
| **살아있는 밤하늘** | 배경 별 반짝임, 이따금 떨어지는 별똥별, 물에 비치는 별자리 반영 |

기록은 **로그인 없이 둘러보기** 시 브라우저 **localStorage**에만 저장되고, **로그인 시** 본인 **Supabase 계정**에 저장·동기화됩니다 (행 수준 보안 RLS로 본인만 열람·수정). 카카오·구글 소셜 로그인을 지원합니다.

## 실행 방법

정적 파일 서버만 있으면 됩니다. 이 폴더에서:

```bash
# Node.js가 있다면
npx serve .

# 또는 Python
python3 -m http.server 8000
```

브라우저에서 `http://localhost:3000` (serve) 또는 `http://localhost:8000` 으로 접속하세요.

> ⚠️ `index.html`을 파일로 직접 열면(file://) 브라우저 보안 정책 때문에 스크립트가 로드되지 않습니다. 꼭 로컬 서버로 실행해주세요.
> 또한 React/폰트를 CDN에서 불러오므로 인터넷 연결이 필요합니다.

## 폴더 구조

```
.
├── index.html          # 랜딩(스토리 스크롤) — '/' 진입점
├── login.html          # 로그인(카카오·구글 소셜 / 게스트)
├── terms.html          # 이용약관 · 개인정보처리방침
├── app.html            # 메인 앱 (나의 밤하늘)
├── assets/
│   ├── night-sky.png   # 밤하늘 배경 (캔버스로 생성)
│   └── star-glow.png   # 별빛 스프라이트 (투명 PNG)
├── js/
│   ├── config.js       # Supabase URL + anon 키 (공개값; RLS가 보안 경계)
│   ├── store.js        # 데이터 계층 (로컬 localStorage + 클라우드 Supabase, 동일 API)
│   ├── boot.js         # 부팅 게이트: 세션 확인 후 컴포넌트 주입(동기 useState 보존)
│   ├── sky.jsx         # 하늘 렌더링 (별자리, 물 반영, 그리기, 반짝임)
│   ├── panels.jsx      # 일기 패널, 돌아보기 오버레이
│   ├── calendar.jsx    # 달력 팝오버
│   ├── app.jsx         # 앱 셸 (상태, 내비게이션, 모드)
│   └── tweaks-panel.jsx# 디자인 트윅 패널
└── supabase/
    └── migrations/
        └── 0001_init.sql  # 스키마 + RLS 정책 (profiles, entries)
```

진입 흐름: `index.html`(랜딩) → `login.html` → `app.html`(앱). 정적 호스트가 `/` 에 `index.html` 을 서빙하므로 **랜딩이 먼저 열립니다.**

## Supabase 연동

- **인증**: Supabase Auth의 카카오·구글 OAuth. 로그인 페이지가 `signInWithOAuth({ provider })`로 시작 → 공급자 → Supabase 콜백 → 앱으로 복귀(세션 자동 감지).
- **데이터**: `profiles`, `entries` 두 테이블. `entries`는 `stars`/`anchor`를 JSONB로 보관하고 id는 클라이언트가 생성(로컬→클라우드 1:1 무손실 이관).
- **보안**: 모든 테이블 RLS `enable` + `force`, 정책은 `auth.uid() = user_id` 기준의 4개 CRUD(`to authenticated`). anon 키는 공개해도 안전하며 RLS가 보안 경계입니다. **service_role 키는 클라이언트에 절대 두지 않습니다.**
- **게스트**: "로그인 없이 둘러보기"는 Supabase 호출 없이 localStorage만 사용. 이후 로그인하면 기존 로컬 기록이 1회 본인 계정으로 이관됩니다.
- 스키마/정책은 `supabase/migrations/0001_init.sql`. 설정값은 `js/config.js`(공개 URL+anon 키)에 있습니다.

> 소셜 로그인을 실제로 켜려면 Supabase 대시보드 > Authentication 에서 Google·Kakao 공급자 키 입력과 Redirect URL 허용목록(배포 도메인·localhost) 설정이 필요합니다.

## 기술 노트

- **React 18 + Babel Standalone** (CDN) — 빌드 과정 없이 JSX를 브라우저에서 변환
- **좌표 체계**: 별자리는 `anchor(위치, 화면 비율 기준)` + `dx/dy(모양, 고정 오프셋)`로 저장되어, 화면 크기가 바뀌어도 모양이 변형되지 않고 균일하게 축소/확대됩니다
- **로컬 데이터 키**: `starDiary.entries.v1`(게스트 기록), `starDiary.backup.<uid>`(로그인 사용자 백업 미러). 로컬 초기화는 개발자 콘솔에서
  `localStorage.removeItem('starDiary.entries.v1'); localStorage.removeItem('starDiary.seeded.v1')`
- 처음 실행 시 예시 일기 15개가 자동으로 심어집니다 (지우거나 수정 가능)
- 폰트: [Nanum Myeongjo](https://fonts.google.com/specimen/Nanum+Myeongjo) (Google Fonts)
