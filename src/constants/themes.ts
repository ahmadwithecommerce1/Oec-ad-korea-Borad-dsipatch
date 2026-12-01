import type { CSSProperties } from 'react';
import { BoardTheme, BoardSettings, LEDTheme } from '../types';

export const LED_THEMES_CONFIG: LEDTheme[] = [
  { id: 'classic-green', key: 'green', name: 'Classic Green', category: 'Vintage Airport', primaryColor: '#10b981', glowColor: 'rgba(16, 185, 129, 0.7)', dotColor: '#059669', borderColor: '#10b98166', badgeBg: 'rgba(16, 185, 129, 0.15)', textColor: '#34d399' },
  { id: 'amber-gold', key: 'amber', name: 'Amber Gold', category: 'Split-Flap LED', primaryColor: '#f59e0b', glowColor: 'rgba(245, 158, 11, 0.7)', dotColor: '#d97706', borderColor: '#f59e0b66', badgeBg: 'rgba(245, 158, 11, 0.15)', textColor: '#fbbf24' },
  { id: 'cyan-tech', key: 'cyan', name: 'Cyan Tech', category: 'Air Traffic Control', primaryColor: '#06b6d4', glowColor: 'rgba(6, 182, 212, 0.7)', dotColor: '#0891b2', borderColor: '#06b6d466', badgeBg: 'rgba(6, 182, 212, 0.15)', textColor: '#22d3ee' },
  { id: 'purple-neon', key: 'purple', name: 'Purple Neon', category: 'Synthwave Neon', primaryColor: '#a855f7', glowColor: 'rgba(168, 85, 247, 0.7)', dotColor: '#9333ea', borderColor: '#a855f766', badgeBg: 'rgba(168, 85, 247, 0.15)', textColor: '#c084fc' },
  { id: 'red-alert', key: 'red', name: 'Red Alert', category: 'Emergency Dispatch', primaryColor: '#ef4444', glowColor: 'rgba(239, 68, 68, 0.75)', dotColor: '#dc2626', borderColor: '#ef444466', badgeBg: 'rgba(239, 68, 68, 0.15)', textColor: '#f87171' },
  { id: 'monochrome', key: 'white', name: 'Monochrome', category: 'Crisp Minimalist', primaryColor: '#f4f4f5', glowColor: 'rgba(244, 244, 245, 0.6)', dotColor: '#a1a1aa', borderColor: '#e4e4e766', badgeBg: 'rgba(244, 244, 245, 0.15)', textColor: '#fafafa' },
  { id: 'tokyo-night', key: 'pink', name: 'Tokyo Night', category: 'Night Terminal', primaryColor: '#ec4899', glowColor: 'rgba(236, 72, 153, 0.7)', dotColor: '#db2777', borderColor: '#ec489966', badgeBg: 'rgba(236, 72, 153, 0.15)', textColor: '#f472b6' },
  { id: 'sunset-orange', key: 'orange', name: 'Sunset Orange', category: 'Industrial Solar', primaryColor: '#f97316', glowColor: 'rgba(249, 115, 22, 0.7)', dotColor: '#ea580c', borderColor: '#f9731666', badgeBg: 'rgba(249, 115, 22, 0.15)', textColor: '#fb923c' },
  { id: 'ice-blue', key: 'blue', name: 'Ice Blue', category: 'Glacier Blue', primaryColor: '#38bdf8', glowColor: 'rgba(56, 189, 248, 0.7)', dotColor: '#0284c7', borderColor: '#38bdf866', badgeBg: 'rgba(56, 189, 248, 0.15)', textColor: '#7dd3fc' },
  { id: 'lime-velocity', key: 'lime', name: 'Lime Velocity', category: 'High-Voltage', primaryColor: '#84cc16', glowColor: 'rgba(132, 204, 22, 0.7)', dotColor: '#65a30d', borderColor: '#84cc1666', badgeBg: 'rgba(132, 204, 22, 0.15)', textColor: '#a3e635' },
  { id: 'cyber-yellow', key: 'yellow', name: 'Cyber Yellow', category: 'Hazard Safety', primaryColor: '#eab308', glowColor: 'rgba(234, 179, 8, 0.7)', dotColor: '#ca8a04', borderColor: '#eab30866', badgeBg: 'rgba(234, 179, 8, 0.15)', textColor: '#fde047' },
  { id: 'phosphor-crt', key: 'crt', name: 'Phosphor CRT', category: 'Retro Mainframe', primaryColor: '#22c55e', glowColor: 'rgba(34, 197, 94, 0.75)', dotColor: '#16a34a', borderColor: '#22c55e66', badgeBg: 'rgba(34, 197, 94, 0.15)', textColor: '#4ade80' },
];

