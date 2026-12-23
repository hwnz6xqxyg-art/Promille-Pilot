/**
 * Apple-Mail-style row actions: slide a list row leftward and action buttons
 * slide in from the right edge; release past half (or a firm flick) snaps them
 * open, otherwise the row springs back. Only one row is open at a time; any
 * pointer-down outside closes it; a tap on the open row's content just closes.
 * Taps and vertical scrolling stay untouched — the gesture only engages once a
 * pointer moves ≥ 8 px horizontally-dominant.
 */

interface OpenRow {
  row: HTMLElement;
  close: () => void;
}

let openRow: OpenRow | null = null;
let outsideCloserInstalled = false;

function installOutsideCloser(): void {
  if (outsideCloserInstalled) return;
  outsideCloserInstalled = true;
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (openRow && !openRow.row.contains(e.target as Node)) {
        openRow.close();
        openRow = null;
      }
    },
    true,
  );
}

export function attachSwipeActions(row: HTMLElement, content: HTMLElement, actions: HTMLElement): void {
  installOutsideCloser();

  let tx = 0; // current settled translateX (0 = closed, −width = open)
  let drag: { x: number; y: number; startTx: number; width: number; lastX: number; lastT: number; vx: number } | null = null;
  let swiping = false;
  // Clicks arriving before this instant are gesture debris (the click trailing a
  // mouse drag). Time-bounded on purpose: a TOUCH swipe produces no trailing click
  // at all, and a sticky flag would eat the user's next real tap on an action.
  let swallowUntil = 0;
  let actionsW = 0; // cached at drag start; used to derive the reveal progress

  const apply = (x: number): void => {
    content.style.transform = x ? `translateX(${x.toFixed(1)}px)` : '';
    row.classList.toggle('is-revealed', x < 0); // closed: action buttons are not even focusable
    // 0..1 reveal progress — the action blobs fade/scale in with the swipe.
    const w = actionsW || actions.offsetWidth || 1;
    row.style.setProperty('--swipe', Math.min(1, Math.max(0, -x / w)).toFixed(3));
  };
  const close = (): void => {
    tx = 0;
    apply(0);
  };
  const settle = (open: boolean, width: number): void => {
    tx = open ? -width : 0;
    apply(tx);
    if (open) {
      if (openRow && openRow.row !== row) openRow.close();
      openRow = { row, close };
    } else if (openRow?.row === row) {
      openRow = null;
    }
  };

  row.addEventListener('pointerdown', (e) => {
    // Taps on the revealed action buttons are plain clicks — never a gesture.
    if (actions.contains(e.target as Node)) return;
    drag = {
      x: e.clientX,
      y: e.clientY,
      startTx: tx,
      width: Math.max(1, actions.offsetWidth),
      lastX: e.clientX,
      lastT: e.timeStamp,
      vx: 0,
    };
    swiping = false;
  });

  row.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!swiping) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; // undecided
      if (Math.abs(dy) > Math.abs(dx)) {
        drag = null; // vertical wins — the page scroll owns this pointer
        return;
      }
      swiping = true;
      actionsW = drag.width;
      row.classList.add('is-swiping'); // progress-linked blobs, no transitions mid-drag
      row.setPointerCapture(e.pointerId);
      content.style.transition = 'none';
    }
    drag.vx = (e.clientX - drag.lastX) / Math.max(1, e.timeStamp - drag.lastT);
    drag.lastX = e.clientX;
    drag.lastT = e.timeStamp;
    let x = drag.startTx + dx;
    if (x > 0) x *= 0.3; // rubber past the closed edge
    if (x < -drag.width) x = -drag.width + (x + drag.width) * 0.3; // …and past open
    apply(x);
  });

  const release = (): void => {
    const d = drag;
    drag = null;
    if (!d || !swiping) {
      // Plain tap on an open row's content: just close it, swallow the tap.
      if (!swiping && tx !== 0 && d) {
        swallowUntil = performance.now() + 250;
        settle(false, d.width);
      }
      return;
    }
    swiping = false;
    swallowUntil = performance.now() + 250; // a swipe must not fire the row's tap action
    row.classList.remove('is-swiping');
    content.style.transition = '';
    const current = d.startTx + (d.lastX - d.x);
    const open = d.vx < -0.5 ? true : d.vx > 0.5 ? false : current < -d.width / 2;
    settle(open, d.width);
  };
  row.addEventListener('pointerup', release);
  row.addEventListener('pointercancel', release);

  // Capture-phase: eat the click that trails a swipe (or an open-row closing tap).
  // Never swallow clicks on the action blobs themselves — gesture debris always
  // targets the row/content (pointer capture retargets there), so even a tap
  // landing within the window must reach Bearbeiten/Löschen on the first try.
  row.addEventListener(
    'click',
    (e) => {
      if (actions.contains(e.target as Node)) return;
      if (performance.now() < swallowUntil) {
        swallowUntil = 0;
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
}
