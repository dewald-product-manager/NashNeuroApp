import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard } from 'react-native';

/** Long enough to read a page of questions or look for a medical aid card. */
const ASK_AFTER_MS = 5 * 60_000;
/** How long the question "are you still there?" waits for an answer. */
const CLEAR_AFTER_MS = 60_000;

/**
 * Watches for someone who walked away from a half-written form. `asking` covers the screen first; `onGone` runs
 * when nobody answers. It goes by the clock, so time with the app closed or the iPad asleep counts too.
 */
export function useIdle(active: boolean, onGone: () => void) {
  const last = useRef(0);
  const gone = useRef(onGone);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    gone.current = onGone;
  });

  const touched = useCallback(() => {
    last.current = Date.now();
  }, []);
  const stay = useCallback(() => {
    last.current = Date.now();
    setAsking(false);
  }, []);

  useEffect(() => {
    if (!active) return;
    last.current = Date.now();
    const look = () => {
      const away = Date.now() - last.current;
      if (away > ASK_AFTER_MS + CLEAR_AFTER_MS) {
        setAsking(false);
        gone.current();
      } else if (away > ASK_AFTER_MS) {
        Keyboard.dismiss();
        setAsking(true);
      }
    };
    const timer = setInterval(look, 2000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') look();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [active]);

  return { asking: active && asking, touched, stay };
}
