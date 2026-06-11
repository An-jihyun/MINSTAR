// 별자리 일기 — 일기 작성 패널, 상세 모달
const { useState: usePState, useEffect: usePEffect, useMemo: usePMemo, useRef: usePRef } = React;

// ---------- 색 선택 ----------
function ColorPicker({ value, onChange }) {
  const isPreset = StarDiary.COLORS.some((c) => c.value === value);
  const [hue, setHue] = usePState(210);
  const customColor = 'hsl(' + hue + ', 85%, 78%)';

  return (
    <div className="field">
      <div className="field-label">별의 빛깔</div>
      <div className="swatch-row">
        {StarDiary.COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            className={'swatch' + (value === c.value ? ' on' : '')}
            title={c.name}
            style={{ background: c.value, boxShadow: value === c.value ? '0 0 12px ' + c.value : 'none' }}
            onClick={() => onChange(c.value)}
          ></button>
        ))}
      </div>
      <div className="hue-row">
        <button
          type="button"
          className={'swatch' + (!isPreset ? ' on' : '')}
          title="나만의 빛깔"
          style={{ background: isPreset ? customColor : value, boxShadow: !isPreset ? '0 0 12px ' + value : 'none' }}
          onClick={() => onChange(customColor)}
        ></button>
        <input
          type="range"
          min="0"
          max="359"
          value={hue}
          className="hue-slider"
          onChange={(ev) => {
            const h = Number(ev.target.value);
            setHue(h);
            onChange('hsl(' + h + ', 85%, 78%)');
          }}
        />
      </div>
    </div>
  );
}

