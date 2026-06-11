// 별자리 일기 — 달력 팝오버
const { useState: useCState, useEffect: useCEffect, useRef: useCRef } = React;

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

function CalendarPopover({ year, month, entries, onPickEntry, onClose }) {
  const ref = useCRef(null);
  useCEffect(() => {
    const onDown = (ev) => {
      if (ref.current && !ref.current.contains(ev.target)) onClose();
    };
    const onKey = (ev) => { if (ev.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const first = new Date(year, month - 1, 1);
  const startDow = first.getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const byDay = {};
  for (const e of entries) {
    const d = Number(e.date.split('-')[2]);
    (byDay[d] = byDay[d] || []).push(e);
  }
  const today = StarDiary.todayISO();
  const [ty, tm, td] = today.split('-').map(Number);

  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="cal-pop" ref={ref} data-screen-label="달력">
      <div className="cal-grid">
        {DOW.map((d) => (
          <div key={d} className="cal-dow">{d}</div>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <div key={'e' + i}></div>;
          const list = byDay[d] || [];
          const isToday = year === ty && month === tm && d === td;
          return (
            <button
              key={d}
              type="button"
              className={'cal-day' + (list.length ? ' has' : '') + (isToday ? ' today' : '')}
              title={list.map((e) => e.name).join(', ')}
              onClick={() => { if (list.length) onPickEntry(list[0]); }}
            >
              <span className="cal-num">{d}</span>
              <span className="cal-dots">
                {list.slice(0, 3).map((e, j) => (
                  <span
                    key={j}
                    className="cal-dot"
                    style={{
                      background: e.color || '#fff',
                      boxShadow: '0 0 5px ' + (e.color || '#fff'),
                    }}
                  ></span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="cal-hint">별이 뜬 날을 누르면 그날의 기록이 열립니다</div>
    </div>
  );
}

Object.assign(window, { CalendarPopover });
