import React, { useState, useEffect, useRef } from 'react';
import {
  EncryptedBackupEnvelope,
  FinGlobalBackupPayload,
  MAX_BACKUP_FILE_BYTES,
  SavedBackupSnapshot,
  decryptBackupEnvelope,
  deleteVaultSnapshot,
  downloadEncryptedBackupFile,
  encryptBackupPayload,
  fetchEncryptedBackupFromApi,
  isEncryptedBackupEnvelope,
  listSavedVaultSnapshots,
  saveVaultSnapshot,
  uploadEncryptedBackupToApi,
} from '../../services/backupService';
import {
  X,
  Cloud,
  CloudUpload,
  CloudDownload,
  Lock,
  Unlock,
  ShieldCheck,
  Download,
  Upload,
  Trash2,
  Copy,
  Check,
  Eye,
  EyeOff,
  HardDrive,
  Server,
  AlertTriangle,
  KeyRound,
} from 'lucide-react';

interface CloudBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentState: FinGlobalBackupPayload;
  onRestore: (payload: FinGlobalBackupPayload) => void;
}

export const CloudBackupModal: React.FC<CloudBackupModalProps> = ({
  isOpen,
  onClose,
  currentState,
  onRestore,
}) => {
  const [tab, setTab] = useState<'export' | 'restore' | 'api'>('export');
  const [snapshots, setSnapshots] = useState<SavedBackupSnapshot[]>([]);

  // Export state
  const [backupLabel, setBackupLabel] = useState('');
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [exportConfirm, setExportConfirm] = useState('');
  const [showExportPass, setShowExportPass] = useState(false);

  // Restore state
  const [pendingEnvelope, setPendingEnvelope] = useState<EncryptedBackupEnvelope | null>(null);
  const [restoreSourceName, setRestoreSourceName] = useState('');
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [showRestorePass, setShowRestorePass] = useState(false);

  // Simple Storage API state (kept strictly in memory, never persisted to localStorage)
  const [apiUrl, setApiUrl] = useState('');
  const [apiMethod, setApiMethod] = useState<'PUT' | 'POST'>('PUT');
  const [apiToken, setApiToken] = useState('');
  const [apiPassphrase, setApiPassphrase] = useState('');
  const [showApiSecrets, setShowApiSecrets] = useState(false);

  // Feedback state
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSnapshots(listSavedVaultSnapshots());
      setErrorMsg(null);
      setSuccessMsg(null);
    } else {
      // Wipe sensitive inputs from memory on close
      setExportPassphrase('');
      setExportConfirm('');
      setRestorePassphrase('');
      setApiPassphrase('');
      setApiToken('');
      setPendingEnvelope(null);
      setRestoreSourceName('');
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const clearMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const validateExportPassphrase = (): string | null => {
    if (exportPassphrase.length < 8) {
      return 'A senha de criptografia deve ter pelo menos 8 caracteres.';
    }
    if (exportPassphrase !== exportConfirm) {
      return 'A confirmação da senha não confere.';
    }
    return null;
  };

  const handleSaveToBrowserVault = async () => {
    clearMessages();
    const validationErr = validateExportPassphrase();
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setBusy(true);
    try {
      const envelope = await encryptBackupPayload(currentState, exportPassphrase, backupLabel);
      const updated = saveVaultSnapshot(envelope);
      setSnapshots(updated);
      setBackupLabel('');
      setExportPassphrase('');
      setExportConfirm('');
      setSuccessMsg(`Backup "${envelope.label}" criptografado (AES-256-GCM) e salvo no Cofre do Navegador.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criptografar e salvar backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadEncryptedFile = async () => {
    clearMessages();
    const validationErr = validateExportPassphrase();
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setBusy(true);
    try {
      const envelope = await encryptBackupPayload(currentState, exportPassphrase, backupLabel);
      downloadEncryptedBackupFile(envelope);
      setSuccessMsg(`Arquivo JSON criptografado "${envelope.label}" gerado e baixado com sucesso.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar arquivo de backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyEncryptedJson = async () => {
    clearMessages();
    const validationErr = validateExportPassphrase();
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setBusy(true);
    try {
      const envelope = await encryptBackupPayload(currentState, exportPassphrase, backupLabel);
      await navigator.clipboard.writeText(JSON.stringify(envelope, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      setSuccessMsg('JSON criptografado copiado para a área de transferência.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível copiar para a área de transferência.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    clearMessages();
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setErrorMsg('Arquivo muito grande. O tamanho máximo permitido é 5 MB.');
      return;
    }

    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!isEncryptedBackupEnvelope(parsed)) {
        setErrorMsg('Este arquivo não é um backup criptografado válido do FinGlobal.');
        return;
      }
      setPendingEnvelope(parsed);
      setRestoreSourceName(file.name);
      setRestorePassphrase('');
    } catch {
      setErrorMsg('Não foi possível ler o arquivo selecionado. Verifique se é um JSON válido.');
    }
  };

  const handleSelectSnapshotForRestore = (snap: SavedBackupSnapshot) => {
    clearMessages();
    setPendingEnvelope(snap.envelope);
    setRestoreSourceName(snap.envelope.label);
    setRestorePassphrase('');
  };

  const handleDeleteSnapshot = (id: string) => {
    clearMessages();
    const updated = deleteVaultSnapshot(id);
    setSnapshots(updated);
    if (pendingEnvelope && !updated.some((s) => s.envelope.createdAt === pendingEnvelope.createdAt)) {
      setPendingEnvelope(null);
    }
  };

  const handleConfirmDecryptAndRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    if (!pendingEnvelope) return;

    setBusy(true);
    try {
      const decrypted = await decryptBackupEnvelope(pendingEnvelope, restorePassphrase);
      onRestore(decrypted);
      setPendingEnvelope(null);
      setRestorePassphrase('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao descriptografar backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleApiUpload = async () => {
    clearMessages();
    if (!apiUrl.trim()) {
      setErrorMsg('Informe a URL do endpoint de armazenamento.');
      return;
    }
    if (apiPassphrase.length < 8) {
      setErrorMsg('Informe uma senha de criptografia com pelo menos 8 caracteres.');
      return;
    }

    setBusy(true);
    try {
      const envelope = await encryptBackupPayload(
        currentState,
        apiPassphrase,
        backupLabel || 'Backup Nuvem API'
      );
      await uploadEncryptedBackupToApi(apiUrl, envelope, apiMethod, apiToken);
      setSuccessMsg('Backup criptografado enviado com sucesso para o endpoint informado.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar backup para a API.');
    } finally {
      setBusy(false);
    }
  };

  const handleApiDownloadAndRestore = async () => {
    clearMessages();
    if (!apiUrl.trim()) {
      setErrorMsg('Informe a URL do endpoint de armazenamento.');
      return;
    }
    if (!apiPassphrase) {
      setErrorMsg('Informe a senha para descriptografar o backup da nuvem.');
      return;
    }

    setBusy(true);
    try {
      const envelope = await fetchEncryptedBackupFromApi(apiUrl, apiToken);
      const decrypted = await decryptBackupEnvelope(envelope, apiPassphrase);
      onRestore(decrypted);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao restaurar backup da API.');
    } finally {
      setBusy(false);
    }
  };

  const passphraseStrength =
    exportPassphrase.length === 0
      ? null
      : exportPassphrase.length < 8
      ? { label: 'Curta (mín. 8)', color: 'bg-rose-500', width: 'w-1/4' }
      : exportPassphrase.length >= 12 && /[A-Z]/.test(exportPassphrase) && /[0-9]/.test(exportPassphrase)
      ? { label: 'Forte', color: 'bg-emerald-500', width: 'w-full' }
      : { label: 'Boa', color: 'bg-amber-500', width: 'w-2/3' };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 dark:bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6 animate-fadeIn">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-sky-100 text-sky-800 border border-sky-300 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20">
              <Cloud className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-950 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                Backup em Nuvem & Cofre Criptografado
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20 flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5" /> AES-256-GCM
                </span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Exporte e restaure contas, transações, orçamentos e metas com criptografia ponta a ponta
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-all"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="px-5 pt-3 bg-slate-100 dark:bg-slate-950/40 border-b border-slate-300 dark:border-slate-800 flex items-center gap-2 overflow-x-auto text-xs">
          <button
            type="button"
            onClick={() => {
              clearMessages();
              setTab('export');
            }}
            className={`px-3.5 py-2 rounded-t-xl font-semibold flex items-center gap-1.5 border-b-2 transition-all whitespace-nowrap ${
              tab === 'export'
                ? 'border-sky-700 dark:border-sky-400 text-sky-900 dark:text-sky-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
            }`}
          >
            <CloudUpload className="w-3.5 h-3.5" /> Criar Backup
          </button>

          <button
            type="button"
            onClick={() => {
              clearMessages();
              setTab('restore');
            }}
            className={`px-3.5 py-2 rounded-t-xl font-semibold flex items-center gap-1.5 border-b-2 transition-all whitespace-nowrap ${
              tab === 'restore'
                ? 'border-emerald-700 dark:border-emerald-400 text-emerald-900 dark:text-emerald-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
            }`}
          >
            <CloudDownload className="w-3.5 h-3.5" /> Restaurar / Cofre ({snapshots.length})
          </button>

          <button
            type="button"
            onClick={() => {
              clearMessages();
              setTab('api');
            }}
            className={`px-3.5 py-2 rounded-t-xl font-semibold flex items-center gap-1.5 border-b-2 transition-all whitespace-nowrap ${
              tab === 'api'
                ? 'border-indigo-700 dark:border-indigo-400 text-indigo-900 dark:text-indigo-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
            }`}
          >
            <Server className="w-3.5 h-3.5" /> API de Armazenamento
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          {/* Status alerts */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/40 text-rose-950 dark:text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/40 text-emerald-950 dark:text-emerald-200 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* TAB 1: EXPORT & SAVE */}
          {tab === 'export' && (
            <div className="space-y-4">
              {/* Current State Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800">
                  <span className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400 font-semibold block">Contas</span>
                  <strong className="text-base font-bold text-slate-950 dark:text-slate-100 font-mono tabular-nums">
                    {currentState.accounts.length}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800">
                  <span className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400 font-semibold block">Transações</span>
                  <strong className="text-base font-bold text-slate-950 dark:text-slate-100 font-mono tabular-nums">
                    {currentState.transactions.length}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800">
                  <span className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400 font-semibold block">Orçamentos</span>
                  <strong className="text-base font-bold text-slate-950 dark:text-slate-100 font-mono tabular-nums">
                    {currentState.budgets.length}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800">
                  <span className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400 font-semibold block">Metas</span>
                  <strong className="text-base font-bold text-slate-950 dark:text-slate-100 font-mono tabular-nums">
                    {currentState.goals.length}
                  </strong>
                </div>
              </div>

              {/* Label */}
              <div>
                <label className="block text-slate-800 dark:text-slate-300 mb-1 font-semibold">
                  Nome do Backup (Opcional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  placeholder="Ex: Fechamento Novembro 2026"
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {/* Encryption Passphrase */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-slate-200 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                    Senha de Criptografia (PBKDF2 + AES-256-GCM)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowExportPass((v) => !v)}
                    className="text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200 flex items-center gap-1 text-[11px] font-medium"
                  >
                    {showExportPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showExportPass ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-400 mb-1 font-medium">Senha (mín. 8 caracteres)</label>
                    <input
                      type={showExportPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Digite uma senha forte"
                      value={exportPassphrase}
                      onChange={(e) => setExportPassphrase(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-400 mb-1 font-medium">Confirmar Senha</label>
                    <input
                      type={showExportPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Repita a senha"
                      value={exportConfirm}
                      onChange={(e) => setExportConfirm(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                </div>

                {passphraseStrength && (
                  <div className="space-y-1">
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className={`h-full transition-all ${passphraseStrength.color} ${passphraseStrength.width}`} />
                    </div>
                    <span className="text-[10px] text-slate-600 dark:text-slate-400">
                      Força da senha: <strong className="text-slate-950 dark:text-slate-200">{passphraseStrength.label}</strong>
                    </span>
                  </div>
                )}

                <p className="text-[11px] text-slate-600 dark:text-slate-500 leading-relaxed">
                  A senha nunca é salva no navegador nem enviada em texto puro. Guarde-a com segurança: sem ela, não é possível descriptografar o backup.
                </p>
              </div>

              {/* Action buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveToBrowserVault}
                  className="px-4 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 dark:hover:bg-sky-500 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 shadow-md shadow-sky-600/20 transition-all"
                >
                  <HardDrive className="w-4 h-4" />
                  <span>{busy ? 'Criptografando...' : 'Salvar no Cofre do Navegador'}</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDownloadEncryptedFile}
                  className="px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>{busy ? 'Gerando...' : 'Baixar JSON Criptografado'}</span>
                </button>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleCopyEncryptedJson}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-900 dark:text-slate-200 font-semibold flex items-center justify-center gap-2 transition-all border border-slate-300 dark:border-slate-700"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                )}
                <span>{copied ? 'JSON Criptografado Copiado!' : 'Copiar JSON Criptografado (para Drive / Gist / Notas)'}</span>
              </button>
            </div>
          )}

          {/* TAB 2: RESTORE & BROWSER VAULT */}
          {tab === 'restore' && (
            <div className="space-y-4">
              {/* Upload File Box */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-400 dark:border-slate-700 hover:border-emerald-600 dark:hover:border-emerald-500/60 transition-colors flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">
                    <Upload className="w-5 h-5" />
                  </span>
                  <div>
                    <h4 className="font-bold text-slate-950 dark:text-slate-100">Importar Arquivo `.finglobal.json`</h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Selecione um arquivo de backup criptografado salvo no computador ou nuvem (máx. 5 MB)
                    </p>
                  </div>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-950 dark:text-slate-100 font-semibold whitespace-nowrap border border-slate-300 dark:border-slate-700 transition-all"
                >
                  Escolher Arquivo
                </button>
              </div>

              {/* Decrypt Confirmation Box when an envelope is selected */}
              {pendingEnvelope && (
                <form
                  onSubmit={handleConfirmDecryptAndRestore}
                  className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-400 dark:border-emerald-500/40 space-y-3 animate-fadeIn"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                      <Unlock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      Descriptografar e Restaurar: {restoreSourceName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingEnvelope(null)}
                      className="text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                      aria-label="Cancelar restauração"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-800 dark:text-slate-300 flex flex-wrap gap-3">
                    <span>Contas: <strong>{pendingEnvelope.summary.accounts}</strong></span>
                    <span>•</span>
                    <span>Transações: <strong>{pendingEnvelope.summary.transactions}</strong></span>
                    <span>•</span>
                    <span>Orçamentos: <strong>{pendingEnvelope.summary.budgets}</strong></span>
                    <span>•</span>
                    <span>Metas: <strong>{pendingEnvelope.summary.goals}</strong></span>
                    <span>•</span>
                    <span>Moeda Base: <strong>{pendingEnvelope.summary.baseCurrency}</strong></span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showRestorePass ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        placeholder="Digite a senha usada ao criar este backup"
                        value={restorePassphrase}
                        onChange={(e) => setRestorePassphrase(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-emerald-400 dark:border-emerald-500/40 rounded-xl px-3 py-2 pr-9 text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRestorePass((v) => !v)}
                        className="absolute right-2.5 top-2.5 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200"
                      >
                        {showRestorePass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 disabled:opacity-50 text-white font-bold whitespace-nowrap transition-all"
                    >
                      {busy ? 'Restaurando...' : 'Restaurar Agora'}
                    </button>
                  </div>
                </form>
              )}

              {/* Saved Snapshots Vault */}
              <div className="space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-200 flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                  Snapshots Criptografados no Cofre Local ({snapshots.length})
                </h4>

                {snapshots.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-center text-slate-600 dark:text-slate-500">
                    Nenhum backup salvo no cofre do navegador ainda. Crie um na aba &quot;Criar Backup&quot;.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {snapshots.map((snap) => (
                      <div
                        key={snap.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <span className="font-bold text-slate-950 dark:text-slate-100 truncate">
                              {snap.envelope.label}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-300 font-mono font-bold">
                              {snap.envelope.summary.baseCurrency}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                            {new Date(snap.envelope.createdAt).toLocaleString('pt-BR')} •{' '}
                            {snap.envelope.summary.accounts} contas, {snap.envelope.summary.transactions} transações,{' '}
                            {snap.envelope.summary.budgets} orçamentos, {snap.envelope.summary.goals} metas
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => downloadEncryptedBackupFile(snap.envelope)}
                            className="p-2 rounded-lg bg-white hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white border border-slate-300 dark:border-slate-800"
                            title="Baixar arquivo JSON criptografado"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectSnapshotForRestore(snap)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-600/20 dark:hover:bg-emerald-600/30 text-emerald-900 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 font-semibold"
                          >
                            Restaurar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSnapshot(snap.id)}
                            className="p-2 rounded-lg text-slate-600 dark:text-slate-500 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-slate-200 dark:hover:bg-slate-900"
                            title="Excluir snapshot"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SIMPLE STORAGE API */}
          {tab === 'api' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-300 dark:border-indigo-500/30 text-indigo-950 dark:text-indigo-200 leading-relaxed">
                Conecte qualquer endpoint HTTP de armazenamento JSON (ex.: URL pré-assinada S3/GCS, Cloudflare Worker, JSONBin ou servidor próprio). <strong>Apenas o envelope criptografado em AES-256-GCM trafega pela rede</strong> — sua senha e seu token nunca são salvos no navegador.
              </div>

              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-9">
                  <label className="block text-slate-800 dark:text-slate-300 mb-1 font-semibold">URL do Endpoint (HTTPS)</label>
                  <input
                    type="url"
                    placeholder="https://api.exemplo.com/v1/storage/finglobal-backup"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-slate-800 dark:text-slate-300 mb-1 font-semibold">Método Envio</label>
                  <select
                    value={apiMethod}
                    onChange={(e) => setApiMethod(e.target.value as 'PUT' | 'POST')}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="PUT">PUT</option>
                    <option value="POST">POST</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-800 dark:text-slate-300 mb-1 font-semibold">
                    Token Bearer (Opcional — apenas em memória)
                  </label>
                  <input
                    type={showApiSecrets ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder="Opcional: token de autenticação"
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-800 dark:text-slate-300 font-semibold">Senha de Criptografia</label>
                    <button
                      type="button"
                      onClick={() => setShowApiSecrets((v) => !v)}
                      className="text-[11px] text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200 font-medium"
                    >
                      {showApiSecrets ? 'Ocultar' : 'Mostrar'}
                    </button>
                  </div>
                  <input
                    type={showApiSecrets ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder="Mín. 8 caracteres"
                    value={apiPassphrase}
                    onChange={(e) => setApiPassphrase(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleApiUpload}
                  className="px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 shadow-md shadow-indigo-600/20 transition-all"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>{busy ? 'Enviando...' : 'Enviar Backup Criptografado'}</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleApiDownloadAndRestore}
                  className="px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all"
                >
                  <CloudDownload className="w-4 h-4" />
                  <span>{busy ? 'Baixando...' : 'Baixar e Restaurar da Nuvem'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
