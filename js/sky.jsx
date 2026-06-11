// 별자리 일기 — 하늘 렌더링 (배경 반짝임, 별자리 레이어, 물 반영, 그리기 레이어)
const { useState, useEffect, useRef, useMemo, useCallback } = React;

const BG_W = 1920, BG_H = 1200, BG_HORIZON = 0.58;

// 뷰포트 크기 + cover-fit 기준 수평선 y(px) 계산
function useSkyDims() {
  const calc = () => {
    const w = window.innerWidth, h = window.innerHeight;
    const scale = Math.max(w / BG_W, h / BG_H);
    const scaledH = BG_H * scale;
    const offsetY = (scaledH - h) / 2;
    let horizon = BG_HORIZON * scaledH - offsetY;
    horizon = Math.max(h * 0.35, Math.min(h * 0.92, horizon));
    return { w, h, horizon };
  };
  const [dims, setDims] = useState(calc);
  useEffect(() => {
    const onR = () => setDims(calc());
    window.addEventListener('resize', onR);
    return () => window.removeEventListener('resize', onR);
  }, []);
  return dims;
}

// 하늘 좌표(0..1, 0..1=수평선) → 픽셀
 function toPx(st, dims) {
  return { x: st.x * dims.w, y: st.y * dims.horizon };
}

// 균일 스케일: 화면이 작아지면 별자리 모양 그대로 크기만 줄어든다
function uniformScale(dims) {
  return Math.min(dims.w / StarDiary.REF_W, dims.horizon / StarDiary.REF_H);
}

// 앵커(위치) + 디자인px 오프셋(모양) → 화면 픽셀
function entryPts(entry, dims) {
  const S = uniformScale(dims);
  const ax = entry.anchor.x * dims.w;
  const ay = entry.anchor.y * dims.horizon;
  return entry.stars.map((s) => ({ x: ax + s.dx * S, y: ay + s.dy * S }));
}

// 그리는 중인 픽셀 좌표들 → 앵커 + 오프셋 변환
function anchorizeRaw(rawStars, dims) {
  const S = uniformScale(dims);
  const cpx = rawStars.reduce((a, s) => a + s.px, 0) / rawStars.length;
  const cpy = rawStars.reduce((a, s) => a + s.py, 0) / rawStars.length;
  return {
    anchor: { x: cpx / dims.w, y: cpy / dims.horizon },
    stars: rawStars.map((s) => ({ dx: (s.px - cpx) / S, dy: (s.py - cpy) / S, s: s.s || 1, note: s.note || '' })),
  };
}

