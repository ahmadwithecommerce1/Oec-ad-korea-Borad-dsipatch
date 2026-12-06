import React, { useState } from 'react';
import { ref, push, set, update, remove } from 'firebase/database';
import {
  Send,
  Search,
  Pencil,
  Trash2,
  Type,
  Play,
  Save,
  RefreshCw,
  CheckCircle2,
  Plane,
  Globe,
  Clock,
  Activity,
  X,
  Sliders,
  RotateCcw,
} from 'lucide-react';
import { db } from '../firebase';
import {
  DispatchStatus,
  OECRecord,
  LEDTheme,
  BoardAngle,
  BoardAnimationEffect,
  LedSpeedMode,
  SignalColors,
} from '../types';
import {
  LED_THEMES_CONFIG,
  BOARD_ANGLES,
  BOARD_ANIMATION_EFFECTS,
  DEFAULT_SIGNAL_COLORS,
  TEXT_ANIMATION_STYLES,
  getTheme,
  getSpeedDetails,
  getSpeedModeFromValue,
  getValueFromSpeedMode,
  getBoardAngleTransformStyle,
  getBoardAnimationStyle,
  getScrollDurationSeconds,
  getScrollSpeedLabel,
  getTickerAnimationStyle,
  normalizeDispatchStatus,
  getStatusLedStyle,
} from '../constants/themes';

interface LedBoardModuleProps {
  records: OECRecord[];
  isLoading: boolean;
  activeTheme: LEDTheme;
  selectedThemeId: string;
  setSelectedThemeId: (id: string) => void;
  animationSpeed: number;
  setAnimationSpeed: (speed: number) => void;
  boardAngle: BoardAngle;
  setBoardAngle: (angle: BoardAngle) => void;
  animationEffect: BoardAnimationEffect;
  setAnimationEffect: (effect: BoardAnimationEffect) => void;
  signalColors: SignalColors;
  setSignalColors: (colors: SignalColors) => void;
  scrollingText: string;
  setScrollingText: (val: string) => void;
  animationType: string;
  setAnimationType: (val: string) => void;
  scrollSpeed: 'Slow' | 'Normal' | 'Fast';
  setScrollSpeed: (val: 'Slow' | 'Normal' | 'Fast') => void;
  scrollSpeedSlider: number;
  setScrollSpeedSlider: (val: number) => void;
  lastScrollingSavedAt: number | null;
  onScrollingSaved: (ts: number) => void;
  showToast: (text: string, type?: 'success' | 'error') => void;
}

