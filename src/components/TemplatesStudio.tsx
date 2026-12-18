import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  FileText,
  History,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useI18n } from '../contexts/I18nContext';
import { TemplateBoardArt } from './Illustrations';
import { ModalShell } from './ModalShell';
import type { LegalTemplate, TemplateCustomField, TemplateVersion } from '../types';
import { todayISO } from '../utils/indianFormat';
import {
  ALLOWED_PLACEHOLDERS,
  buildMergedTemplates,
  CUSTOM_TEMPLATE_STARTER,
  findUnknownPlaceholders,
  sanitizeFieldKey,
} from '../utils/templates';
import { validateLegalName } from '../utils/validation';

interface TemplatesStudioProps {
  openCreateSignal?: number;
  onConsumeCreateSignal?: () => void;
}

export const TemplatesStudio: React.FC<TemplatesStudioProps> = ({
  openCreateSignal = 0,
  onConsumeCreateSignal,
}) => {
  const { isAdmin } = useAuth();
  const { t } = useI18n();
  const {
    templates,
    saveTemplate,
    deleteTemplate,
    fetchTemplateVersions,
    restoreTemplateVersion,
  } = useData();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');

  // Editor state
  const [edName, setEdName] = useState('');
  const [edDesc, setEdDesc] = useState('');
  const [edText, setEdText] = useState('');
  const [edApproved, setEdApproved] = useState(false);
  const [edCustomFields, setEdCustomFields] = useState<TemplateCustomField[]>([]);
  const [saveNote, setSaveNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [createError, setCreateError] = useState('');
  const [notice, setNotice] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Add Dynamic Field state
  const [showAddField, setShowAddField] = useState(false);
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldType, setFieldType] = useState<'text' | 'number' | 'date'>('text');
  const [fieldReq, setFieldReq] = useState(true);

  // Version History Drawer state
  const [showHistory, setShowHistory] = useState(false);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versions, setVersions] = useState<TemplateVersion[]>([]);
  const [previewVersion, setPreviewVersion] = useState<TemplateVersion | null>(null);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);

  useEffect(() => {
    if (openCreateSignal > 0) {
      if (isAdmin) {
        setShowNewModal(true);
      }
      onConsumeCreateSignal?.();
    }
  }, [openCreateSignal, isAdmin, onConsumeCreateSignal]);

  const mergedTemplates: Array<LegalTemplate & { isBuiltin: boolean; fallbackText?: string }> = useMemo(
    () => buildMergedTemplates(templates),
    [templates]
  );

  const selectedTemplate = selectedId
    ? mergedTemplates.find((t) => t.id === selectedId) || null
    : null;

  useEffect(() => {
    if (selectedTemplate) {
      setEdName(selectedTemplate.name);
      setEdDesc(selectedTemplate.description || '');
      setEdText(selectedTemplate.text);
      setEdApproved(Boolean(selectedTemplate.approved));
      setEdCustomFields(selectedTemplate.customFields || []);
      setSaveNote('');
      setError('');
      setNotice('');
      setConfirmDelete(false);
      setShowHistory(false);
      setPreviewVersion(null);
    }
  }, [selectedTemplate]);

  const flash = (msg: string) => {
    setNotice(msg);
    setError('');
    setTimeout(() => setNotice(''), 4000);
  };

  const insertPlaceholder = (token: string) => {
    const tag = `{{${token}}}`;
    const el = textareaRef.current;
    if (!el) {
      setEdText((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${tag}`);
      return;
    }
    const start = el.selectionStart ?? edText.length;
    const end = el.selectionEnd ?? edText.length;
    const next = edText.slice(0, start) + tag + edText.slice(end);
    setEdText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + tag.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleAddDynamicField = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = fieldLabel.trim();
    if (!cleanLabel) return;
    let key = sanitizeFieldKey(cleanLabel);
    if (edCustomFields.some((f) => f.key === key)) {
      key = `${key}_${edCustomFields.length + 1}`;
    }
    const nextField: TemplateCustomField = {
      key,
      label: cleanLabel.slice(0, 80),
      inputType: fieldType,
      required: fieldReq,
    };
    setEdCustomFields((prev) => [...prev, nextField]);
    insertPlaceholder(key);
    setFieldLabel('');
    setFieldType('text');
    setFieldReq(true);
    setShowAddField(false);
  };

  const handleSaveTemplate = async () => {
    if (!selectedTemplate || !isAdmin) return;
    const nameErr = validateLegalName(edName, 'Template Name');
    if (nameErr) {
      setError(nameErr);
      return;
    }
    if (!edText.trim()) {
      setError('Template body cannot be empty.');
      return;
    }
    const unknown = findUnknownPlaceholders(edText, edCustomFields);
    if (unknown.length > 0) {
      setError(
        `Unknown placeholders found: ${unknown.map((u) => `{{${u}}}`).join(', ')}. Add them as Dynamic Fields or fix typos before saving.`
      );
      return;
    }

    setSaving(true);
    setError('');
    try {
      const nextVersion = selectedTemplate.version + (templates.some((t) => t.id === selectedTemplate.id) ? 1 : 0);
      await saveTemplate(
        {
          id: selectedTemplate.id,
          name: edName.trim(),
          type: selectedTemplate.type,
          version: Math.max(1, nextVersion),
          text: edText,
          description: edDesc.trim(),
          customFields: edCustomFields,
          approved: edApproved,
          approvedOn: edApproved ? todayISO() : '',
        },
        saveNote.trim() || `Updated ${edName.trim()} (v${Math.max(1, nextVersion)})`
      );
      setSaveNote('');
      flash(`Saved as v${Math.max(1, nextVersion)} and recorded in Version History.`);
    } catch (err) {
      setError((err as Error).message || 'Could not save template.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustomTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const titleErr = validateLegalName(newTitle, 'Template Title');
    if (titleErr) {
      setCreateError(titleErr);
      return;
    }
    const title = newTitle.trim();
    const id = `tpl_${Date.now().toString(36)}`;
    setCreating(true);
    setCreateError('');
    try {
      await saveTemplate(
        {
          id,
          name: title,
          type: 'custom',
          version: 1,
          text: CUSTOM_TEMPLATE_STARTER,
          description: newDesc.trim() || 'Custom blank template with dynamic fields',
          customFields: [],
          approved: false,
          approvedOn: '',
        },
        'Created custom template'
      );
      setShowNewModal(false);
      setNewTitle('');
      setNewDesc('');
      setSelectedId(id);
    } catch (err) {
      setCreateError((err as Error).message || 'Could not create template.');
    } finally {
      setCreating(false);
    }
  };

  const openVersionHistory = async () => {
    if (!selectedTemplate) return;
    setShowHistory(true);
    setVersionsLoading(true);
    setPreviewVersion(null);
    try {
      const list = await fetchTemplateVersions(selectedTemplate.id);
      setVersions(list);
    } catch (err) {
      setError((err as Error).message || 'Could not load version history.');
    } finally {
      setVersionsLoading(false);
    }
  };

  const handleRestoreVersion = async (ver: TemplateVersion) => {
    if (!selectedTemplate || !isAdmin) return;
    setRestoringVersionId(ver.id);
    try {
      await restoreTemplateVersion(selectedTemplate.id, ver);
      setShowHistory(false);
      flash(`Restored content & dynamic fields from v${ver.version}.`);
    } catch (err) {
      setError((err as Error).message || 'Could not restore template version.');
    } finally {
      setRestoringVersionId(null);
    }
  };

  if (selectedTemplate) {
    return (
      <div key={selectedTemplate.id} className="space-y-4 animate-page-enter">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-700 btn-press"
          >
            <ArrowLeft className="w-4 h-4" />
            All Templates
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openVersionHistory}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 btn-press"
            >
              <History className="w-4 h-4" />
              Version History (v{selectedTemplate.version})
            </button>
          </div>
        </div>

        {notice && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-3 text-xs font-medium text-indigo-800 dark:text-indigo-200 animate-banner-in">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 animate-shake">
            {error}
          </div>
        )}

        <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-5 shadow-sm">
          {/* Header Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Template Name *
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={edName}
                onChange={(e) => setEdName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-semibold disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Short Description
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={edDesc}
                onChange={(e) => setEdDesc(e.target.value)}
                placeholder="When to use this template"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
          </div>

          {/* Dynamic Custom Fields Builder */}
          <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-indigo-50/40 dark:bg-slate-950 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Dynamic Custom Fields ({edCustomFields.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Fields added here auto-prompt during the Agreement Wizard and populate into your deed.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddField((v) => !v)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Dynamic Field
                </button>
              )}
            </div>

            {showAddField && isAdmin && (
              <form
                onSubmit={handleAddDynamicField}
                className="rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Field label (e.g. Lock-in Months)"
                    value={fieldLabel}
                    onChange={(e) => setFieldLabel(e.target.value)}
                    className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  />
                  <select
                    value={fieldType}
                    onChange={(e) => setFieldType(e.target.value as 'text' | 'number' | 'date')}
                    className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  >
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                    <option value="date">Date</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={fieldReq}
                      onChange={(e) => setFieldReq(e.target.checked)}
                      className="h-4 w-4 rounded accent-indigo-600"
                    />
                    Compulsory during agreement creation
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddField(false)}
                      className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="min-h-[36px] rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white"
                    >
                      Add &amp; Insert Tag
                    </button>
                  </div>
                </div>
              </form>
            )}

            {edCustomFields.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {edCustomFields.map((cf) => (
                  <div
                    key={cf.key}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">
                        {cf.label} {cf.required ? '*' : ''}
                      </p>
                      <p className="text-[11px] font-mono-num text-indigo-600 dark:text-indigo-400 truncate">
                        {`{{${cf.key}}}`} · {cf.inputType}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => insertPlaceholder(cf.key)}
                            className="min-h-[32px] rounded-lg border border-indigo-200 dark:border-slate-700 px-2 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50"
                          >
                            Insert
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${cf.label}`}
                            onClick={() =>
                              setEdCustomFields((prev) => prev.filter((item) => item.key !== cf.key))
                            }
                            className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-2.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors btn-press"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Body Editor */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Legal Document Clauses
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={edApproved}
                  onChange={(e) => setEdApproved(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                Lawyer Approved
              </label>
            </div>
            <textarea
              ref={textareaRef}
              rows={13}
              disabled={!isAdmin}
              value={edText}
              onChange={(e) => setEdText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs font-mono leading-relaxed disabled:opacity-75 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          {/* Click-to-Insert Built-in Placeholders */}
          <details className="text-xs text-slate-500 dark:text-slate-400">
            <summary className="cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
              Tap to insert standard placeholders ({ALLOWED_PLACEHOLDERS.length})
            </summary>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {ALLOWED_PLACEHOLDERS.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => insertPlaceholder(p)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono text-[11px] hover:border-indigo-400 hover:text-indigo-700 disabled:opacity-50"
                >
                  {`{{${p}}}`}
                </button>
              ))}
            </div>
          </details>

          {isAdmin && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <input
                type="text"
                placeholder="Version note (optional, e.g. Added lock-in clause)"
                value={saveNote}
                onChange={(e) => setSaveNote(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {selectedTemplate.fallbackText && (
                    <button
                      type="button"
                      onClick={() => {
                        setEdText(selectedTemplate.fallbackText || '');
                        flash('Reset editor text to built-in default (tap Save New Version to persist).');
                      }}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Built-in Default
                    </button>
                  )}
                  {!selectedTemplate.isBuiltin && (
                    confirmDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => setConfirmDelete(false)}
                          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 btn-press"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={async () => {
                            setDeleting(true);
                            setError('');
                            try {
                              await deleteTemplate(selectedTemplate.id);
                              setConfirmDelete(false);
                              setSelectedId(null);
                            } catch (err) {
                              setError((err as Error).message || 'Could not delete template.');
                            } finally {
                              setDeleting(false);
                            }
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs disabled:opacity-60 btn-press"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {deleting ? 'Deleting…' : 'Confirm Delete'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 hover:border-rose-300 dark:hover:border-rose-800 transition-colors btn-press"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )
                  )}
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveTemplate}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving…' : 'Save New Version'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Version History Modal */}
        {showHistory && (
          <ModalShell
            onClose={() => setShowHistory(false)}
            title={`Version History · ${selectedTemplate.name}`}
            subtitle="Inspect or restore any saved version anytime"
            closeAriaLabel="Close version history"
            maxWidthClass="sm:max-w-2xl"
          >
            <div className="space-y-4">
                {versionsLoading ? (
                  <p className="text-sm text-slate-500 text-center py-8">Loading saved versions…</p>
                ) : versions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-indigo-200 dark:border-slate-700 p-6 text-center space-y-2.5">
                    <TemplateBoardArt className="w-28 h-24 mx-auto" />
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No historical snapshots saved yet. Save a version in the editor to track history.
                    </p>
                  </div>
                ) : previewVersion ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewVersion(null)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to timeline
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={restoringVersionId === previewVersion.id}
                          onClick={() => handleRestoreVersion(previewVersion)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore v{previewVersion.version}
                        </button>
                      )}
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2">
                      <p className="font-bold">
                        v{previewVersion.version} · {previewVersion.name}
                      </p>
                      <p className="text-slate-500">
                        {previewVersion.note || 'Saved snapshot'} · {previewVersion.savedByEmail}
                      </p>
                      {previewVersion.customFields?.length > 0 && (
                        <p className="text-indigo-600 dark:text-indigo-400">
                          Dynamic fields: {previewVersion.customFields.map((f) => f.label).join(', ')}
                        </p>
                      )}
                      <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800 max-h-72 overflow-y-auto">
                        {previewVersion.text}
                      </pre>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {versions.map((ver) => (
                      <div key={ver.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold font-mono-num">
                            v{ver.version}{' '}
                            <span className="font-sans font-medium text-slate-600 dark:text-slate-300">
                              · {ver.note || 'Saved revision'}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            By {ver.savedByEmail || 'Admin'}{' '}
                            {ver.savedAt?.toDate ? `on ${ver.savedAt.toDate().toLocaleString('en-IN')}` : ''}
                            {ver.customFields?.length ? ` · ${ver.customFields.length} dynamic field(s)` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewVersion(ver)}
                            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={restoringVersionId === ver.id}
                              onClick={() => handleRestoreVersion(ver)}
                              className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Restore
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          </ModalShell>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-gradient-to-br from-indigo-50/70 via-white to-rose-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3.5 min-w-0">
          <TemplateBoardArt className="w-20 h-16 sm:w-24 sm:h-20 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('templatesStudio')}</h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('hubTemplatesSub')} · Built-in deeds &amp; custom dynamic fields
            </p>
          </div>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm btn-press"
          >
            <Plus className="w-4 h-4" />
            New Blank Template
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {mergedTemplates.map((tpl, idx) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => setSelectedId(tpl.id)}
            style={{ '--stagger': idx } as React.CSSProperties}
            className="text-left rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 hover:border-indigo-400 shadow-sm animate-card-in card-interactive"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  {tpl.isBuiltin ? <FileText className="w-4 h-4" /> : <Layers className="w-4 h-4 text-rose-500" />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {tpl.name}
                  </p>
                  <p className="text-[11px] font-mono-num text-indigo-600 dark:text-indigo-400">
                    v{tpl.version} · {tpl.type}
                  </p>
                </div>
              </div>
              {tpl.approved && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Check className="w-3.5 h-3.5" />
                  Approved
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
              {tpl.description || 'Customizable legal agreement template'}
            </p>
            {(tpl.customFields?.length || 0) > 0 && (
              <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                {tpl.customFields?.length} dynamic field{tpl.customFields?.length === 1 ? '' : 's'}
              </p>
            )}
          </button>
        ))}
      </div>

      {/* Create Blank Custom Template Modal */}
      {showNewModal && (
        <ModalShell
          onClose={() => {
            setCreating(false);
            setCreateError('');
            setShowNewModal(false);
          }}
          title="New Custom Blank Template"
          subtitle="Build an agreement clause set with dynamic fields"
          maxWidthClass="sm:max-w-md"
          footer={
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setCreateError('');
                  setShowNewModal(false);
                }}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium btn-press"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="new-template-form"
                disabled={creating}
                className="min-h-[44px] rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 btn-press"
              >
                {creating ? 'Creating…' : 'Create & Edit'}
              </button>
            </div>
          }
        >
          <form id="new-template-form" onSubmit={handleCreateCustomTemplate} noValidate className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Template Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Parking Slot License / Storage Addendum"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Description
              </label>
              <input
                type="text"
                placeholder="Optional summary"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            {createError && (
              <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl p-2.5 animate-shake">
                {createError}
              </p>
            )}
          </form>
        </ModalShell>
      )}
    </div>
  );
};