// ---------- 배경 반짝임 + 별똥별 캔버스 ----------
function TwinkleCanvas({ dims, intensity }) {
  const ref = useRef(null);
  const intensityRef = useRef(intensity);
  intensityRef.current = intensity;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    let raf, alive = true;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const stars = Array.from({ length: 90 }, () => ({
      x: Math.random(), y: Math.random(),
      r: 0.4 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 1.4,
      base: 0.15 + Math.random() * 0.5,
      warm: Math.random() < 0.18,
    }));
    let shooting = null;
    let nextShoot = performance.now() + 9000 + Math.random() * 18000;

    function frame(t) {
      if (!alive) return;
      const w = cv.width = cv.clientWidth;
      const h = cv.height = cv.clientHeight;
      ctx.clearRect(0, 0, w, h);
      const k = intensityRef.current;
      const sec = t / 1000;
      for (const s of stars) {
        const tw = reduced ? 0.7 : 0.5 + 0.5 * Math.sin(sec * s.speed + s.phase);
        ctx.globalAlpha = Math.min(1, s.base * (0.4 + tw) * k * 1.5);
        ctx.fillStyle = s.warm ? '#ffe9cf' : '#e8ecff';
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r * (0.8 + tw * 0.4), 0, 7);
        ctx.fill();
      }
      // 별똥별
      if (!reduced) {
        if (!shooting && t > nextShoot) {
          const x0 = w * (0.15 + Math.random() * 0.7);
          const y0 = h * (0.05 + Math.random() * 0.35);
          const ang = Math.PI * (0.18 + Math.random() * 0.12);
          shooting = { x0, y0, dx: Math.cos(ang), dy: Math.sin(ang), start: t, dur: 1100 };
        }
        if (shooting) {
          const p = (t - shooting.start) / shooting.dur;
          if (p >= 1) {
            shooting = null;
            nextShoot = t + 14000 + Math.random() * 22000;
          } else {
            const len = 130, travel = 320;
            const hx = shooting.x0 + shooting.dx * travel * p;
            const hy = shooting.y0 + shooting.dy * travel * p;
            const fade = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
            const g = ctx.createLinearGradient(hx, hy, hx - shooting.dx * len, hy - shooting.dy * len);
            g.addColorStop(0, 'rgba(255,255,255,' + 0.85 * fade + ')');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.strokeStyle = g;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(hx - shooting.dx * len, hy - shooting.dy * len);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, []);

  return (
    <canvas
      ref={ref}
      style={{ position: 'absolute', left: 0, top: 0, width: dims.w + 'px', height: dims.horizon + 'px', pointerEvents: 'none' }}
    ></canvas>
  );
}

// ---------- 별자리 한 개 (별 + 선 + 라벨) ----------
function colorGlow(color, strength) {
  if (!color || color.toUpperCase() === '#FFFFFF') {
    return 'drop-shadow(0 0 ' + 5 * strength + 'px rgba(200,215,255,0.9)) drop-shadow(0 0 ' + 16 * strength + 'px rgba(170,195,255,0.5))';
  }
  return 'drop-shadow(0 0 ' + 5 * strength + 'px ' + color + ') drop-shadow(0 0 ' + 18 * strength + 'px ' + color + 'AA)';
}

function ConstellationGroup({ entry, dims, lineGlow, labelMode, hovered, onHover, onOpen, justSaved, mirror, arrange, onDragStart, dim, inert }) {
  const pts = entryPts(entry, dims);
  const S = uniformScale(dims);
  const color = entry.color || '#FFFFFF';
  const lineCol = color.toUpperCase() === '#FFFFFF' ? '#cfd9ff' : color;
  const isHover = hovered === entry.id;
  const lineOp = (isHover ? 0.85 : 0.5) * lineGlow;
  const labelPt = useMemo(() => {
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const maxY = Math.max(...pts.map((p) => p.y));
    return { x: cx, y: maxY };
  }, [entry, dims.w, dims.horizon]);

  const interactive = !mirror && !inert && (onOpen || (arrange && onDragStart));
  const handlers = !mirror && !inert && arrange && onDragStart
    ? {
        onMouseEnter: () => onHover(entry.id),
        onMouseLeave: () => onHover(null),
        onPointerDown: (ev) => { ev.stopPropagation(); ev.preventDefault(); onDragStart(entry, ev); },
      }
    : !mirror && !inert && onOpen
    ? {
        onMouseEnter: () => onHover(entry.id),
        onMouseLeave: () => onHover(null),
        onClick: (ev) => { ev.stopPropagation(); onOpen(entry); },
      }
    : {};
  const cursorStyle = arrange ? 'grab' : 'pointer';

  const labelVisible = labelMode === 'always' || (labelMode === 'hover' && isHover);

  return (
    <div className={'cgroup' + (justSaved ? ' just-saved' : '')} style={{ opacity: dim ? 0.13 : 1, transition: 'opacity 1s' }}>
      <svg className="clines" width={dims.w} height={dims.horizon} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}>
        {pts.length > 1 && (
          <polyline
            points={pts.map((p) => p.x + ',' + p.y).join(' ')}
            fill="none"
            stroke={lineCol}
            strokeOpacity={lineOp}
            strokeWidth={isHover ? 1.6 : 1.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ filter: 'drop-shadow(0 0 3px ' + lineCol + ')', transition: 'stroke-opacity .3s, stroke-width .3s' }}
          ></polyline>
        )}
        {pts.length > 1 && interactive && (
          <polyline
            points={pts.map((p) => p.x + ',' + p.y).join(' ')}
            fill="none"
            stroke="rgba(0,0,0,0)"
            strokeWidth="24"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ pointerEvents: 'stroke', cursor: cursorStyle }}
            {...handlers}
          ></polyline>
        )}
      </svg>
      {entry.stars.map((s, i) => {
        const p = pts[i];
        const size = Math.max(13, 26 * (s.s || 1) * S) * (isHover ? 1.18 : 1);
        return (
          <img
            key={i}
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
              filter: colorGlow(color, isHover ? 1.5 : 1),
              animationDelay: (Math.abs(i * 0.7 + (Math.abs(s.dx) / 60) % 1) % 3).toFixed(2) + 's',
              animationDuration: (2.4 + ((Math.abs(s.dy) / 40) % 1) * 2).toFixed(2) + 's',
              cursor: 'default',
              pointerEvents: 'none',
              transition: arrange
                ? 'filter .25s'
                : 'width .25s, height .25s, left .25s, top .25s, filter .25s',
            }}
          />
        );
      })}
      {interactive && entry.stars.map((s, i) => {
        const p = pts[i];
        const hit = Math.max(44, 26 * (s.s || 1) * S + 16);
        return (
          <div
            key={'h' + i}
            style={{
              position: 'absolute',
              left: p.x - hit / 2 + 'px',
              top: p.y - hit / 2 + 'px',
              width: hit + 'px',
              height: hit + 'px',
              borderRadius: '50%',
              cursor: cursorStyle,
              pointerEvents: 'auto',
            }}
            {...handlers}
          ></div>
        );
      })}
      {!mirror && (
        <div
          className="clabel"
          style={{
            position: 'absolute',
            left: labelPt.x + 'px',
            top: labelPt.y + 16 + 'px',
            transform: 'translateX(-50%)',
            opacity: labelVisible ? (isHover ? 0.95 : 0.65) : 0,
            pointerEvents: interactive ? 'auto' : 'none',
            cursor: cursorStyle,
          }}
          {...handlers}
        >
          {entry.name}
        </div>
      )}
    </div>
  );
}