export const LedBoardModule: React.FC<LedBoardModuleProps> = ({
  records,
  isLoading,
  activeTheme,
  selectedThemeId,
  setSelectedThemeId,
  animationSpeed,
  setAnimationSpeed,
  boardAngle,
  setBoardAngle,
  animationEffect,
  setAnimationEffect,
  signalColors,
  setSignalColors,
  scrollingText,
  setScrollingText,
  animationType,
  setAnimationType,
  scrollSpeed,
  setScrollSpeed,
  scrollSpeedSlider,
  setScrollSpeedSlider,
  lastScrollingSavedAt,
  onScrollingSaved,
  showToast,
}) => {
  // Record Form State
  const [dataInfo, setDataInfo] = useState('');
  const [boardInfo, setBoardInfo] = useState('');
  const [progress, setProgress] = useState('');
  const [status, setStatus] = useState<DispatchStatus>('Active');
  const [editingRecord, setEditingRecord] = useState<OECRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Table Filters & Delete Modal
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | DispatchStatus>('ALL');
  const [recordToDelete, setRecordToDelete] = useState<OECRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Save states
  const [isSavingScrollingText, setIsSavingScrollingText] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const scrollDurationSec = getScrollDurationSeconds(scrollSpeedSlider);
  const speedDetails = getSpeedDetails(animationSpeed);
  const currentSpeedMode: LedSpeedMode = getSpeedModeFromValue(animationSpeed);

  const saveBoardSettingsToFirebase = async (overrides?: {
    themeId?: string;
    speedVal?: number;
    angle?: BoardAngle;
    effect?: BoardAnimationEffect;
    signals?: SignalColors;
    notify?: boolean;
  }) => {
    setIsSavingSettings(true);
    const targetThemeId = overrides?.themeId ?? selectedThemeId;
    const targetSpeed = overrides?.speedVal ?? animationSpeed;
    const targetAngle = overrides?.angle ?? boardAngle;
    const targetEffect = overrides?.effect ?? animationEffect;
    const targetSignals = overrides?.signals ?? signalColors;

    const themeObj = getTheme(targetThemeId);
    const details = getSpeedDetails(targetSpeed);

    try {
      await update(ref(db, 'oec_board_settings'), {
        theme: themeObj.key,
        themeId: themeObj.id,
        themeName: themeObj.name,
        boardAngle: targetAngle,
        animationEffect: targetEffect,
        animationSpeedMode: details.mode,
        animationSpeed: targetSpeed,
        speed: details.flipSpeed,
        flipIntervalSeconds: details.flipSeconds,
        blinkRateSeconds: details.blinkSeconds,
        blinkDuration: details.blinkDuration,
        flipDuration: details.flipSpeed,
        primaryColor: themeObj.primaryColor,
        glowColor: themeObj.glowColor,
        dotColor: themeObj.dotColor,
        borderColor: themeObj.borderColor,
        badgeBg: themeObj.badgeBg,
        textColor: themeObj.textColor,
        signalColors: targetSignals,
        tickerText: scrollingText.trim(),
        tickerAnimationType: animationType,
        tickerSpeed: scrollSpeed,
        updatedAt: Date.now(),
      });
      if (overrides?.notify !== false) {
        showToast(
          `Synced /oec_board_settings: ${themeObj.name} · ${targetAngle} · ${targetEffect} · ${details.mode}`
        );
      }
    } catch (err: any) {
      showToast('Failed to save LED settings: ' + err.message, 'error');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSubmitRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dataInfo.trim()) {
      setValidationError('Please enter Data Info (e.g., OEC-8840).');
      return;
    }
    if (!boardInfo.trim()) {
      setValidationError('Please enter Board Info (e.g., Seoul Incheon).');
      return;
    }
    if (!progress.trim()) {
      setValidationError('Please enter Progress (e.g., 12:15 or Boarding).');
      return;
    }

    setValidationError(null);
    setIsSubmitting(true);

    try {
      if (editingRecord) {
        const recordRef = ref(db, `oec_board/${editingRecord.id}`);
        await update(recordRef, {
          dataInfo: dataInfo.trim(),
          boardInfo: boardInfo.trim(),
          progress: progress.trim(),
          status,
          oecNumber: dataInfo.trim(),
          countryInfo: boardInfo.trim(),
          updatedAt: Date.now(),
        });
        showToast(`Updated "${dataInfo.trim()}" on /oec_board`);
        setEditingRecord(null);
      } else {
        const boardRef = ref(db, 'oec_board');
        const newRef = push(boardRef);
        await set(newRef, {
          dataInfo: dataInfo.trim(),
          boardInfo: boardInfo.trim(),
          progress: progress.trim(),
          status,
          oecNumber: dataInfo.trim(),
          countryInfo: boardInfo.trim(),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        showToast(`Dispatched "${dataInfo.trim()}" to /oec_board`);
      }
      setDataInfo('');
      setBoardInfo('');
      setProgress('');
      setStatus('Active');
    } catch (err: any) {
      showToast('Failed to save record: ' + err.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (record: OECRecord) => {
    const current = normalizeDispatchStatus(record.status);
    const next: DispatchStatus =
      current === 'ACTIVE' ? 'Pending' : current === 'PENDING' ? 'Inactive' : 'Active';

    try {
      await update(ref(db, `oec_board/${record.id}`), {
        status: next,
        updatedAt: Date.now(),
      });
      showToast(`${record.dataInfo} status changed to ${next}`);
    } catch (err: any) {
      showToast('Failed to update status: ' + err.message, 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!recordToDelete) return;
    setIsDeleting(true);
    try {
      await remove(ref(db, `oec_board/${recordToDelete.id}`));
      showToast(`Removed "${recordToDelete.dataInfo}" from LED Board`);
      if (editingRecord?.id === recordToDelete.id) {
        setEditingRecord(null);
        setDataInfo('');
        setBoardInfo('');
        setProgress('');
        setStatus('Active');
      }
      setRecordToDelete(null);
    } catch (err: any) {
      showToast('Failed to delete record: ' + err.message, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleStartEdit = (r: OECRecord) => {
    const norm = normalizeDispatchStatus(r.status);
    const normalizedStatus: DispatchStatus =
      norm === 'PENDING' ? 'Pending' : norm === 'INACTIVE' ? 'Inactive' : 'Active';
    setEditingRecord(r);
    setDataInfo(r.dataInfo || '');
    setBoardInfo(r.boardInfo || '');
    setProgress(r.progress || '');
    setStatus(normalizedStatus);
    setValidationError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingRecord(null);
    setDataInfo('');
    setBoardInfo('');
    setProgress('');
    setStatus('Active');
    setValidationError(null);
  };

  const handleScrollSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    setScrollSpeedSlider(val);
    setScrollSpeed(getScrollSpeedLabel(val));
  };

  const handleSaveScrollingText = async () => {
    if (!scrollingText.trim()) {
      showToast('Please enter a ticker message before saving.', 'error');
      return;
    }

    setIsSavingScrollingText(true);
    const durationSec = getScrollDurationSeconds(scrollSpeedSlider);
    const speedLabel = getScrollSpeedLabel(scrollSpeedSlider);

    try {
      await set(ref(db, 'scrolling_text_settings'), {
        text: scrollingText.trim(),
        animationType,
        speed: speedLabel,
        speedDuration: `${durationSec}s`,
        speedSeconds: durationSec,
        duration: `${durationSec}s`,
        speedValue: scrollSpeedSlider,
        updatedAt: Date.now(),
      });
      await update(ref(db, 'oec_board_settings'), {
        tickerText: scrollingText.trim(),
        tickerAnimationType: animationType,
        tickerSpeed: speedLabel,
        updatedAt: Date.now(),
      });
      onScrollingSaved(Date.now());
      showToast('Ticker saved to /scrolling_text_settings & /oec_board_settings');
    } catch (err: any) {
      showToast('Failed to save ticker settings: ' + err.message, 'error');
    } finally {
      setIsSavingScrollingText(false);
    }
  };

  const filteredRecords = records.filter((r) => {
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      (r.dataInfo || '').toLowerCase().includes(q) ||
      (r.boardInfo || '').toLowerCase().includes(q) ||
      (r.progress || '').toLowerCase().includes(q);
    const matchesStatus =
      filterStatus === 'ALL' ||
      normalizeDispatchStatus(r.status) === normalizeDispatchStatus(filterStatus);
    return matchesSearch && matchesStatus;
  });

  const renderLedSignal = (rawStatus?: string) => {
    const led = getStatusLedStyle(rawStatus, signalColors);
    return (
      <span className="inline-flex items-center gap-2 text-xs font-semibold" style={{ color: led.textColor }}>
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{
            backgroundColor: led.dotColor,
            boxShadow: `0 0 8px ${led.glowColor}`,
          }}
        />
        <span>{led.label}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Add / Edit Record Form */}
      <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-5 border-b border-zinc-800/80">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
              {editingRecord ? `Update Record: ${editingRecord.dataInfo}` : 'Add New Dispatch Record'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Publishes directly to South Korea & OEC Info LED Board at{' '}
              <span className="font-mono text-emerald-400">/oec_board</span>
            </p>
          </div>
          {editingRecord && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800/80 hover:bg-zinc-800 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {validationError && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-950/50 border border-red-500/40 text-red-300 text-xs">
            {validationError}
          </div>
        )}

        <form onSubmit={handleSubmitRecord} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Data Info <span className="text-emerald-400">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={dataInfo}
                  onChange={(e) => setDataInfo(e.target.value)}
                  placeholder="e.g. OEC-8840"
                  className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-3.5 pr-9 py-2.5 text-sm text-white font-mono placeholder-zinc-500 outline-none transition-colors"
                />
                <Plane className="w-4 h-4 text-zinc-500 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Board Info <span className="text-emerald-400">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={boardInfo}
                  onChange={(e) => setBoardInfo(e.target.value)}
                  placeholder="e.g. Seoul Incheon"
                  className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-3.5 pr-9 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition-colors"
                />
                <Globe className="w-4 h-4 text-zinc-500 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Progress <span className="text-emerald-400">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={progress}
                  onChange={(e) => setProgress(e.target.value)}
                  placeholder="e.g. 12:15 or Boarding"
                  className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-3.5 pr-9 py-2.5 text-sm text-white font-mono placeholder-zinc-500 outline-none transition-colors"
                />
                <Clock className="w-4 h-4 text-zinc-500 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Status <span className="text-emerald-400">*</span>
              </label>
              <div className="relative">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as DispatchStatus)}
                  className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-3.5 pr-9 py-2.5 text-sm text-white outline-none appearance-none cursor-pointer transition-colors"
                >
                  <option value="Active">Active (Green LED)</option>
                  <option value="Pending">Pending (Amber LED)</option>
                  <option value="Inactive">Inactive (Red LED)</option>
                </select>
                <Activity className="w-4 h-4 text-zinc-500 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-zinc-950 font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{editingRecord ? 'Update LED Record' : 'Submit to LED Board'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. Live Data Table */}
      <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-zinc-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
              Live LED Board Signals ({records.length})
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Green = Active · Amber = Pending · Red = Inactive · Click toggle to cycle live status
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-60">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search flight, origin, progress..."
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 outline-none"
              />
            </div>

            <div className="flex items-center p-1 bg-[#0c0e11] border border-zinc-800 rounded-lg">
              {(['ALL', 'Active', 'Pending', 'Inactive'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(st)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterStatus === st
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800/80 bg-[#0e1014] text-xs font-semibold text-zinc-400">
                <th className="py-3 px-5">LED Signal</th>
                <th className="py-3 px-5">Data Info</th>
                <th className="py-3 px-5">Board Info</th>
                <th className="py-3 px-5">Progress</th>
                <th className="py-3 px-5">Toggle Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-sm">
              {isLoading && records.length === 0 ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 px-5"><div className="h-4 w-16 bg-zinc-800 rounded" /></td>
                    <td className="py-3.5 px-5"><div className="h-4 w-24 bg-zinc-800 rounded" /></td>
                    <td className="py-3.5 px-5"><div className="h-4 w-32 bg-zinc-800 rounded" /></td>
                    <td className="py-3.5 px-5"><div className="h-4 w-20 bg-zinc-800 rounded" /></td>
                    <td className="py-3.5 px-5"><div className="h-7 w-24 bg-zinc-800 rounded" /></td>
                    <td className="py-3.5 px-5 text-right"><div className="h-6 w-14 bg-zinc-800 rounded ml-auto" /></td>
                  </tr>
                ))
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 px-5 text-center">
                    <p className="text-sm font-medium text-zinc-300">
                      {records.length === 0 ? 'No LED board records found in Firebase' : 'No matching records'}
                    </p>
                    <p className="text-xs text-zinc-500 mt-1">
                      {records.length === 0
                        ? 'Use the form above to add your first OEC dispatch record.'
                        : 'Try clearing your search query or switching the status filter.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => {
                  const led = getStatusLedStyle(r.status, signalColors);
                  return (
                    <tr key={r.id} className="hover:bg-zinc-800/30 transition-colors">
                      <td className="py-3 px-5 whitespace-nowrap">{renderLedSignal(r.status)}</td>
                      <td
                        className="py-3 px-5 font-mono tabular-nums font-semibold"
                        style={{ color: led.textColor }}
                      >
                        {r.dataInfo || '—'}
                      </td>
                      <td className="py-3 px-5 text-zinc-200">{r.boardInfo || '—'}</td>
                      <td
                        className="py-3 px-5 font-mono tabular-nums"
                        style={{ color: led.textColor }}
                      >
                        {r.progress || '—'}
                      </td>
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(r)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110"
                          style={{
                            backgroundColor: led.badgeBg,
                            borderColor: led.borderColor,
                            color: led.badgeColor,
                          }}
                          title="Click to cycle status: ACTIVE → PENDING → INACTIVE"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Cycle ({led.label})</span>
                        </button>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(r)}
                            className="p-2 text-zinc-400 hover:text-emerald-400 rounded-md hover:bg-zinc-800 transition-colors cursor-pointer"
                            title="Edit record"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRecordToDelete(r)}
                            className="p-2 text-zinc-400 hover:text-red-400 rounded-md hover:bg-zinc-800 transition-colors cursor-pointer"
                            title="Delete record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. ADVANCED LED BEHAVIOUR CONTROL (Syncs to /oec_board_settings) */}
      <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center border shrink-0"
              style={{ backgroundColor: activeTheme.badgeBg, borderColor: activeTheme.borderColor }}
            >
              <Sliders className="w-4 h-4" style={{ color: activeTheme.primaryColor }} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
                Advanced LED Behaviour Control
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Angle, Animation Effect, LED Text Theme, Signal Colors & Speed synced to{' '}
                <span className="font-mono text-emerald-400">/oec_board_settings</span>
              </p>
            </div>
          </div>

          {isSavingSettings && (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-400">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Syncing to RTDB...</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Angle Control */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              Board Angle (Perspective Mount)
            </label>
            <select
              value={boardAngle}
              onChange={(e) => {
                const angle = e.target.value as BoardAngle;
                setBoardAngle(angle);
                saveBoardSettingsToFirebase({ angle });
              }}
              className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white outline-none cursor-pointer transition-colors"
            >
              {BOARD_ANGLES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-zinc-500">
              {BOARD_ANGLES.find((a) => a.id === boardAngle)?.description}
            </p>
          </div>

          {/* Animation Control */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              Animation Effect (LED Board Transitions)
            </label>
            <select
              value={animationEffect}
              onChange={(e) => {
                const effect = e.target.value as BoardAnimationEffect;
                setAnimationEffect(effect);
                saveBoardSettingsToFirebase({ effect });
              }}
              className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white outline-none cursor-pointer transition-colors"
            >
              {BOARD_ANIMATION_EFFECTS.map((ef) => (
                <option key={ef.id} value={ef.id}>
                  {ef.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-zinc-500">
              {BOARD_ANIMATION_EFFECTS.find((ef) => ef.id === animationEffect)?.description}
            </p>
          </div>

          {/* LED Color Theme */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              LED Color Theme (Board Text & Glow)
            </label>
            <div className="flex items-center gap-3">
              <span
                className="w-4 h-4 rounded-full shrink-0"
                style={{
                  backgroundColor: activeTheme.primaryColor,
                  boxShadow: `0 0 10px ${activeTheme.primaryColor}`,
                }}
              />
              <select
                value={selectedThemeId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedThemeId(id);
                  saveBoardSettingsToFirebase({ themeId: id });
                }}
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white outline-none cursor-pointer transition-colors"
              >
                {LED_THEMES_CONFIG.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.category})
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-zinc-500">
              Text color:{' '}
              <span className="font-mono" style={{ color: activeTheme.textColor }}>
                {activeTheme.textColor}
              </span>
            </p>
          </div>

          {/* Animation Speed */}
          <div className="space-y-2.5 bg-[#0c0e11] border border-zinc-800 rounded-lg p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-zinc-300">Animation Speed</span>
              <div className="flex items-center gap-1 p-0.5 bg-[#13161b] border border-zinc-800 rounded-md">
                {(['Slow', 'Normal', 'Fast'] as const).map((mode) => {
                  const isActive = currentSpeedMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        const val = getValueFromSpeedMode(mode);
                        setAnimationSpeed(val);
                        saveBoardSettingsToFirebase({ speedVal: val });
                      }}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>

            <input
              type="range"
              min="1"
              max="5"
              step="1"
              value={animationSpeed}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                setAnimationSpeed(val);
                saveBoardSettingsToFirebase({ speedVal: val });
              }}
              className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer"
              style={{ accentColor: activeTheme.primaryColor }}
            />

            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-zinc-400">
              <span>Slow (12s)</span>
              <span className="text-emerald-400 font-semibold">
                {speedDetails.mode} · {speedDetails.flipSpeed} flip / {speedDetails.blinkDuration} blink
              </span>
              <span>Fast (3s)</span>
            </div>
          </div>
        </div>

        {/* Active / Pending / Inactive Signal Colors */}
        <div className="bg-[#0c0e11] border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-zinc-200">
                Status LED Signal Colors (Active / Pending / Inactive)
              </div>
              <p className="text-[11px] text-zinc-500">
                Customize signal indicator & badge LED colors rendered on the live dispatch board
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSignalColors(DEFAULT_SIGNAL_COLORS);
                saveBoardSettingsToFirebase({ signals: DEFAULT_SIGNAL_COLORS });
              }}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-emerald-400 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Signal Colors</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                { key: 'active', label: 'Active Signal' },
                { key: 'pending', label: 'Pending Signal' },
                { key: 'inactive', label: 'Inactive Signal' },
              ] as const
            ).map((sig) => (
              <label
                key={sig.key}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[#13161b] border border-zinc-800 rounded-lg cursor-pointer hover:border-zinc-700"
              >
                <span className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{
                      backgroundColor: signalColors[sig.key],
                      boxShadow: `0 0 8px ${signalColors[sig.key]}`,
                    }}
                  />
                  <span>{sig.label}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-zinc-400 uppercase">
                    {signalColors[sig.key]}
                  </span>
                  <input
                    type="color"
                    value={signalColors[sig.key]}
                    onChange={(e) => {
                      const next = { ...signalColors, [sig.key]: e.target.value };
                      setSignalColors(next);
                      saveBoardSettingsToFirebase({ signals: next, notify: false });
                    }}
                    className="w-6 h-6 bg-transparent border-0 p-0 cursor-pointer rounded"
                  />
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Live Perspective & Behaviour Preview */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-medium text-zinc-300">Live Board Perspective & Signal Preview</span>
            <span className="font-mono text-zinc-400">
              {boardAngle} · {animationEffect} · {speedDetails.mode}
            </span>
          </div>
          <div className="bg-black border border-zinc-800 rounded-xl p-5 overflow-hidden flex items-center justify-center">
            <div
              className="w-full max-w-2xl bg-[#07080a] border-2 rounded-xl p-4 transition-all duration-500"
              style={{
                borderColor: activeTheme.primaryColor,
                boxShadow: `0 0 24px ${activeTheme.glowColor}`,
                ...getBoardAngleTransformStyle(boardAngle),
              }}
            >
              <div
                className="flex items-center justify-between border-b pb-2 mb-2 text-xs font-mono font-bold"
                style={{ borderColor: activeTheme.borderColor, color: activeTheme.primaryColor }}
              >
                <span>SOUTH KOREA & OEC INFO</span>
                <span>{activeTheme.name.toUpperCase()}</span>
              </div>

              <div className="flex flex-wrap items-center gap-3 pb-2 mb-2 border-b border-zinc-800/80 text-[10px] font-mono">
                <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: signalColors.active }}>
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: signalColors.active, boxShadow: `0 0 6px ${signalColors.active}` }}
                  />
                  <span>ACTIVE (GREEN)</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: signalColors.pending }}>
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: signalColors.pending, boxShadow: `0 0 6px ${signalColors.pending}` }}
                  />
                  <span>PENDING (AMBER)</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: signalColors.inactive }}>
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: signalColors.inactive, boxShadow: `0 0 6px ${signalColors.inactive}` }}
                  />
                  <span>INACTIVE (RED)</span>
                </span>
              </div>

              <div
                className="divide-y divide-zinc-900/90"
                style={getBoardAnimationStyle(animationEffect, animationSpeed)}
              >
                {(records.length > 0
                  ? records.slice(0, 3)
                  : [
                      { id: 'p1', dataInfo: 'OEC-8840', boardInfo: 'Seoul Incheon', progress: '12:15', status: 'Active' },
                      { id: 'p2', dataInfo: 'OEC-8845', boardInfo: 'Busan Gimhae', progress: '13:40', status: 'Pending' },
                      { id: 'p3', dataInfo: 'OEC-8812', boardInfo: 'Daegu Intl', progress: 'Closed', status: 'Inactive' },
                    ]
                ).map((row) => {
                  const led = getStatusLedStyle(row.status, signalColors);
                  return (
                    <div
                      key={row.id}
                      className="grid grid-cols-12 gap-2 text-xs font-mono items-center py-1.5"
                    >
                      <div
                        className="col-span-4 flex items-center gap-2 font-bold"
                        style={{ color: led.textColor, textShadow: `0 0 6px ${led.glowColor}` }}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: led.dotColor,
                            boxShadow: `0 0 6px ${led.glowColor}`,
                          }}
                        />
                        <span className="truncate">{row.dataInfo || 'OEC-8840'}</span>
                      </div>
                      <div className="col-span-4 text-zinc-200 truncate">
                        {row.boardInfo || 'Seoul Incheon'}
                      </div>
                      <div className="col-span-2 truncate" style={{ color: led.textColor }}>
                        {row.progress || '12:15'}
                      </div>
                      <div className="col-span-2 text-right">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold border"
                          style={{
                            color: led.badgeColor,
                            borderColor: led.borderColor,
                            backgroundColor: led.badgeBg,
                          }}
                        >
                          {led.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => saveBoardSettingsToFirebase({ notify: true })}
            disabled={isSavingSettings}
            className="w-full sm:w-auto px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isSavingSettings ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Save All LED Behaviour Settings</span>
          </button>
        </div>
      </section>

      {/* 4. Live Ticker Control */}
      <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Type className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
                Live Ticker Control
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Broadcasts scrolling notices to{' '}
                <span className="font-mono text-emerald-400">/scrolling_text_settings</span> &{' '}
                <span className="font-mono text-emerald-400">/oec_board_settings</span>
              </p>
            </div>
          </div>

          {lastScrollingSavedAt && (
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>Synced to Firebase</span>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="block text-xs font-medium text-zinc-300">
                Ticker Message <span className="text-emerald-400">*</span>
              </label>
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="text-zinc-500">Presets:</span>
                <button
                  type="button"
                  onClick={() =>
                    setScrollingText(
                      'ATTENTION DEPARTING OVERSEAS PERSONNEL: ENSURE VALID OEC STAMP BEFORE REACHING IMMIGRATION • GATE CLOSES 20 MIN PRIOR'
                    )
                  }
                  className="text-emerald-400 hover:text-emerald-300 hover:underline cursor-pointer"
                >
                  OEC Gate Notice
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    setScrollingText(
                      'FLIGHT CLEARANCE ACTIVE • PASSENGERS WITH APPROVED OEC PROCEED TO DESIGNATED TERMINAL GATES'
                    )
                  }
                  className="text-zinc-300 hover:text-white hover:underline cursor-pointer"
                >
                  Clearance Active
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    setScrollingText(
                      'WEATHER ADVISORY: SCHEDULED DEPARTURES RUNNING ON TIME • PLEASE MONITOR REAL-TIME LED SIGNALS'
                    )
                  }
                  className="text-zinc-300 hover:text-white hover:underline cursor-pointer"
                >
                  Weather Advisory
                </button>
              </div>
            </div>

            <textarea
              rows={2}
              value={scrollingText}
              onChange={(e) => setScrollingText(e.target.value)}
              placeholder="Enter notice message to broadcast on the public LED board..."
              className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg p-3 text-sm text-white font-mono placeholder-zinc-500 outline-none resize-none transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Ticker Animation Type</label>
              <select
                value={animationType}
                onChange={(e) => setAnimationType(e.target.value)}
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white outline-none cursor-pointer transition-colors"
              >
                {TEXT_ANIMATION_STYLES.map((style) => (
                  <option key={style.id} value={style.id}>
                    {style.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-zinc-500">
                {TEXT_ANIMATION_STYLES.find((s) => s.id === animationType)?.description}
              </p>
            </div>

            <div className="space-y-2.5 bg-[#0c0e11] border border-zinc-800 rounded-lg p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-zinc-300">Ticker Speed</span>
                <div className="flex items-center gap-1 p-0.5 bg-[#13161b] border border-zinc-800 rounded-md">
                  {(['Slow', 'Normal', 'Fast'] as const).map((mode) => {
                    const active = scrollSpeed === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setScrollSpeed(mode);
                          setScrollSpeedSlider(mode === 'Slow' ? 1 : mode === 'Fast' ? 5 : 3);
                        }}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>

              <input
                type="range"
                min="1"
                max="5"
                step="1"
                value={scrollSpeedSlider}
                onChange={handleScrollSliderChange}
                className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />

              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-zinc-400">
                <span>Slow (28s)</span>
                <span className="text-emerald-400 font-semibold">{scrollDurationSec}s cycle</span>
                <span>Fast (6s)</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="flex items-center gap-1.5 font-medium text-zinc-300">
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>Real-Time Ticker Preview</span>
              </span>
              <span className="font-mono tabular-nums text-zinc-400">
                {animationType} · {scrollSpeed} ({scrollDurationSec}s)
              </span>
            </div>

            <div className="bg-black rounded-lg border border-zinc-800 px-3 overflow-hidden flex items-center h-11">
              <div
                key={`${animationType}-${scrollDurationSec}-${scrollingText}`}
                className="whitespace-nowrap font-mono text-xs sm:text-sm font-bold tracking-wider inline-block select-none"
                style={{
                  color: activeTheme.textColor,
                  textShadow: `0 0 10px ${activeTheme.glowColor}`,
                  ...getTickerAnimationStyle(animationType, scrollDurationSec),
                }}
              >
                {scrollingText || 'Type a message above to preview the live ticker...'}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveScrollingText}
              disabled={isSavingScrollingText}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isSavingScrollingText ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isSavingScrollingText ? 'Saving Ticker...' : 'Save Live Ticker'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Delete Confirmation Modal */}
      {recordToDelete && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#13161b] border border-zinc-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Delete Dispatch Record?</h3>
              <button
                type="button"
                onClick={() => setRecordToDelete(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Remove <strong className="text-white font-mono">{recordToDelete.dataInfo}</strong> ({recordToDelete.boardInfo}) from the live LED board?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setRecordToDelete(null)}
                className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-500 rounded-lg cursor-pointer"
              >
                {isDeleting ? 'Deleting...' : 'Delete Record'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
