import React, { useState, useEffect } from 'react';
import { ref, onValue, update } from 'firebase/database';
import {
  LayoutDashboard,
  Radio,
  Images,
  Monitor,
  Menu,
  X,
  Wifi,
  WifiOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  FileText,
  Video,
  Image as ImageIcon,
} from 'lucide-react';
import { db } from './firebase';
import { AdminTab, DispatchStatus, GalleryMediaItem, OECRecord } from './types';
import {
  getTheme,
  getSpeedDetails,
  getScrollDurationSeconds,
  getTickerAnimationStyle,
} from './constants/themes';
import { LedBoardModule } from './components/LedBoardModule';
import { GalleryModule } from './components/GalleryModule';

const DEFAULT_TICKER_TEXT =
  'ATTENTION DEPARTING OVERSEAS PERSONNEL: ENSURE VALID OEC STAMP BEFORE REACHING IMMIGRATION • GATE CLOSES 20 MIN PRIOR TO DEPARTURE';

export const AdminConsole: React.FC<{ onOpenBoard?: () => void }> = ({ onOpenBoard }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Live Connection & Data States
  const [isConnected, setIsConnected] = useState(false);
  const [records, setRecords] = useState<OECRecord[]>([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(true);

  const [mediaItems, setMediaItems] = useState<GalleryMediaItem[]>([]);
  const [isLoadingMedia, setIsLoadingMedia] = useState(true);

  // /oec_board_settings states
  const [selectedThemeId, setSelectedThemeId] = useState('classic-green');
  const [animationSpeed, setAnimationSpeed] = useState(3);

  // /scrolling_text_settings states
  const [scrollingText, setScrollingText] = useState(DEFAULT_TICKER_TEXT);
  const [animationType, setAnimationType] = useState('Scroll');
  const [scrollSpeed, setScrollSpeed] = useState<'Slow' | 'Normal' | 'Fast'>('Normal');
  const [scrollSpeedSlider, setScrollSpeedSlider] = useState(3);
  const [lastScrollingSavedAt, setLastScrollingSavedAt] = useState<number | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ type, text });
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // 1. Firebase RTDB Connection Telemetry (.info/connected)
  useEffect(() => {
    const connectedRef = ref(db, '.info/connected');
    const unsub = onValue(connectedRef, (snap) => setIsConnected(!!snap.val()));
    return () => unsub();
  }, []);

  // 2. Real-time listener: /oec_board
  useEffect(() => {
    setIsLoadingRecords(true);
    const boardRef = ref(db, 'oec_board');
    const unsub = onValue(
      boardRef,
      (snapshot) => {
        const val = snapshot.val();
        const list: OECRecord[] = [];
        if (val) {
          if (Array.isArray(val)) {
            val.forEach((item, idx) => {
              if (item) {
                const d = item.dataInfo || item.oecNumber || item.oec || item.flight || '';
                const b = item.boardInfo || item.countryInfo || item.country || item.origin || '';
                list.push({
                  ...item,
                  id: String(idx),
                  dataInfo: d,
                  boardInfo: b,
                  progress: item.progress || item.time || item.departure || '',
                  status: item.status || 'Active',
                });
              }
            });
          } else if (typeof val === 'object') {
            Object.entries(val).forEach(([key, item]: [string, any]) => {
              if (item && typeof item === 'object') {
                const d = item.dataInfo || item.oecNumber || item.oec || item.flight || '';
                const b = item.boardInfo || item.countryInfo || item.country || item.origin || '';
                list.push({
                  ...item,
                  id: key,
                  dataInfo: d,
                  boardInfo: b,
                  progress: item.progress || item.time || item.departure || '',
                  status: item.status || 'Active',
                });
              }
            });
          }
        }
        list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
        setRecords(list);
        setIsLoadingRecords(false);
      },
      () => {
        setIsLoadingRecords(false);
      }
    );
    return () => unsub();
  }, []);

  // 3. Real-time listener: /oec_board_settings
  useEffect(() => {
    const settingsRef = ref(db, 'oec_board_settings');
    const unsub = onValue(settingsRef, (snapshot) => {
      const val = snapshot.val();
      if (val && typeof val === 'object') {
        const themeIdFromDb = val.themeId || val.theme || 'classic-green';
        setSelectedThemeId(themeIdFromDb);
        if (typeof val.animationSpeed === 'number') {
          setAnimationSpeed(val.animationSpeed);
        } else if (val.speed) {
          const num = parseInt(val.speed, 10);
          if (num <= 4) setAnimationSpeed(5);
          else if (num <= 6) setAnimationSpeed(4);
          else if (num <= 8) setAnimationSpeed(3);
          else if (num <= 10) setAnimationSpeed(2);
          else setAnimationSpeed(1);
        }
      }
    });
    return () => unsub();
  }, []);

  // 4. Real-time listener: /scrolling_text_settings
  useEffect(() => {
    const scrollingRef = ref(db, 'scrolling_text_settings');
    const unsub = onValue(scrollingRef, (snapshot) => {
      const val = snapshot.val();
      if (val && typeof val === 'object') {
        if (typeof val.text === 'string' && val.text.length > 0) {
          setScrollingText(val.text);
        }
        if (val.animationType) {
          setAnimationType(val.animationType);
        }
        if (val.speed) {
          setScrollSpeed(val.speed);
          if (typeof val.speedValue === 'number') {
            setScrollSpeedSlider(val.speedValue);
          } else if (val.speed === 'Slow') {
            setScrollSpeedSlider(1);
          } else if (val.speed === 'Fast') {
            setScrollSpeedSlider(5);
          } else {
            setScrollSpeedSlider(3);
          }
        }
      }
    });
    return () => unsub();
  }, []);

  // 5. Real-time listener: /website_gallery
  useEffect(() => {
    setIsLoadingMedia(true);
    const galleryRef = ref(db, 'website_gallery');
    const unsub = onValue(
      galleryRef,
      (snapshot) => {
        const val = snapshot.val();
        const list: GalleryMediaItem[] = [];
        if (val) {
          if (Array.isArray(val)) {
            val.forEach((item, idx) => {
              if (item) {
                list.push({
                  ...item,
                  id: String(idx),
                  date:
                    item.date ||
                    (item.createdAt ? new Date(item.createdAt).toISOString().split('T')[0] : ''),
                  downloadURL: item.downloadURL || item.url || '',
                  mediaType:
                    item.mediaType ||
                    (item.fileType?.startsWith('video')
                      ? 'video'
                      : item.fileType === 'application/pdf'
                      ? 'pdf'
                      : 'image'),
                });
              }
            });
          } else if (typeof val === 'object') {
            Object.entries(val).forEach(([key, item]: [string, any]) => {
              if (item && typeof item === 'object') {
                list.push({
                  ...item,
                  id: key,
                  date:
                    item.date ||
                    (item.createdAt ? new Date(item.createdAt).toISOString().split('T')[0] : ''),
                  downloadURL: item.downloadURL || item.url || '',
                  mediaType:
                    item.mediaType ||
                    (item.fileType?.startsWith('video')
                      ? 'video'
                      : item.fileType === 'application/pdf'
                      ? 'pdf'
                      : 'image'),
                });
              }
            });
          }
        }
        list.sort((a, b) => (b.createdAt || b.updatedAt || 0) - (a.createdAt || a.updatedAt || 0));
        setMediaItems(list);
        setIsLoadingMedia(false);
      },
      () => {
        setIsLoadingMedia(false);
      }
    );
    return () => unsub();
  }, []);

  const handleQuickToggleStatus = async (record: OECRecord) => {
    const current = record.status || 'Active';
    const next: DispatchStatus =
      current === 'Active' ? 'Pending' : current === 'Pending' ? 'Inactive' : 'Active';
    try {
      await update(ref(db, `oec_board/${record.id}`), {
        status: next,
        updatedAt: Date.now(),
      });
      showToast(`${record.dataInfo} status updated to ${next}`);
    } catch (err: any) {
      showToast('Status update failed: ' + err.message, 'error');
    }
  };

  const activeTheme = getTheme(selectedThemeId);
  const speedDetails = getSpeedDetails(animationSpeed);
  const scrollDurationSec = getScrollDurationSeconds(scrollSpeedSlider);

  const activeCount = records.filter((r) => (r.status || 'Active') === 'Active').length;
  const pendingCount = records.filter((r) => r.status === 'Pending').length;
  const inactiveCount = records.filter((r) => r.status === 'Inactive').length;

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'led-board', label: 'LED Board', icon: Radio },
    { id: 'gallery', label: 'Gallery', icon: Images },
  ];

  const activeTabLabel = navItems.find((item) => item.id === activeTab)?.label || 'Dashboard';

  const handleNavClick = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-6">
        {/* Sidebar Brand */}
        <div className="px-2 pt-1 pb-4 border-b border-zinc-800/80">
          <div className="text-base font-bold tracking-tight text-white font-display">
            OEC Dispatch Console
          </div>
          <div className="text-xs text-zinc-400 mt-0.5">ok-korean.online Control</div>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1" aria-label="Console Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-400 font-semibold border border-emerald-500/30'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'led-board' && (
                  <span className="text-xs font-mono tabular-nums text-zinc-400">{records.length}</span>
                )}
                {item.id === 'gallery' && (
                  <span className="text-xs font-mono tabular-nums text-zinc-400">{mediaItems.length}</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom RTDB Status & Board Launcher */}
      <div className="space-y-3 pt-4 border-t border-zinc-800/80">
        <div className="px-2 flex items-center gap-2 text-xs">
          {isConnected ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-emerald-400 font-medium">Firebase RTDB Live</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-amber-400 font-medium">Connecting RTDB...</span>
            </>
          )}
        </div>

        {onOpenBoard && (
          <button
            type="button"
            onClick={onOpenBoard}
            className="w-full px-3 py-2.5 rounded-lg text-xs font-semibold text-zinc-100 hover:text-white bg-[#0c0e11] hover:bg-zinc-800 border border-zinc-800 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Monitor className="w-3.5 h-3.5 text-emerald-400" />
            <span>View Live LED Board</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0c0e11] text-zinc-100 flex font-sans">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg bg-[#13161b] border border-zinc-700 shadow-2xl text-xs font-medium max-w-sm"
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span className="text-zinc-100">{toastMessage.text}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-zinc-500 hover:text-zinc-300 ml-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#13161b] border-r border-zinc-800/90 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#13161b] border-r border-zinc-800 h-full z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-3 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-20 bg-[#0c0e11]/95 backdrop-blur-md border-b border-zinc-800/90 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-zinc-400 hover:text-white rounded-lg border border-zinc-800 bg-[#13161b] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-zinc-400 hidden sm:inline">OEC Dispatch</span>
              <span className="text-zinc-600 hidden sm:inline">/</span>
              <h1 className="font-bold text-white font-display tracking-tight truncate">
                {activeTabLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {onOpenBoard && (
              <button
                type="button"
                onClick={onOpenBoard}
                className="px-4 py-2 text-xs font-bold text-zinc-950 bg-emerald-500 hover:bg-emerald-400 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Launch LED Board</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* 4-Column KPI Strip */}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5">
                  <div className="text-xs font-medium text-zinc-400">Active LED Signals</div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                      {activeCount}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-zinc-500">
                      of {records.length} total
                    </span>
                  </div>
                </div>

                <div className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5">
                  <div className="text-xs font-medium text-zinc-400">Pending & Inactive</div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-2xl font-bold font-mono tabular-nums text-amber-400">
                      {pendingCount}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-red-400">
                      {inactiveCount} inactive
                    </span>
                  </div>
                </div>

                <div className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5">
                  <div className="text-xs font-medium text-zinc-400">Website Gallery Assets</div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-2xl font-bold font-mono tabular-nums text-white">
                      {mediaItems.length}
                    </span>
                    <span className="text-xs text-zinc-500">Results · Photos · Videos</span>
                  </div>
                </div>

                <div className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5">
                  <div className="text-xs font-medium text-zinc-400">LED Theme & Flip Speed</div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-lg font-bold font-display truncate" style={{ color: activeTheme.primaryColor }}>
                      {activeTheme.name}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-zinc-400">
                      {speedDetails.flipSpeed}
                    </span>
                  </div>
                </div>
              </section>

              {/* Operational Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left: Recent LED Board Records */}
                <section className="lg:col-span-7 bg-[#13161b] border border-zinc-800/90 rounded-xl flex flex-col justify-between overflow-hidden">
                  <div>
                    <div className="p-5 border-b border-zinc-800/80 flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-white font-display">
                          South Korea & OEC Info Feed
                        </h2>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Real-time signals synced to ok-korean.online
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleNavClick('led-board')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Manage Board</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-zinc-800/80 bg-[#0e1014] text-xs font-semibold text-zinc-400">
                            <th className="py-2.5 px-5">Signal</th>
                            <th className="py-2.5 px-5">Data Info</th>
                            <th className="py-2.5 px-5">Board Info</th>
                            <th className="py-2.5 px-5">Progress</th>
                            <th className="py-2.5 px-5 text-right">Toggle</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60 text-xs sm:text-sm">
                          {isLoadingRecords && records.length === 0 ? (
                            Array.from({ length: 4 }).map((_, i) => (
                              <tr key={i} className="animate-pulse">
                                <td className="py-3 px-5"><div className="h-3.5 w-14 bg-zinc-800 rounded" /></td>
                                <td className="py-3 px-5"><div className="h-3.5 w-20 bg-zinc-800 rounded" /></td>
                                <td className="py-3 px-5"><div className="h-3.5 w-28 bg-zinc-800 rounded" /></td>
                                <td className="py-3 px-5"><div className="h-3.5 w-16 bg-zinc-800 rounded" /></td>
                                <td className="py-3 px-5 text-right"><div className="h-6 w-16 bg-zinc-800 rounded ml-auto" /></td>
                              </tr>
                            ))
                          ) : records.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-12 px-5 text-center">
                                <p className="text-sm font-medium text-zinc-300">No flight records active</p>
                                <p className="text-xs text-zinc-500 mt-1">
                                  Open the LED Board tab to add OEC dispatch records.
                                </p>
                              </td>
                            </tr>
                          ) : (
                            records.slice(0, 6).map((r) => {
                              const st = (r.status as DispatchStatus) || 'Active';
                              const dotClass =
                                st === 'Pending'
                                  ? 'bg-amber-400'
                                  : st === 'Inactive'
                                  ? 'bg-red-500'
                                  : 'bg-emerald-400';
                              const textClass =
                                st === 'Pending'
                                  ? 'text-amber-400'
                                  : st === 'Inactive'
                                  ? 'text-red-400'
                                  : 'text-emerald-400';

                              return (
                                <tr key={r.id} className="hover:bg-zinc-800/30 transition-colors">
                                  <td className="py-3 px-5 whitespace-nowrap">
                                    <span className={`inline-flex items-center gap-2 text-xs font-medium ${textClass}`}>
                                      <span className={`w-2 h-2 rounded-full ${dotClass}`} />
                                      <span>{st}</span>
                                    </span>
                                  </td>
                                  <td className="py-3 px-5 font-mono tabular-nums font-semibold text-white">
                                    {r.dataInfo}
                                  </td>
                                  <td className="py-3 px-5 text-zinc-300">{r.boardInfo}</td>
                                  <td className="py-3 px-5 font-mono tabular-nums text-zinc-400">{r.progress}</td>
                                  <td className="py-3 px-5 text-right">
                                    <button
                                      type="button"
                                      onClick={() => handleQuickToggleStatus(r)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800/70 hover:bg-zinc-800 border border-zinc-700/80 rounded-md transition-colors cursor-pointer"
                                    >
                                      <RefreshCw className="w-3 h-3" />
                                      <span>Toggle</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>

                {/* Right: Live Ticker Summary & Recent Gallery */}
                <div className="lg:col-span-5 flex flex-col gap-6">
                  <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-white font-display">Active Ticker Broadcast</h2>
                      <button
                        type="button"
                        onClick={() => handleNavClick('led-board')}
                        className="text-xs font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        Edit Ticker
                      </button>
                    </div>
                    <div className="bg-black rounded-lg border border-zinc-800 px-3 overflow-hidden flex items-center h-10">
                      <div
                        key={`${animationType}-${scrollDurationSec}-${scrollingText}`}
                        className="whitespace-nowrap font-mono text-xs font-bold tracking-wider inline-block"
                        style={{
                          color: activeTheme.textColor,
                          textShadow: `0 0 8px ${activeTheme.glowColor}`,
                          ...getTickerAnimationStyle(animationType, scrollDurationSec),
                        }}
                      >
                        {scrollingText}
                      </div>
                    </div>
                    <div className="text-xs text-zinc-400 font-mono">
                      {animationType} · {scrollSpeed} ({scrollDurationSec}s cycle)
                    </div>
                  </section>

                  <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold text-white font-display">
                          Recent Center Gallery Uploads
                        </h2>
                        <button
                          type="button"
                          onClick={() => handleNavClick('gallery')}
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
                        >
                          <span>Open Gallery</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {isLoadingMedia && mediaItems.length === 0 ? (
                        <div className="space-y-2 animate-pulse">
                          <div className="h-11 bg-zinc-800/60 rounded-lg" />
                          <div className="h-11 bg-zinc-800/60 rounded-lg" />
                        </div>
                      ) : mediaItems.length === 0 ? (
                        <div className="py-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
                          No media uploaded yet. Go to Gallery to upload images, videos, or PDFs.
                        </div>
                      ) : (
                        <div className="divide-y divide-zinc-800/60">
                          {mediaItems.slice(0, 4).map((item) => {
                            const Icon =
                              item.mediaType === 'pdf'
                                ? FileText
                                : item.mediaType === 'video'
                                ? Video
                                : ImageIcon;
                            return (
                              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-[#0c0e11] border border-zinc-800 flex items-center justify-center text-emerald-400 shrink-0">
                                    <Icon className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-white truncate">
                                      {item.title}
                                    </div>
                                    <div className="text-[11px] text-zinc-400 font-mono">
                                      {item.category} · {item.date || '—'}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'led-board' && (
            <LedBoardModule
              records={records}
              isLoading={isLoadingRecords}
              activeTheme={activeTheme}
              selectedThemeId={selectedThemeId}
              setSelectedThemeId={setSelectedThemeId}
              animationSpeed={animationSpeed}
              setAnimationSpeed={setAnimationSpeed}
              scrollingText={scrollingText}
              setScrollingText={setScrollingText}
              animationType={animationType}
              setAnimationType={setAnimationType}
              scrollSpeed={scrollSpeed}
              setScrollSpeed={setScrollSpeed}
              scrollSpeedSlider={scrollSpeedSlider}
              setScrollSpeedSlider={setScrollSpeedSlider}
              lastScrollingSavedAt={lastScrollingSavedAt}
              onScrollingSaved={setLastScrollingSavedAt}
              showToast={showToast}
            />
          )}

          {activeTab === 'gallery' && (
            <GalleryModule
              mediaItems={mediaItems}
              isLoadingMedia={isLoadingMedia}
              showToast={showToast}
            />
          )}
        </main>
      </div>
    </div>
  );
};

export default AdminConsole;
