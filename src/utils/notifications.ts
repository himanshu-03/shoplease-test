import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Agreement, Payment, Shop, Tenant } from '../types';
import { currentMonthISO, daysUntil, formatINR, isEscalationDueSoon } from './indianFormat';

export interface ReminderSettings {
  enabled: boolean;
  notifyRentDue: boolean;
  notifyLeaseExpiry: boolean;
  notifyEscalation: boolean;
  hour: number;
  minute: number;
  rentLeadDays: number;
  expiryLeadDays: number;
}

const STORAGE_KEY = 'shoplease_reminders';

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: true,
  notifyRentDue: true,
  notifyLeaseExpiry: true,
  notifyEscalation: true,
  hour: 9,
  minute: 30,
  rentLeadDays: 2,
  expiryLeadDays: 30,
};

export function loadReminderSettings(): ReminderSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_REMINDER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      notifyRentDue: typeof parsed.notifyRentDue === 'boolean' ? parsed.notifyRentDue : true,
      notifyLeaseExpiry: typeof parsed.notifyLeaseExpiry === 'boolean' ? parsed.notifyLeaseExpiry : true,
      notifyEscalation: typeof parsed.notifyEscalation === 'boolean' ? parsed.notifyEscalation : true,
      hour:
        typeof parsed.hour === 'number' && parsed.hour >= 0 && parsed.hour <= 23
          ? parsed.hour
          : DEFAULT_REMINDER_SETTINGS.hour,
      minute:
        typeof parsed.minute === 'number' && parsed.minute >= 0 && parsed.minute <= 59
          ? parsed.minute
          : DEFAULT_REMINDER_SETTINGS.minute,
      rentLeadDays:
        typeof parsed.rentLeadDays === 'number' && parsed.rentLeadDays >= 0 && parsed.rentLeadDays <= 14
          ? parsed.rentLeadDays
          : DEFAULT_REMINDER_SETTINGS.rentLeadDays,
      expiryLeadDays:
        typeof parsed.expiryLeadDays === 'number' && parsed.expiryLeadDays >= 1 && parsed.expiryLeadDays <= 90
          ? parsed.expiryLeadDays
          : DEFAULT_REMINDER_SETTINGS.expiryLeadDays,
    };
  } catch {
    return DEFAULT_REMINDER_SETTINGS;
  }
}

export function saveReminderSettings(settings: ReminderSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function isNativeNotificationsPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function requestReminderPermission(): Promise<'granted' | 'denied'> {
  if (isNativeNotificationsPlatform()) {
    try {
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'granted') return 'granted';
      const next = await LocalNotifications.requestPermissions();
      return next.display === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    try {
      const res = await Notification.requestPermission();
      return res === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }

  return 'denied';
}

const REMINDER_CHANNEL_ID = 'shoplease-reminders';

async function ensureAndroidChannel(): Promise<void> {
  if (!isNativeNotificationsPlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: REMINDER_CHANNEL_ID,
      name: 'ShopLease Rent & Lease Reminders',
      description: 'Offline due date, lease expiry, and escalation alerts',
      importance: 4,
      visibility: 1,
    });
  } catch {
    // Channel may already exist or not on Android
  }
}

export async function syncScheduledReminders(params: {
  agreements: Agreement[];
  shops: Shop[];
  tenants: Tenant[];
  payments: Payment[];
  buildingName: string;
  settings: ReminderSettings;
}): Promise<number> {
  const { agreements, shops, tenants, payments, buildingName, settings } = params;
  if (!isNativeNotificationsPlatform()) return 0;

  try {
    const pending = await LocalNotifications.getPending();
    const managedIds = pending.notifications
      .filter((n) => n.id >= 1000 && n.id <= 1999)
      .map((n) => ({ id: n.id }));

    if (managedIds.length > 0) {
      await LocalNotifications.cancel({ notifications: managedIds });
    }

    if (!settings.enabled) return 0;

    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return 0;

    await ensureAndroidChannel();

    const now = new Date();
    const thisMonth = currentMonthISO();
    const notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date; allowWhileIdle: boolean };
      channelId: string;
    }> = [];

    let nextId = 1001;

    for (const agr of agreements) {
      if (agr.status !== 'active') continue;
      if (nextId > 1060) break;

      const shop = shops.find((s) => s.id === agr.shopId);
      const tenant = tenants.find((t) => t.id === agr.tenantId);
      const shopLabel = `Shop ${shop?.number || '—'}`;
      const tenantName = tenant?.name || 'Tenant';
      const totalRent = agr.rent + (agr.addons.furniture ? agr.hireRent : 0);

      // 1. Rent due date reminder (this month or next month)
      if (settings.notifyRentDue) {
        const paidThisMonth = payments
          .filter((p) => p.agreementId === agr.id && p.month === thisMonth)
          .reduce((sum, p) => sum + p.received, 0);

        const dueDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          Math.min(28, Math.max(1, agr.dueDay)),
          settings.hour,
          settings.minute,
          0
        );
        dueDate.setDate(dueDate.getDate() - settings.rentLeadDays);

        if (dueDate <= now || paidThisMonth >= totalRent) {
          // Schedule next month's reminder
          dueDate.setMonth(now.getMonth() + 1);
          dueDate.setDate(Math.min(28, Math.max(1, agr.dueDay)) - settings.rentLeadDays);
        }

        if (dueDate > now) {
          notifications.push({
            id: nextId++,
            title: `Rent Due Reminder · ${shopLabel}`,
            body: `${tenantName} (${buildingName}): ${formatINR(totalRent)} due on ${agr.dueDay}th.`,
            schedule: { at: dueDate, allowWhileIdle: false },
            channelId: REMINDER_CHANNEL_ID,
          });
        }
      }

      // 2. Lease expiry reminder
      if (settings.notifyLeaseExpiry) {
        const daysLeft = daysUntil(agr.endDate);
        if (daysLeft > 0 && daysLeft <= Math.max(60, settings.expiryLeadDays)) {
          const expAt = new Date(now.getTime() + 60 * 60 * 1000);
          expAt.setHours(settings.hour, settings.minute, 0, 0);
          if (expAt <= now) expAt.setDate(expAt.getDate() + 1);
          notifications.push({
            id: nextId++,
            title: `Lease Renewal Soon · ${shopLabel}`,
            body: `${tenantName} lease ends in ${daysLeft} days (${agr.endDate}). Prepare Renewal Addendum.`,
            schedule: { at: expAt, allowWhileIdle: false },
            channelId: REMINDER_CHANNEL_ID,
          });
        }
      }

      // 3. Escalation due alert
      if (settings.notifyEscalation && isEscalationDueSoon(agr)) {
        const escAt = new Date(now);
        escAt.setDate(escAt.getDate() + 1);
        escAt.setHours(settings.hour, settings.minute, 0, 0);
        notifications.push({
          id: nextId++,
          title: `Escalation Cycle Due · ${shopLabel}`,
          body: `${tenantName}: +${agr.escalationPct}% every ${agr.escalationYears} yr rent review approaching.`,
          schedule: { at: escAt, allowWhileIdle: false },
          channelId: REMINDER_CHANNEL_ID,
        });
      }
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    return notifications.length;
  } catch {
    return 0;
  }
}
