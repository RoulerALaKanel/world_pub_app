import { Platform } from 'react-native';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  level: LogLevel;
  event: string;
  meta?: Record<string, unknown>;
  timestamp: string;
  platform: string;
}

// Buffer up to 100 entries before flushing to Supabase to avoid spamming
const FLUSH_INTERVAL_MS = 10_000;
const MAX_BUFFER = 100;
const buffer: LogEntry[] = [];

let supabaseRef: import('@supabase/supabase-js').SupabaseClient | null = null;

export function initLogger(client: import('@supabase/supabase-js').SupabaseClient): void {
  supabaseRef = client;
  setInterval(flush, FLUSH_INTERVAL_MS);
}

async function flush(): Promise<void> {
  if (!supabaseRef || buffer.length === 0) return;
  const batch = buffer.splice(0, buffer.length);
  try {
    await supabaseRef.from('app_logs').insert(batch);
  } catch {
    // Silently drop — logging must never crash the app
  }
}

function write(level: LogLevel, event: string, meta?: Record<string, unknown>): void {
  const entry: LogEntry = {
    level,
    event,
    meta,
    timestamp: new Date().toISOString(),
    platform: Platform.OS,
  };

  // Always log to console in dev
  if (__DEV__) {
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    fn(`[${level.toUpperCase()}] ${event}`, meta ?? '');
  }

  // Buffer for remote persistence — only warn/error in prod to reduce volume
  if (__DEV__ || level === 'warn' || level === 'error') {
    buffer.push(entry);
    if (buffer.length >= MAX_BUFFER) flush();
  }
}

export const logger = {
  debug: (event: string, meta?: Record<string, unknown>) => write('debug', event, meta),
  info:  (event: string, meta?: Record<string, unknown>) => write('info',  event, meta),
  warn:  (event: string, meta?: Record<string, unknown>) => write('warn',  event, meta),
  error: (event: string, meta?: Record<string, unknown>) => write('error', event, meta),

  // Convenience: capture a caught error
  captureError: (event: string, err: unknown, meta?: Record<string, unknown>) => {
    write('error', event, {
      ...meta,
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
  },
};
