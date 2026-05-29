import { useRef, useCallback } from 'react';

/**
 * Lightweight wall-clock timer for tracking per-question response time.
 * Does not trigger re-renders — read elapsed time on demand.
 */
export function useGameTimer() {
  const startTimeRef = useRef<number>(0);
  const sessionStartRef = useRef<number>(0);

  const startSession = useCallback(() => {
    sessionStartRef.current = Date.now();
  }, []);

  const startQuestion = useCallback(() => {
    startTimeRef.current = Date.now();
  }, []);

  const getQuestionElapsed = useCallback((): number => {
    return Date.now() - startTimeRef.current;
  }, []);

  const getSessionElapsed = useCallback((): number => {
    return Date.now() - sessionStartRef.current;
  }, []);

  return { startSession, startQuestion, getQuestionElapsed, getSessionElapsed };
}
