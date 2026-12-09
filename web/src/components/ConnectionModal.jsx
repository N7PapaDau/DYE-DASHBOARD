import React, { useState, useRef } from 'react';
import { X, ShieldCheck, Plug, Upload, Sparkles, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { checkProxyHealth } from '../services/apiClient';

export default function ConnectionModal({
  open,
  onClose,
  t,
  proxyUrl,
  proxyToken,
  onConnectLive,
  onUseDemo,
  onImportFile,
}) {
  const [urlInput, setUrlInput] = useState(proxyUrl || 'http://127.0.0.1:8787');
  const [tokenInput, setTokenInput] = useState(proxyToken || '');
  const [status, setStatus] = useState({ type: null, message: '' });
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  if (!open) return null;

  async function handleConnect(e) {
    e.preventDefault();
    setBusy(true);
    setStatus({ type: 'loading', message: t('connecting') });
    try {
      await checkProxyHealth(urlInput, tokenInput);
      const count = await onConnectLive(urlInput.trim(), tokenInput.trim());
      setStatus({ type: 'success', message: t('connectedSuccess', { n: count.toLocaleString() }) });
      setTimeout(() => onClose(), 800);
    } catch (err) {
      setStatus({
        type: 'error',
        message: `${t('connectionError')} (${err.message})`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatus({ type: null, message: '' });
    try {
      const count = await onImportFile(file);
      setStatus({ type: 'success', message: t('connectedSuccess', { n: count.toLocaleString() }) });
      setTimeout(() => onClose(), 700);
    } catch (err) {
      setStatus({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Plug className="h-4 w-4 text-zinc-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{t('modalTitle')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-600/20 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="leading-relaxed">{t('modalSecurityNote')}</p>
          </div>

          <form onSubmit={handleConnect} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {t('proxyUrlLabel')}
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder={t('proxyUrlPlaceholder')}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => setUrlInput('http://127.0.0.1:8787')}
                  className="shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
                >
                  Localhost
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {t('proxyTokenLabel')}
              </label>
              <input
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder={t('proxyTokenPlaceholder')}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            {status.message && (
              <div
                className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs font-medium ${
                  status.type === 'success'
                    ? 'border-emerald-600/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : status.type === 'error'
                    ? 'border-red-600/20 bg-red-500/10 text-red-700 dark:text-red-400'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                }`}
              >
                {status.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />}
                {status.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />}
                {status.type === 'loading' && <Loader2 className="h-4 w-4 shrink-0 animate-spin mt-0.5" />}
                <span>{status.message}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 cursor-pointer"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plug className="h-3.5 w-3.5" />}
                {t('testConnect')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onUseDemo();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t('useDemoData')}
              </button>
            </div>
          </form>

          <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <p className="mb-1 text-xs font-medium text-zinc-800 dark:text-zinc-200">{t('uploadCsvJson')}</p>
            <p className="mb-2.5 text-[11px] text-zinc-500">{t('uploadHint')}</p>
            <input ref={fileRef} type="file" accept=".csv,.json" onChange={handleFileChange} className="hidden" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50/70 px-4 py-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-300 cursor-pointer transition"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{t('importFile')} (.csv / .json)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