// ---------- 일기 작성/수정 패널 ----------
function DiaryPanel({ draft, onChange, onSave, onCancel, editing }) {
  const [showMoments, setShowMoments] = usePState(
    () => (draft.stars || []).some((s) => s.note)
  );
  const nameRef = usePRef(null);
  usePEffect(() => {
    if (nameRef.current) nameRef.current.focus();
  }, []);

  const set = (patch) => onChange(Object.assign({}, draft, patch));
  const setNote = (i, note) => {
    const stars = draft.stars.map((s, j) => (j === i ? Object.assign({}, s, { note }) : s));
    set({ stars });
  };

  const dateLabel = editing ? StarDiary.fmtK(draft.date) : '오늘 · ' + StarDiary.fmtK(StarDiary.todayISO());

  return (
    <div className="panel" data-screen-label="일기 작성 패널">
      <div className="panel-date">{dateLabel}</div>
      <div className="panel-title">{editing ? '별자리 고치기' : '별자리 완성하기'}</div>

      <div className="field">
        <div className="field-label">별자리의 이름</div>
        <input
          ref={nameRef}
          className="name-input"
          type="text"
          placeholder="예: 오늘도 버텼다"
          maxLength={20}
          value={draft.name}
          onChange={(ev) => set({ name: ev.target.value })}
        />
      </div>

      <ColorPicker value={draft.color} onChange={(color) => set({ color })}></ColorPicker>

      <div className="field">
        <div className="field-label">오늘의 일기</div>
        <textarea
          className="diary-input"
          rows={6}
          placeholder="좋았던 일도, 그렇지 않았던 일도 모두 별이 됩니다."
          value={draft.text}
          onChange={(ev) => set({ text: ev.target.value })}
        ></textarea>
      </div>

      <div className="field">
        <button type="button" className="moments-toggle" onClick={() => setShowMoments(!showMoments)}>
          {showMoments ? '— 별의 순간 접기' : '+ 별 하나하나에 순간 남기기 (선택)'}
        </button>
        {showMoments && (
          <div className="moments-list">
            {draft.stars.map((s, i) => (
              <div className="moment-row" key={i}>
                <span className="moment-no">{i + 1}</span>
                <input
                  type="text"
                  className="moment-input"
                  placeholder="이 별의 순간 — 예: 점심의 짜장면"
                  maxLength={30}
                  value={s.note || ''}
                  onChange={(ev) => setNote(i, ev.target.value)}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>취소</button>
        <button
          type="button"
          className="btn primary"
          disabled={!draft.name.trim()}
          onClick={onSave}
        >
          {editing ? '고쳐 쓰기' : '✦ 별자리 완성'}
        </button>
      </div>
    </div>
  );
}

// ---------- 미니 별자리 (상세 모달용) ----------
function MiniConstellation({ entry, width, height }) {
  const pad = 26;
  const pts = usePMemo(() => {
    const xs = entry.stars.map((s) => s.dx), ys = entry.stars.map((s) => s.dy);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const spanX = Math.max(maxX - minX, 40), spanY = Math.max(maxY - minY, 40);
    const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY, 1.15);
    const ox = (width - spanX * scale) / 2, oy = (height - spanY * scale) / 2;
    return entry.stars.map((s) => ({
      x: ox + (s.dx - minX) * scale,
      y: oy + (s.dy - minY) * scale,
      s: s.s || 1,
      note: s.note,
    }));
  }, [entry, width, height]);
  const color = entry.color || '#FFFFFF';
  const lineCol = color.toUpperCase() === '#FFFFFF' ? '#cfd9ff' : color;

  return (
    <div style={{ position: 'relative', width: width + 'px', height: height + 'px', margin: '0 auto' }}>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        {pts.length > 1 && (
          <polyline
            points={pts.map((p) => p.x + ',' + p.y).join(' ')}
            fill="none"
            stroke={lineCol}
            strokeOpacity="0.6"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ filter: 'drop-shadow(0 0 3px ' + lineCol + ')' }}
          ></polyline>
        )}
      </svg>
      {pts.map((p, i) => {
        const size = 24 * p.s;
        return (
          <React.Fragment key={i}>
            <img
              src="assets/star-glow.png"
              alt=""
              draggable="false"
              className="star-img twinkle-star"
              style={{
                position: 'absolute',
                left: p.x - size / 2 + 'px',
                top: p.y - size / 2 + 'px',
                width: size + 'px',
                height: size + 'px',
                filter: colorGlow(color, 1),
                animationDelay: (i * 0.5).toFixed(2) + 's',
              }}
            />
            {p.note ? (
              <span
                className="mini-no"
                style={{ position: 'absolute', left: p.x + 8 + 'px', top: p.y - 16 + 'px' }}
              >
                {i + 1}
              </span>
            ) : null}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ---------- 별자리 상세 모달 ----------
function DetailModal({ entry, onClose, onEdit, onDelete }) {
  const [confirming, setConfirming] = usePState(false);
  usePEffect(() => { setConfirming(false); }, [entry && entry.id]);
  if (!entry) return null;
  const moments = entry.stars
    .map((s, i) => ({ i: i + 1, note: s.note }))
    .filter((m) => m.note && m.note.trim());

  return (
    <div className="modal-backdrop" onClick={onClose} data-screen-label="별자리 상세">
      <div className="modal-card" onClick={(ev) => ev.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="닫기">×</button>
        <div className="modal-date">{StarDiary.fmtK(entry.date)}</div>
        <div className="modal-name">{entry.name}</div>
        <MiniConstellation entry={entry} width={300} height={190}></MiniConstellation>
        {entry.text && <p className="modal-text">{entry.text}</p>}
        {moments.length > 0 && (
          <div className="modal-moments">
            {moments.map((m) => (
              <div className="modal-moment" key={m.i}>
                <span className="mini-no static">{m.i}</span>
                <span>{m.note}</span>
              </div>
            ))}
          </div>
        )}
        <div className="modal-actions">
          {!confirming ? (
            <button type="button" className="btn ghost danger" onClick={() => setConfirming(true)}>지우기</button>
          ) : (
            <button type="button" className="btn danger-solid" onClick={() => onDelete(entry)}>정말 지울까요?</button>
          )}
          <button type="button" className="btn ghost" onClick={() => onEdit(entry)}>고치기</button>
        </div>
      </div>
    </div>
  );
}

// ---------- 몰입형 돌아보기 오버레이 ----------
function FocusOverlay({ entry, starPts, vw, side, onClose, onEdit, onDelete }) {
  const [confirming, setConfirming] = usePState(false);
  usePEffect(() => { setConfirming(false); }, [entry.id]);
  const moments = entry.stars
    .map((s, i) => ({ note: s.note, p: starPts[i] }))
    .filter((m) => m.note && m.note.trim() && m.p);

  return (
    <div className="focus-overlay" onClick={onClose} data-screen-label="별자리 돌아보기">
      <button type="button" className="focus-back" onClick={onClose}>← 밤하늘로</button>
      {moments.map((m, i) => {
        const left = m.p.x > vw * 0.58;
        return (
          <div
            key={i}
            className={'focus-moment' + (left ? ' left' : '')}
            style={{
              left: m.p.x + (left ? -16 : 16) + 'px',
              top: m.p.y + 'px',
              animationDelay: (1.0 + i * 0.18).toFixed(2) + 's',
            }}
          >
            {m.note}
          </div>
        );
      })}
      <div className={'focus-text' + (side === 'left' ? ' on-left' : '')} onClick={(ev) => ev.stopPropagation()}>
        <div className="modal-date">{StarDiary.fmtK(entry.date)}</div>
        <div className="focus-name">{entry.name}</div>
        {entry.text && <p className="focus-diary">{entry.text}</p>}
        <div className="focus-actions">
          {!confirming ? (
            <button type="button" className="btn ghost danger" onClick={() => setConfirming(true)}>지우기</button>
          ) : (
            <button type="button" className="btn danger-solid" onClick={() => onDelete(entry)}>정말 지울까요?</button>
          )}
          <button type="button" className="btn ghost" onClick={() => onEdit(entry)}>고치기</button>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { ColorPicker, DiaryPanel, MiniConstellation, DetailModal, FocusOverlay });
