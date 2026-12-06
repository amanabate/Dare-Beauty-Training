import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckInResult, QrApiError, submitCheckIn } from '../../data/qrAttendanceApi';
import { announceAttendanceChanged } from '../../data/attendanceMatrixApi';

export type CheckInStep =
  | { kind: 'idle' }
  | { kind: 'locating' }
  | { kind: 'sending'; accuracy: number; attempt: number; waitingForNetwork?: boolean }
  | { kind: 'done'; result: CheckInResult; already?: boolean }
  | { kind: 'failed'; message: string; reason: string | null };

/** Give up on a weak connection after this long overall (then the student can tap Try again). */
const SEND_DEADLINE_MS = 90_000;
/** Each try waits at most this long for the server on a slow connection. */
const TRY_TIMEOUT_MS = 12_000;
/** Wait for a GPS reading at most this long. */
const GPS_DEADLINE_MS = 25_000;

/**
 * Follows this device's GPS from the moment check-in starts (even while the camera is still
 * looking for the code), keeping the best recent reading — so by the time the QR code is read the
 * location is usually ready and check-in is instant.
 */
class GpsTracker {
  private watchId: number | null = null;
  private best: GeolocationPosition | null = null;
  private waiters = new Set<() => void>();
  error: string | null = null;

  start() {
    if (this.watchId !== null) return;
    if (!('geolocation' in navigator)) {
      this.error = 'This browser cannot read your location. Use Chrome or Safari on your phone.';
      return;
    }
    if (!window.isSecureContext) {
      this.error = 'Location only works on a secure (https) page. Open the institute site with https://.';
      return;
    }
    this.error = null;
    this.watchId = navigator.geolocation.watchPosition(
      pos => {
        // Prefer the more accurate reading, unless the one we have is getting old.
        const keep = this.best && Date.now() - this.best.timestamp < 10_000 && this.best.coords.accuracy <= pos.coords.accuracy;
        if (!keep) this.best = pos;
        this.wake();
      },
      err => {
        if (err.code === err.PERMISSION_DENIED) {
          this.error = 'Location permission was denied. Allow location for this site in your browser settings, then try again.';
          this.wake();
        }
        // TIMEOUT / POSITION_UNAVAILABLE: keep watching; the phone often gets a fix a moment later.
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: GPS_DEADLINE_MS },
    );
  }

  stop() {
    if (this.watchId !== null) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
    this.wake();
  }

  private wake() {
    this.waiters.forEach(fn => fn());
  }

  /**
   * A reading no older than `maxAgeMs`, ideally as accurate as `wantAccuracyM`. Waits for it up to
   * GPS_DEADLINE_MS, then settles for the best fresh reading it has (the server has the final say).
   */
  async fix(wantAccuracyM: number, maxAgeMs: number): Promise<GeolocationPosition> {
    this.start();
    const deadline = Date.now() + GPS_DEADLINE_MS;
    for (;;) {
      if (this.error) throw new Error(this.error);
      const b = this.best;
      const fresh = b && Date.now() - b.timestamp <= maxAgeMs;
      if (fresh && b.coords.accuracy <= wantAccuracyM) return b;
      if (Date.now() >= deadline) {
        if (fresh) return b;
        throw new Error('Getting your location took too long. Turn on GPS / precise location, step outside or near a window, and try again.');
      }
      await new Promise<void>(resolve => {
        const done = () => { this.waiters.delete(done); window.clearTimeout(t); resolve(); };
        const t = window.setTimeout(done, 1000);
        this.waiters.add(done);
      });
    }
  }

  /** The newest reading, if it is still fresh: lets the UI show progress. */
  current(maxAgeMs: number) {
    return this.best && Date.now() - this.best.timestamp <= maxAgeMs ? this.best : null;
  }
}

const sleep = (ms: number) => new Promise(r => window.setTimeout(r, ms));

/** Resolves when the device is back online (or after `ms`, to try anyway). */
const waitForOnline = (ms: number) =>
  new Promise<void>(resolve => {
    if (navigator.onLine) { resolve(); return; }
    const done = () => { window.removeEventListener('online', done); window.clearTimeout(t); resolve(); };
    const t = window.setTimeout(done, ms);
    window.addEventListener('online', done);
  });

