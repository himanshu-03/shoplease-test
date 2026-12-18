import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { ModalShell } from './ModalShell';
import { APP_BUILD_CODE, APP_VERSION } from '../utils/nativeExport';

interface PrivacyPolicyModalProps {
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({ onClose }) => (
  <ModalShell
    onClose={onClose}
    title="Privacy Policy & App Info"
    subtitle={`ShopLease v${APP_VERSION} (Build ${APP_BUILD_CODE})`}
    closeAriaLabel="Close privacy policy"
    maxWidthClass="sm:max-w-lg"
    footer={
      <button
        type="button"
        onClick={onClose}
        className="w-full min-h-[44px] rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 btn-press"
      >
        Close
      </button>
    }
  >
    <div className="space-y-4 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
      <div className="rounded-xl border border-indigo-100 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-700 dark:text-slate-200">
          ShopLease is a private commercial lease &amp; rent agreement manager. We do not sell data, display ads, or run third-party ad trackers.
        </p>
      </div>

      <section className="space-y-1">
        <h3 className="font-semibold text-slate-900 dark:text-slate-100">1. Data Stored in Your Workspace</h3>
        <p>
          Account details (name, email, login status) and property records you enter (building details, lessor KYC, shop units, tenant details, agreements, audit history, and rent payment logs) are stored securely in Google Firebase Authentication &amp; Cloud Firestore with role-based access rules.
        </p>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-slate-900 dark:text-slate-100">2. Device Permissions Used</h3>
        <ul className="list-disc pl-4 space-y-1">
          <li>
            <strong>Notifications (Optional):</strong> Only requested on Android 13+ if you enable Offline Phone Reminders in Settings.
          </li>
          <li>
            <strong>Downloads &amp; Share:</strong> PDFs, CSV ledgers, and JSON backups are generated locally on your device and saved directly to <code>Downloads/ShopLease</code> without broad storage access on Android 10+.
          </li>
        </ul>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-slate-900 dark:text-slate-100">3. Data Control &amp; Deletion</h3>
        <p>
          Property owners can export full JSON/CSV backups anytime or permanently delete all building records from Settings → Backup &amp; Reset.
        </p>
      </section>
    </div>
  </ModalShell>
);