// ---------- 별자리 레이어 ----------
function ConstellationLayer({ entries, dims, lineGlow, labelMode, hovered, onHover, onOpen, justSavedId, mirror, arrange, onDragStart, focusId }) {
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {entries.map((e) => (
        <ConstellationGroup
          key={e.id}
          entry={e}
          dims={dims}
          lineGlow={lineGlow}
          labelMode={labelMode}
          hovered={hovered}
          onHover={onHover}
          onOpen={onOpen}
          justSaved={justSavedId === e.id}
          mirror={mirror}
          arrange={arrange}
          onDragStart={onDragStart}
          dim={!!focusId && e.id !== focusId}
          inert={!!focusId}
        ></ConstellationGroup>
      ))}
    </div>
  );
}

// ---------- 물 반영 ----------
function WaterReflection({ children, dims }) {
  const h = Math.min(dims.h - dims.horizon, dims.horizon * 0.8);
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: dims.horizon + 'px',
        width: '100%',
        height: h + 'px',
        overflow: 'hidden',
        pointerEvents: 'none',
        WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,.85), rgba(0,0,0,0) 80%)',
        maskImage: 'linear-gradient(to bottom, rgba(0,0,0,.85), rgba(0,0,0,0) 80%)',
      }}
    >
      <div
        className="reflection-inner"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: '100%',
          height: dims.horizon + 'px',
          transform: 'scaleY(-0.82) translateY(-100%)',
          transformOrigin: '0 0',
          filter: 'blur(3px) saturate(0.85)',
          opacity: 0.3,
        }}
      >
        {children}
      </div>
    </div>
  );
}

// ---------- 그리기 레이어 (클릭으로 별 놓기, 픽셀 좌표) ----------
function DrawLayer({ dims, draftStars, draftColor, onAddStar, onBelowHorizon }) {
  const [cursor, setCursor] = useState(null);
  const color = draftColor || '#FFFFFF';
  const lineCol = color.toUpperCase() === '#FFFFFF' ? '#cfd9ff' : color;
  const pts = draftStars.map((s) => ({ x: s.px, y: s.py }));

  const handleClick = (ev) => {
    const y = ev.clientY;
    if (y > dims.horizon - 8) {
      onBelowHorizon();
      return;
    }
    onAddStar({
      px: ev.clientX,
      py: y,
      s: 0.85 + Math.random() * 0.45,
      note: '',
    });
  };

  return (
    <div
      style={{ position: 'absolute', inset: 0, cursor: 'crosshair', zIndex: 30 }}
      onClick={handleClick}
      onMouseMove={(ev) => setCursor({ x: ev.clientX, y: ev.clientY })}
      onMouseLeave={() => setCursor(null)}
    >
      <svg width={dims.w} height={dims.h} style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}>
        {pts.length > 1 && (
          <polyline
            points={pts.map((p) => p.x + ',' + p.y).join(' ')}
            fill="none"
            stroke={lineCol}
            strokeOpacity="0.7"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ filter: 'drop-shadow(0 0 4px ' + lineCol + ')' }}
          ></polyline>
        )}
        {pts.length > 0 && cursor && cursor.y < dims.horizon - 8 && (
          <line
            x1={pts[pts.length - 1].x}
            y1={pts[pts.length - 1].y}
            x2={cursor.x}
            y2={cursor.y}
            stroke={lineCol}
            strokeOpacity="0.35"
            strokeWidth="1"
            strokeDasharray="2 6"
            strokeLinecap="round"
          ></line>
        )}
      </svg>
      {draftStars.map((s, i) => {
        const p = pts[i];
        const size = Math.max(14, 30 * (s.s || 1) * uniformScale(dims));
        return (
          <img
            key={i}
            src="assets/star-glow.png"
            alt=""
            draggable="false"
            className="star-img star-pop twinkle-star"
            style={{
              position: 'absolute',
              left: p.x - size / 2 + 'px',
              top: p.y - size / 2 + 'px',
              width: size + 'px',
              height: size + 'px',
              filter: colorGlow(color, 1.2),
              pointerEvents: 'none',
            }}
          />
        );
      })}
      {cursor && cursor.y < dims.horizon - 8 && (
        <div
          style={{
            position: 'absolute',
            left: cursor.x + 'px',
            top: cursor.y + 'px',
            width: '6px',
            height: '6px',
            margin: '-3px 0 0 -3px',
            borderRadius: '50%',
            background: 'rgba(255,255,255,.85)',
            boxShadow: '0 0 10px rgba(255,255,255,.8)',
            pointerEvents: 'none',
          }}
        ></div>
      )}
    </div>
  );
}

Object.assign(window, {
  useSkyDims, toPx, colorGlow, uniformScale, entryPts, anchorizeRaw,
  TwinkleCanvas, ConstellationLayer, ConstellationGroup, WaterReflection, DrawLayer,
});