export const LED_THEMES: BoardTheme[] = LED_THEMES_CONFIG.map((t) => ({
  id: t.id,
  name: t.name,
  category: t.category,
  primaryColor: t.primaryColor,
  glowColor: t.glowColor,
  dotColor: t.dotColor,
  borderColor: t.borderColor,
  badgeBg: t.badgeBg,
  textColor: t.textColor,
  headerAccent: t.dotColor,
}));

export const TEXT_ANIMATION_STYLES = [
  { id: 'Scroll', label: 'Scroll (Continuous Marquee)', description: 'Smooth continuous scroll from right to left' },
  { id: 'Marquee', label: 'Marquee (Classic Broadcast)', description: 'Classic airport banner horizontal marquee' },
  { id: 'Bounce', label: 'Bounce (Horizontal Rebound)', description: 'Bounces gently back and forth across view' },
  { id: 'Fade', label: 'Fade (Pulsing Glow)', description: 'Smooth atmospheric glowing fade in and out' },
  { id: 'Slide Left', label: 'Slide Left (Push Slide)', description: 'Slides in from right and smoothly exits left' },
  { id: 'Slide Right', label: 'Slide Right (Push Slide)', description: 'Slides in from left and exits right' },
  { id: 'Zoom', label: 'Zoom (Scale Pulse)', description: 'Expands and contracts with focus emphasis' },
  { id: 'Flip', label: 'Flip (3D Split-Flap)', description: 'Mechanical airport split-flap style 3D flip' },
  { id: 'Typewriter', label: 'Typewriter (Terminal Typing)', description: 'Simulated computer terminal character typing' },
  { id: 'Neon Pulse', label: 'Neon Pulse (Flicker Glow)', description: 'Electric neon bulb fluorescent flicker' },
  { id: 'Wave', label: 'Wave (Sine Undulation)', description: 'Gentle floating wave harmonic motion' },
  { id: 'Flash', label: 'Flash (Emergency Strobe)', description: 'High-contrast emergency strobe flashing' },
  { id: 'Slide Up', label: 'Slide Up (Vertical Roll)', description: 'Rolls upward like a vertical broadcast ticker' },
];

export const DEFAULT_BOARD_SETTINGS: BoardSettings = {
  themeId: 'classic-green',
  animationSpeed: 3,
  flipIntervalSeconds: 7,
  blinkRateSeconds: 0.8,
};

export function getTheme(idOrKey: string): LEDTheme {
  const match = LED_THEMES_CONFIG.find(
    (t) => t.id === idOrKey || t.key === idOrKey || t.name.toLowerCase() === (idOrKey || '').toLowerCase()
  );
  return match || LED_THEMES_CONFIG[0];
}

export function getThemeById(themeId: string): BoardTheme {
  return LED_THEMES.find((t) => t.id === themeId) || LED_THEMES[0];
}

export function calculateSpeedParameters(speed: number): { flipInterval: number; blinkRate: number; label: string } {
  switch (speed) {
    case 1:
      return { flipInterval: 12, blinkRate: 1.4, label: 'Slow (12s flip / 1.4s blink)' };
    case 2:
      return { flipInterval: 9, blinkRate: 1.1, label: 'Moderate (9s flip / 1.1s blink)' };
    case 3:
      return { flipInterval: 7, blinkRate: 0.8, label: 'Normal (7s flip / 0.8s blink)' };
    case 4:
      return { flipInterval: 5, blinkRate: 0.55, label: 'Fast (5s flip / 0.55s blink)' };
    case 5:
      return { flipInterval: 3, blinkRate: 0.35, label: 'Ultra Fast (3s flip / 0.35s blink)' };
    default:
      return { flipInterval: 7, blinkRate: 0.8, label: 'Normal (7s flip / 0.8s blink)' };
  }
}

