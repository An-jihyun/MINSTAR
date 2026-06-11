// 별자리 일기 — 앱 셸
const { useState: useAState, useEffect: useAEffect, useMemo: useAMemo, useCallback: useACallback } = React;

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "lineGlow": 1,
  "twinkle": 1,
  "showLabels": true,
  "reflection": true
}/*EDITMODE-END*/;

function emptyDraft() {
  return { stars: [], name: '', text: '', color: '#FFFFFF', date: StarDiary.todayISO() };
}

function App() {
  const dims = useSkyDims();
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [entries, setEntries] = useAState(() => StarDiary.seedIfEmpty());
  const now = new Date();
  const [view, setView] = useAState({ kind: 'month', y: now.getFullYear(), m: now.getMonth() + 1 });
  const [mode, setMode] = useAState('view'); // view | draw | compose
  const [draft, setDraft] = useAState(emptyDraft);
  const [editingId, setEditingId] = useAState(null);
  const [hovered, setHovered] = useAState(null);
  const [modalEntry, setModalEntry] = useAState(null);
  const [focusId, setFocusId] = useAState(null);
  const [calOpen, setCalOpen] = useAState(false);
  const [toast, setToast] = useAState(null);
  const [justSavedId, setJustSavedId] = useAState(null);
  const [arrangeBackup, setArrangeBackup] = useAState(null);
  const dragRef = React.useRef(null);
  const [onboard, setOnboard] = useAState(() => !StarDiary.isOnboarded());

  const visible = useAMemo(() => {
    if (view.kind === 'year') return StarDiary.entriesOfYear(entries, view.y);
    return StarDiary.entriesOfMonth(entries, view.y, view.m);
  }, [entries, view]);

  const showToast = useACallback((msg) => {
    setToast(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const persist = (next) => { setEntries(next); StarDiary.save(next); };

  // ----- 내비게이션 -----
  const nav = (dir) => {
    setCalOpen(false);
    setView((v) => {
      if (v.kind === 'year') return { kind: 'year', y: v.y + dir };
      let y = v.y, m = v.m + dir;
      if (m < 1) { m = 12; y--; }
      if (m > 12) { m = 1; y++; }
      return { kind: 'month', y, m };
    });
  };

  // ----- 그리기 흐름 -----
  const startDraw = () => {
    setOnboard(false);
    StarDiary.setOnboarded();
    setModalEntry(null);
    setFocusId(null);
    setCalOpen(false);
    setEditingId(null);
    setDraft(emptyDraft());
    setView({ kind: 'month', y: now.getFullYear(), m: now.getMonth() + 1 });
    setMode('draw');
  };
  const cancelDraw = () => { setMode('view'); setDraft(emptyDraft()); setEditingId(null); };
  const undoStar = () => setDraft((d) => Object.assign({}, d, { stars: d.stars.slice(0, -1) }));
  const finishDraw = () => { if (draft.stars.length > 0) setMode('compose'); };

  const saveDraft = () => {
    if (editingId) {
      const next = entries.map((e) =>
        e.id === editingId
          ? Object.assign({}, e, { name: draft.name.trim(), text: draft.text, color: draft.color, anchor: draft.anchor, stars: draft.stars })
          : e
      );
      persist(next);
      setJustSavedId(editingId);
      showToast('별자리를 고쳐 썼어요');
    } else {
      const conv = anchorizeRaw(draft.stars, dims);
      const entry = {
        id: StarDiary.uid(),
        date: StarDiary.todayISO(),
        name: draft.name.trim(),
        text: draft.text,
        color: draft.color,
        anchor: conv.anchor,
        stars: conv.stars,
      };
      persist(entries.concat([entry]));
      setJustSavedId(entry.id);
      showToast('오늘의 별자리가 떠올랐어요');
    }
    setMode('view');
    setDraft(emptyDraft());
    setEditingId(null);
    window.setTimeout(() => setJustSavedId(null), 2400);
  };

  const openEdit = (entry) => {
    setModalEntry(null);
    setFocusId(null);
    setEditingId(entry.id);
    setDraft({ anchor: entry.anchor, stars: entry.stars, name: entry.name, text: entry.text || '', color: entry.color || '#FFFFFF', date: entry.date });
    setMode('compose');
  };

  const deleteEntry = (entry) => {
    persist(entries.filter((e) => e.id !== entry.id));
    setModalEntry(null);
    setFocusId(null);
    showToast('별자리가 밤하늘에서 내려왔어요');
  };

  // ----- 별자리 이동(배치) -----
  const startArrange = () => {
    setCalOpen(false);
    setModalEntry(null);
    setFocusId(null);
    setArrangeBackup(entries);
    setMode('arrange');
  };
  const cancelArrange = () => {
    if (arrangeBackup) setEntries(arrangeBackup);
    setArrangeBackup(null);
    setMode('view');
  };
  const saveArrange = () => {
    StarDiary.save(entries);
    setArrangeBackup(null);
    setMode('view');
    showToast('별자리 자리를 저장했어요');
  };
  const onDragEntryStart = (entry, ev) => {
    dragRef.current = {
      id: entry.id,
      sx: ev.clientX,
      sy: ev.clientY,
      anchor0: entry.anchor,
      stars: entry.stars,
    };
    const move = (e) => {
      const d = dragRef.current;
      if (!d) return;
      const S = uniformScale(dims);
      const offXs = d.stars.map((s) => s.dx * S), offYs = d.stars.map((s) => s.dy * S);
      const minOX = Math.min.apply(null, offXs), maxOX = Math.max.apply(null, offXs);
      const minOY = Math.min.apply(null, offYs), maxOY = Math.max.apply(null, offYs);
      let axPx = d.anchor0.x * dims.w + (e.clientX - d.sx);
      let ayPx = d.anchor0.y * dims.horizon + (e.clientY - d.sy);
      axPx = Math.max(14 - minOX, Math.min(dims.w - 14 - maxOX, axPx));
      ayPx = Math.max(18 - minOY, Math.min(dims.horizon - 14 - maxOY, ayPx));
      const anchor = { x: axPx / dims.w, y: ayPx / dims.horizon };
      setEntries((prev) =>
        prev.map((en) => (en.id === d.id ? Object.assign({}, en, { anchor }) : en))
      );
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // ESC로 그리기 취소
  useAEffect(() => {
    const onKey = (ev) => {
      if (ev.key === 'Escape') {
        if (mode === 'draw') cancelDraw();
        else if (mode === 'arrange') cancelArrange();
        else if (focusId) setFocusId(null);
        else if (modalEntry) setModalEntry(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mode, modalEntry, arrangeBackup, focusId]);

  const labelMode = view.kind === 'year' ? 'hover' : (t.showLabels ? 'always' : 'hover');
  const drawing = mode === 'draw' || mode === 'compose';
  const skyEntries = drawing && editingId ? visible.filter((e) => e.id !== editingId) : visible;
  const navLabel = view.kind === 'year' ? view.y + '년' : view.y + '년 ' + view.m + '월';

  const layerProps = {
    entries: skyEntries, dims,
    lineGlow: t.lineGlow, labelMode,
    hovered, onHover: setHovered, onOpen: (e) => setFocusId(e.id),
    justSavedId,
    arrange: mode === 'arrange',
    onDragStart: onDragEntryStart,
    focusId,
  };

  // ----- 돌아보기(줄인) 변환 -----
  const focusEntry = focusId ? entries.find((e) => e.id === focusId) : null;
  const focusT = useAMemo(() => {
    if (!focusEntry) return null;
    const pts = entryPts(focusEntry, dims);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const bw = Math.max(maxX - minX, 80), bh = Math.max(maxY - minY, 80);
    const Z = Math.max(1.5, Math.min(2.8, Math.min((dims.w * 0.34) / bw, (dims.h * 0.42) / bh)));
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const target = { x: dims.w * 0.37, y: dims.h * 0.45 };
    let tx = target.x - cx * Z, ty = target.y - cy * Z;
    tx = Math.max(dims.w - dims.w * Z, Math.min(0, tx));
    ty = Math.max(dims.h - dims.h * Z, Math.min(0, ty));
    const side = cx * Z + tx > dims.w * 0.55 ? 'left' : 'right';
    return { Z, tx, ty, side };
  }, [focusEntry, dims]);
  const focusPts = focusEntry && focusT
    ? entryPts(focusEntry, dims).map((p) => ({ x: p.x * focusT.Z + focusT.tx, y: p.y * focusT.Z + focusT.ty }))
    : null;

  const draftEntry = useAMemo(() => {
    if (!drawing || draft.stars.length === 0) return null;
    if (editingId) {
      return { id: '_draft', anchor: draft.anchor, stars: draft.stars, color: draft.color, name: draft.name || '' };
    }
    return Object.assign(
      { id: '_draft', color: draft.color, name: draft.name || '' },
      anchorizeRaw(draft.stars, dims)
    );
  }, [drawing, draft, editingId, dims]);

  const draftLayer = draftEntry ? (
    <ConstellationGroup
      entry={draftEntry}
      dims={dims}
      lineGlow={1.1}
      labelMode="hover"
      hovered={null}
      onHover={() => {}}
      onOpen={null}
      mirror={true}
    ></ConstellationGroup>
  ) : null;

  return (
    <div className="stage" data-screen-label="나의 밤하늘">
      <div
        className="zoom-wrap"
        style={{ transform: focusT ? 'translate(' + focusT.tx + 'px, ' + focusT.ty + 'px) scale(' + focusT.Z + ')' : 'none' }}
      >
        <img className="bg" src="assets/night-sky.png" alt="" draggable="false" />
        <TwinkleCanvas dims={dims} intensity={t.twinkle}></TwinkleCanvas>

        {/* 저장된 별자리 */}
        <ConstellationLayer {...layerProps} mirror={false}></ConstellationLayer>

        {/* 물 반영 */}
        {t.reflection && (
          <WaterReflection dims={dims}>
            <ConstellationLayer {...layerProps} hovered={null} onOpen={null} mirror={true}></ConstellationLayer>
            {draftLayer}
          </WaterReflection>
        )}
      </div>
      <div className="vignette"></div>

      {/* 그리기 레이어 */}
      {mode === 'draw' && (
        <DrawLayer
          dims={dims}
          draftStars={draft.stars}
          draftColor={draft.color}
          onAddStar={(s) => setDraft((d) => Object.assign({}, d, { stars: d.stars.concat([s]) }))}
          onBelowHorizon={() => showToast('별은 하늘에만 띄울 수 있어요')}
        ></DrawLayer>
      )}

      {/* compose 중 초안 별자리 표시 */}
      {mode === 'compose' && draftEntry && (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 25 }}>
          <ConstellationGroup
            entry={draftEntry}
            dims={dims}
            lineGlow={1.2}
            labelMode={draft.name ? 'always' : 'hover'}
            hovered={'_draft'}
            onHover={() => {}}
            onOpen={null}
            mirror={false}
          ></ConstellationGroup>
        </div>
      )}

      {/* ---- 상단 바 ---- */}
      <header className={'topbar' + (focusId ? ' hide' : '')}>
        <div className="wordmark">
          MINSTAR
          <span className="wordmark-sub">별빛 따라 마음을 민, 지금</span>
        </div>

        <div className="nav-center">
          <button type="button" className="nav-arrow" onClick={() => nav(-1)} aria-label="이전">‹</button>
          <button
            type="button"
            className="nav-label"
            onClick={() => view.kind === 'month' && setCalOpen(!calOpen)}
            title={view.kind === 'month' ? '달력 열기' : ''}
          >
            {navLabel}
            {view.kind === 'month' && <span className="nav-caret">▾</span>}
          </button>
          <button type="button" className="nav-arrow" onClick={() => nav(1)} aria-label="다음">›</button>
          {calOpen && view.kind === 'month' && (
            <CalendarPopover
              year={view.y}
              month={view.m}
              entries={visible}
              onPickEntry={(e) => { setCalOpen(false); setFocusId(e.id); }}
              onClose={() => setCalOpen(false)}
            ></CalendarPopover>
          )}
        </div>

        <div className="seg">
          <button
            type="button"
            className={'seg-btn' + (view.kind === 'month' ? ' on' : '')}
            onClick={() => setView({ kind: 'month', y: now.getFullYear(), m: now.getMonth() + 1 })}
          >이 달</button>
          <button
            type="button"
            className={'seg-btn' + (view.kind === 'year' ? ' on' : '')}
            onClick={() => { setCalOpen(false); setView({ kind: 'year', y: view.y }); }}
          >전체</button>
        </div>
      </header>

      {/* 보조 캡션 */}
      {(mode === 'view' || mode === 'arrange') && !focusId && (
        <div className="sky-caption">
          {mode === 'arrange'
            ? '이동 모드 — 별자리를 끌어 옮길 수 있어요'
            : visible.length === 0
              ? '이 밤은 아직 비어 있어요'
              : view.kind === 'year'
                ? view.y + '년, ' + visible.length + '개의 별자리가 떠 있어요'
                : '별자리를 누르면 그날의 기록이 열립니다'}
        </div>
      )}

      {/* ---- 하단 컨트롤 ---- */}
      {mode === 'view' && !focusId && (
        <div className="bottom-controls">
          <button type="button" className="cta" onClick={startDraw}>
            <span className="cta-star">✦</span> 오늘의 별자리 그리기
          </button>
          {visible.length > 0 && (
            <button type="button" className="cta secondary" onClick={startArrange}>별자리 이동</button>
          )}
        </div>
      )}

      {mode === 'arrange' && (
        <div className="draw-bar">
          <span className="draw-hint">별자리를 끌어 원하는 자리로 옮겨 보세요</span>
          <div className="draw-btns">
            <button type="button" className="btn ghost" onClick={cancelArrange}>취소</button>
            <button type="button" className="btn primary" onClick={saveArrange}>저장</button>
          </div>
        </div>
      )}

      {mode === 'draw' && (
        <div className="draw-bar">
          <span className="draw-hint">
            {draft.stars.length === 0
              ? '밤하늘을 눌러 오늘의 순간을 별로 띄워 보세요'
              : '별 ' + draft.stars.length + '개 — 계속 누르면 이어집니다'}
          </span>
          <div className="draw-btns">
            <button type="button" className="btn ghost" disabled={draft.stars.length === 0} onClick={undoStar}>되돌리기</button>
            <button type="button" className="btn ghost" onClick={cancelDraw}>취소</button>
            <button type="button" className="btn primary" disabled={draft.stars.length === 0} onClick={finishDraw}>완료</button>
          </div>
        </div>
      )}

      {/* 일기 패널 */}
      {mode === 'compose' && (
        <DiaryPanel
          draft={draft}
          onChange={setDraft}
          onSave={saveDraft}
          onCancel={() => {
            if (editingId) { cancelDraw(); }
            else { setMode('draw'); }
          }}
          editing={!!editingId}
        ></DiaryPanel>
      )}

      {/* 몰입형 돌아보기 */}
      {focusEntry && focusPts && (
        <FocusOverlay
          entry={focusEntry}
          starPts={focusPts}
          vw={dims.w}
          side={focusT.side}
          onClose={() => setFocusId(null)}
          onEdit={openEdit}
          onDelete={deleteEntry}
        ></FocusOverlay>
      )}

      {/* 상세 모달 */}
      {modalEntry && (
        <DetailModal
          entry={modalEntry}
          onClose={() => setModalEntry(null)}
          onEdit={openEdit}
          onDelete={deleteEntry}
        ></DetailModal>
      )}

      {/* 토스트 */}
      {toast && <div className="toast">{toast}</div>}

      {/* 온보딩 */}
      {onboard && (
        <div className="onboard" data-screen-label="온보딩">
          <div className="onboard-card">
            <div className="onboard-mark">✦</div>
            <div className="onboard-brand">MINSTAR</div>
            <h1>하루는, 별자리가 된다</h1>
            <div className="onboard-tagline">별빛 따라 마음을 민, 지금</div>
            <p className="onboard-lines">
              밤하늘을 눌러 오늘의 순간들을 별로 띄우고<br />
              별들을 이어 이름과 일기를 남기면, 하나의 별자리가 됩니다.<br />
              좋은 날도 나쁜 날도 — 모두 당신의 밤하늘이 됩니다.
            </p>
            <button type="button" className="btn primary big" onClick={() => { setOnboard(false); StarDiary.setOnboarded(); }}>
              나의 밤하늘 열기
            
            </button>
          </div>
        </div>
      )}

      {/* Tweaks */}
      <TweaksPanel>
        <TweakSection label="밤하늘" />
        <TweakSlider label="반짝임" value={t.twinkle} min={0} max={2} step={0.1} onChange={(v) => setTweak('twinkle', v)} />
        <TweakSlider label="선 밝기" value={t.lineGlow} min={0.3} max={2} step={0.1} onChange={(v) => setTweak('lineGlow', v)} />
        <TweakToggle label="별자리 이름 표시" value={t.showLabels} onChange={(v) => setTweak('showLabels', v)} />
        <TweakToggle label="물에 비친 별" value={t.reflection} onChange={(v) => setTweak('reflection', v)} />
      </TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App></App>);