/**
 * Scanned code → this phone's fresh GPS reading → the server, which verifies everything and
 * records attendance only if it all checks out.
 *
 * Made for slow and patchy connections: GPS starts early (`prepare`), each request has a short
 * time limit and is retried with growing pauses (waiting for the connection to come back when
 * offline), a reading that went stale while waiting is replaced with a new one, and a retry
 * that finds the check-in already saved counts as success.
 */
export function useQrCheckIn(wantAccuracyM = 50, maxLocationAgeS = 60) {
  const [step, setStep] = useState<CheckInStep>({ kind: 'idle' });
  const gps = useRef<GpsTracker | null>(null);
  const runId = useRef(0);

  const tracker = () => (gps.current ??= new GpsTracker());

  useEffect(() => () => gps.current?.stop(), []);

  /** Start GPS now (e.g. when the camera opens), so the location is ready when the code is read. */
  const prepare = useCallback(() => tracker().start(), []);

  const run = useCallback(async (qr: string) => {
    const id = ++runId.current;
    const live = () => runId.current === id;
    // Leave a margin for the time the request spends on the way.
    const maxAgeMs = Math.max(10, maxLocationAgeS - 10) * 1000;
    const t = tracker();
    const deadline = Date.now() + SEND_DEADLINE_MS;
    let attempt = 0;

    for (;;) {
      let pos: GeolocationPosition;
      try {
        if (!t.current(maxAgeMs) || t.current(maxAgeMs)!.coords.accuracy > wantAccuracyM) setStep({ kind: 'locating' });
        pos = await t.fix(wantAccuracyM, maxAgeMs);
      } catch (e) {
        if (live()) setStep({ kind: 'failed', message: e instanceof Error ? e.message : 'Your location could not be read.', reason: 'location_missing' });
        t.stop();
        return;
      }
      if (!live()) return;

      attempt += 1;
      if (!navigator.onLine) {
        setStep({ kind: 'sending', accuracy: pos.coords.accuracy, attempt, waitingForNetwork: true });
        await waitForOnline(Math.max(0, deadline - Date.now()));
        if (!live()) return;
        if (Date.now() - pos.timestamp > maxAgeMs) continue; // reading went stale while offline: take a new one
      }
      setStep({ kind: 'sending', accuracy: pos.coords.accuracy, attempt });

      try {
        const result = await submitCheckIn({
          qr,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          locationTimestamp: Math.round(pos.timestamp),
        }, TRY_TIMEOUT_MS);
        announceAttendanceChanged(); // the Activity Matrix fills in at once
        if (live()) setStep({ kind: 'done', result });
        t.stop();
        return;
      } catch (e) {
        if (!live()) return;
        const err = e instanceof QrApiError ? e : null;

        // A retry after a lost reply: the check-in was saved the first time.
        if (err?.reason === 'already_checked_in') {
          setStep({ kind: 'done', already: true, result: { message: err.message, data: { status: 'Present', date: '', checkedInAt: null, distanceM: NaN } } });
          t.stop();
          return;
        }
        // Weak / no connection, or the reading aged on the way: try again while there is time.
        const retryable = err?.reason === 'network' || err?.status === 429 || (err?.status ?? 0) >= 500 || err?.reason === 'location_stale';
        if (retryable && Date.now() < deadline) {
          setStep({ kind: 'sending', accuracy: pos.coords.accuracy, attempt, waitingForNetwork: err?.reason === 'network' });
          await sleep(Math.min(8000, 1000 * 2 ** (attempt - 1)) + (err?.status === 429 ? 10_000 : 0));
          if (!live()) return;
          continue;
        }
        setStep({
          kind: 'failed',
          message: err?.reason === 'network' ? 'The connection is too weak right now. Move to a spot with better signal and tap Try again.' : err?.message ?? 'Check-in failed. Please try again.',
          reason: err?.reason ?? null,
        });
        t.stop();
        return;
      }
    }
  }, [wantAccuracyM, maxLocationAgeS]);

  const reset = useCallback(() => {
    runId.current += 1;
    setStep({ kind: 'idle' });
  }, []);

  return { step, run, prepare, reset };
}
