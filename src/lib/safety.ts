// Reporting and blocking users. The server refuses messages and orders between
// blocked users; this module also hides blocked users from the lists.
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { logger } from './logger';
import { useAuth } from '../context/AuthContext';
import { tr } from '../i18n/tr';

export const REPORT_REASONS = [
  ['spam', tr('Spam ou publicité abusive')],
  ['harassment', tr('Harcèlement ou propos haineux')],
  ['inappropriate', tr('Contenu inapproprié')],
  ['fraud', tr('Fraude ou arnaque')],
  ['other', tr('Autre')],
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number][0];

let owner: string | null = null;
let blocked: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function publish(next: ReadonlySet<string>) {
  blocked = next;
  listeners.forEach((l) => l());
}

async function load(userId: string) {
  const { data, error } = await supabase.from('user_blocks').select('blocked_id').eq('blocker_id', userId);
  if (error) { logger.captureError('blocks_load', error); return; }
  if (owner === userId) publish(new Set((data ?? []).map((r) => r.blocked_id as string)));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const snapshot = () => blocked;

/** Ids of the users blocked by the signed-in user */
export function useBlockedIds(): ReadonlySet<string> {
  const { user } = useAuth();
  const ids = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    const next = user?.id ?? null;
    if (next === owner) return;
    owner = next;
    publish(new Set());
    if (next) load(next);
  }, [user?.id]);
  return ids;
}

export async function setBlocked(userId: string, targetId: string, block: boolean): Promise<boolean> {
  const { error } = block
    ? await supabase.from('user_blocks').insert({ blocker_id: userId, blocked_id: targetId })
    : await supabase.from('user_blocks').delete().eq('blocker_id', userId).eq('blocked_id', targetId);
  // 23505: already blocked
  if (error && error.code !== '23505') { logger.captureError('blocks_write', error); return false; }
  const next = new Set(blocked);
  if (block) next.add(targetId); else next.delete(targetId);
  publish(next);
  return true;
}

export async function sendReport(report: {
  reporterId: string; reportedUserId: string; reason: ReportReason; details?: string; messageId?: string;
}): Promise<boolean> {
  const { error } = await supabase.from('content_reports').insert({
    reporter_id: report.reporterId,
    reported_user_id: report.reportedUserId,
    target_type: report.messageId ? 'message' : 'profile',
    target_id: report.messageId ?? null,
    reason: report.reason,
    details: (report.details ?? '').slice(0, 1000),
  });
  if (error) logger.captureError('report_send', error);
  return !error;
}
