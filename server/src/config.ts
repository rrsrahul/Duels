const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);

function argPort(): string | undefined {
  const i = process.argv.indexOf("--port");
  return i >= 0 ? process.argv[i + 1] : undefined;
}

export const config = {
  /** `--port N` (used by the dev script) wins over $PORT so the dev proxy target stays fixed. */
  port: num(argPort(), num(process.env.PORT, 3001)),
  /** Comma-separated list of allowed origins when the client is hosted elsewhere. */
  corsOrigin: process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()).filter(Boolean),
  countdownSeconds: num(process.env.COUNTDOWN_SECONDS, 3),
  disconnectGraceMs: num(process.env.DISCONNECT_GRACE_MS, 15_000),
  maxMatchMs: num(process.env.MAX_MATCH_MS, 30 * 60_000),
  rateLimit: {
    /** game:action bucket */
    actionBurst: 30,
    actionPerSec: 20,
    /** everything else */
    otherBurst: 10,
    otherPerSec: 2,
  },
};