export function getSpeedDetails(speed: number) {
  switch (speed) {
    case 1: return { flipSeconds: 12, blinkSeconds: 1.4, flipSpeed: '12s', blinkDuration: '1.4s', label: 'Slow' };
    case 2: return { flipSeconds: 9, blinkSeconds: 1.1, flipSpeed: '9s', blinkDuration: '1.1s', label: 'Moderate' };
    case 3: return { flipSeconds: 7, blinkSeconds: 0.8, flipSpeed: '7s', blinkDuration: '0.8s', label: 'Standard' };
    case 4: return { flipSeconds: 5, blinkSeconds: 0.55, flipSpeed: '5s', blinkDuration: '0.55s', label: 'Brisk' };
    case 5: return { flipSeconds: 3, blinkSeconds: 0.35, flipSpeed: '3s', blinkDuration: '0.35s', label: 'Fast' };
    default: return { flipSeconds: 7, blinkSeconds: 0.8, flipSpeed: '7s', blinkDuration: '0.8s', label: 'Standard' };
  }
}

export function getScrollDurationSeconds(speedVal: number): number {
  switch (speedVal) {
    case 1: return 28;
    case 2: return 22;
    case 3: return 15;
    case 4: return 10;
    case 5: return 6;
    default: return 15;
  }
}

export function getScrollSpeedLabel(speedVal: number): 'Slow' | 'Normal' | 'Fast' {
  if (speedVal <= 2) return 'Slow';
  if (speedVal >= 4) return 'Fast';
  return 'Normal';
}

export function getTickerAnimationStyle(animationType: string, scrollDurationSec: number): CSSProperties {
  const speedRatio = +(scrollDurationSec / 15).toFixed(2);
  const scaleSec = (baseSec: number) => {
    const s = Math.max(0.2, +(baseSec * speedRatio).toFixed(2));
    return `${s}s`;
  };

  switch (animationType) {
    case 'Scroll':
    case 'Marquee':
      return { animation: `marquee-scroll ${scrollDurationSec}s linear infinite` };
    case 'Bounce':
      return { animation: `ticker-bounce ${scaleSec(2.5)} ease-in-out infinite alternate` };
    case 'Fade':
      return { animation: `ticker-fade ${scaleSec(2.8)} ease-in-out infinite` };
    case 'Slide Left':
      return { animation: `ticker-slide-left ${scaleSec(4.0)} cubic-bezier(0.4, 0, 0.2, 1) infinite` };
    case 'Slide Right':
      return { animation: `ticker-slide-right ${scaleSec(4.0)} cubic-bezier(0.4, 0, 0.2, 1) infinite` };
    case 'Zoom':
      return { animation: `ticker-zoom ${scaleSec(3.0)} ease-in-out infinite` };
    case 'Flip':
      return { animation: `ticker-flip ${scaleSec(3.5)} cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite` };
    case 'Neon Pulse':
      return { animation: `ticker-neon-pulse ${scaleSec(1.8)} ease-in-out infinite` };
    case 'Wave':
      return { animation: `ticker-wave ${scaleSec(1.8)} ease-in-out infinite` };
    case 'Flash':
      return { animation: `ticker-flash ${scaleSec(0.8)} infinite` };
    case 'Slide Up':
      return { animation: `ticker-slide-up ${scaleSec(3.2)} ease-in-out infinite` };
    case 'Typewriter':
      return { borderRight: '2px solid currentColor', animation: `ticker-typewriter ${scaleSec(0.7)} step-end infinite` };
    default:
      return { animation: `marquee-scroll ${scrollDurationSec}s linear infinite` };
  }
}
