import type React from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.1';

export const APP_BUILD_CODE = (() => {
  const parts = APP_VERSION.split('.').map((n) => parseInt(n, 10));
  const major = Number.isFinite(parts[0]) ? parts[0] : 1;
  const minor = Number.isFinite(parts[1]) ? parts[1] : 0;
  const patch = Number.isFinite(parts[2]) ? parts[2] : 0;
  return Math.max(1, major * 10000 + minor * 100 + patch);
})();

export interface NativeExportFilePayload {
  filename: string;
  mimeType: string;
  base64: string;
}

interface NativeFileExportPlugin {
  saveToDownloads(options: {
    files: NativeExportFilePayload[];
    shareAfterSave?: boolean;
    title?: string;
  }): Promise<{ savedCount: number; location: string }>;
  shareFiles(options: {
    title?: string;
    files: NativeExportFilePayload[];
    alsoSaveToDownloads?: boolean;
  }): Promise<{ sharedCount: number }>;
  printPdf(options: {
    filename: string;
    base64: string;
  }): Promise<{ printed: boolean }>;
  openExternalUrl(options: { url: string }): Promise<void>;
}

interface NativeGoogleAuthPlugin {
  signIn(options?: { webClientId?: string }): Promise<{
    idToken: string;
    email?: string;
    displayName?: string;
  }>;
  signOut(): Promise<void>;
}

const NativeFileExport = registerPlugin<NativeFileExportPlugin>('NativeFileExport');
const NativeGoogleAuth = registerPlugin<NativeGoogleAuthPlugin>('NativeGoogleAuth');

export function isNativeCapacitorApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function textToBase64(text: string): string {
  const encoded = new TextEncoder().encode(text);
  return arrayBufferToBase64(encoded.buffer);
}

export function triggerBrowserBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function saveNativeFilesToDownloads(
  files: NativeExportFilePayload[]
): Promise<{ savedCount: number; location: string }> {
  return NativeFileExport.saveToDownloads({ files, shareAfterSave: false });
}

export async function shareNativeFiles(
  title: string,
  files: NativeExportFilePayload[],
  alsoSaveToDownloads = true
): Promise<void> {
  await NativeFileExport.shareFiles({ title, files, alsoSaveToDownloads });
}

export async function printNativePdfFile(filename: string, base64: string): Promise<void> {
  await NativeFileExport.printPdf({ filename, base64 });
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isNativeCapacitorApp()) {
    await NativeFileExport.openExternalUrl({ url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function handleExternalLinkClick(
  e: React.MouseEvent<HTMLAnchorElement>,
  url: string
): void {
  if (!isNativeCapacitorApp()) return;
  e.preventDefault();
  void NativeFileExport.openExternalUrl({ url }).catch(() => {
    window.location.href = url;
  });
}

export async function signInWithNativeGoogle(webClientId?: string): Promise<{
  idToken: string;
  email?: string;
  displayName?: string;
}> {
  return NativeGoogleAuth.signIn(webClientId ? { webClientId } : undefined);
}

export async function signOutNativeGoogle(): Promise<void> {
  if (!isNativeCapacitorApp()) return;
  await NativeGoogleAuth.signOut();
}

export async function saveTextFileToDevice(options: {
  filename: string;
  content: string;
  mimeType: string;
}): Promise<'native' | 'browser'> {
  const { filename, content, mimeType } = options;
  if (isNativeCapacitorApp()) {
    await saveNativeFilesToDownloads([
      {
        filename,
        mimeType,
        base64: textToBase64(content),
      },
    ]);
    return 'native';
  }
  const blob = new Blob([content], { type: mimeType });
  triggerBrowserBlobDownload(blob, filename);
  return 'browser';
}
