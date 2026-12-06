import React, { useState, useEffect, useRef } from 'react';
import { ref, push, set, update, remove } from 'firebase/database';
import {
  Video,
  Link2,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  UploadCloud,
  Pencil,
  Trash2,
  Search,
  ExternalLink,
  AlertCircle,
  AlertTriangle,
  Save,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { WebsiteVideoItem, WebsiteGalleryItem } from '../types';
import { WebsiteGallerySection } from './WebsiteGallerySection';

interface VideoManagerModuleProps {
  videos: WebsiteVideoItem[];
  isLoading: boolean;
  galleryItems: WebsiteGalleryItem[];
  isLoadingGallery: boolean;
  showToast: (text: string, type?: 'success' | 'error') => void;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const YOUTUBE_URL_ID_PATTERN =
  /(?:youtube\.com\/(?:shorts\/|embed\/|live\/|v\/|watch\?(?:.*&)?v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i;

function getYouTubeThumbnailUrl(id: string): string {
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Reject explicit non-YouTube URLs safely
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      const allowed = [
        'youtube.com',
        'www.youtube.com',
        'm.youtube.com',
        'music.youtube.com',
        'youtu.be',
        'www.youtu.be',
        'youtube-nocookie.com',
        'www.youtube-nocookie.com',
      ];
      if (!allowed.includes(host)) return null;
    } catch {
      return null;
    }
  }

  const match = trimmed.match(YOUTUBE_URL_ID_PATTERN);
  return match?.[1] && YOUTUBE_ID_REGEX.test(match[1]) ? match[1] : null;
}

async function safeFetchJson<T>(
  url: string,
  options?: RequestInit
): Promise<{ ok: boolean; status: number; isJson: boolean; data: T | null }> {
  try {
    const res = await fetch(url, options);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isJson = contentType.includes('application/json');

    if (!res.ok || !isJson) {
      if (isJson) {
        try {
          const errData = (await res.json()) as T;
          return { ok: false, status: res.status, isJson: true, data: errData };
        } catch {
          return { ok: false, status: res.status, isJson: false, data: null };
        }
      }
      // Do NOT attempt JSON.parse on HTML or plain-text error pages
      return { ok: false, status: res.status, isJson: false, data: null };
    }

    const data = (await res.json()) as T;
    return { ok: true, status: res.status, isJson: true, data };
  } catch {
    return { ok: false, status: 0, isJson: false, data: null };
  }
}

function getSafeWatchUrl(videoUrl: string, videoId?: string): string | null {
  const id = videoId && YOUTUBE_ID_REGEX.test(videoId) ? videoId : extractYouTubeVideoId(videoUrl);
  if (!id) return null;
  if (/\/shorts\//i.test(videoUrl)) {
    return `https://www.youtube.com/shorts/${id}`;
  }
  return `https://www.youtube.com/watch?v=${id}`;
}

function formatTimestamp(ts?: number): string {
  if (!ts) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return String(ts);
  }
}

export const VideoManagerModule: React.FC<VideoManagerModuleProps> = ({
  videos,
  isLoading,
  galleryItems,
  isLoadingGallery,
  showToast,
}) => {
  const [activeMode, setActiveMode] = useState<'youtube' | 'gallery'>('youtube');

  // Form states
  const [videoUrl, setVideoUrl] = useState('');
  const [videoId, setVideoId] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [thumbnailError, setThumbnailError] = useState(false);
  const [authorName, setAuthorName] = useState('');
  const [defaultTitle, setDefaultTitle] = useState('');
  const [defaultDescription, setDefaultDescription] = useState('');

  const [customTitle, setCustomTitle] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [useAi, setUseAi] = useState(false);

  // Request states
  const [isFetchingMetadata, setIsFetchingMetadata] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [editingVideo, setEditingVideo] = useState<WebsiteVideoItem | null>(null);
  const [videoToDelete, setVideoToDelete] = useState<WebsiteVideoItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Feedback & List filters
  const [formError, setFormError] = useState<string | null>(null);
  const [fetchWarning, setFetchWarning] = useState<string | null>(null);
  const [syncSuccessBanner, setSyncSuccessBanner] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [publishFilter, setPublishFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL');

  const lastFetchedUrlRef = useRef<string>('');
  const useAiRef = useRef(useAi);
  useAiRef.current = useAi;

  const generateAiCopy = async (meta: {
    videoId: string;
    defaultTitle: string;
    defaultDescription: string;
    authorName: string;
    videoUrl: string;
  }) => {
    if (!meta.defaultTitle && !meta.defaultDescription) return;
    setIsGeneratingAi(true);
    setFormError(null);

    const result = await safeFetchJson<{ title?: string; description?: string; error?: string }>(
      '/api/video/generate-copy',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(meta),
      }
    );

    if (!result.ok || !result.data) {
      const msg =
        result.data?.error ||
        'AI generation endpoint unavailable. You can edit the Title and Description manually.';
      setFormError(msg);
      showToast(msg, 'error');
      setIsGeneratingAi(false);
      return;
    }

    if (result.data.title) setCustomTitle(result.data.title);
    if (result.data.description) setCustomDescription(result.data.description);
    showToast('AI generated SEO title & description.');
    setIsGeneratingAi(false);
  };

  const fetchYouTubeMetadata = async (urlToFetch: string, triggerAiIfEnabled = true) => {
    const trimmed = urlToFetch.trim();
    const extracted = extractYouTubeVideoId(trimmed);
    if (!extracted) {
      setFormError(
        'Enter a valid YouTube or Shorts URL (e.g., https://www.youtube.com/watch?v=... or https://www.youtube.com/shorts/...).'
      );
      setFetchWarning(null);
      return;
    }

    lastFetchedUrlRef.current = trimmed;
    const fallbackThumb = getYouTubeThumbnailUrl(extracted);

    // Immediately set extracted ID & fallback thumbnail so user sees visual confirmation
    setVideoId(extracted);
    setThumbnailUrl(fallbackThumb);
    setThumbnailError(false);
    setIsFetchingMetadata(true);
    setFormError(null);
    setFetchWarning(null);

    try {
      // 1. Primary safe fetch to backend API route (checks response.ok & Content-Type: application/json)
      const apiResult = await safeFetchJson<{
        videoId?: string;
        canonicalUrl?: string;
        title?: string;
        description?: string;
        authorName?: string;
        thumbnailUrl?: string;
        metadataUnavailable?: boolean;
        warning?: string;
        error?: string;
      }>('/api/youtube/metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });

      let resolvedTitle = '';
      let resolvedDescription = '';
      let resolvedAuthor = '';
      let resolvedThumb = fallbackThumb;
      let resolvedCanonical = `https://www.youtube.com/watch?v=${extracted}`;

      if (apiResult.ok && apiResult.data && apiResult.data.videoId && !apiResult.data.metadataUnavailable) {
        resolvedTitle = apiResult.data.title || '';
        resolvedDescription = apiResult.data.description || '';
        resolvedAuthor = apiResult.data.authorName || '';
        resolvedThumb = fallbackThumb;
        resolvedCanonical = apiResult.data.canonicalUrl || resolvedCanonical;
      } else {
        // 2. Direct oEmbed safe fallback if backend returned HTML/non-JSON or was unreachable
        const oembedResult = await safeFetchJson<{
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        }>(`https://www.youtube.com/oembed?url=${encodeURIComponent(resolvedCanonical)}&format=json`);

        if (oembedResult.ok && oembedResult.data?.title) {
          resolvedTitle = oembedResult.data.title.trim();
          resolvedAuthor = (oembedResult.data.author_name || '').trim();
          resolvedDescription = resolvedAuthor
            ? `${resolvedTitle} — Published by ${resolvedAuthor}`
            : resolvedTitle;
          resolvedThumb = fallbackThumb;
        }
      }

      setVideoId(extracted);
      setThumbnailUrl(resolvedThumb);
      setThumbnailError(false);
      setAuthorName(resolvedAuthor);

      if (!resolvedTitle) {
        setDefaultTitle('');
        setDefaultDescription('');
        setFetchWarning('Could not fetch YouTube metadata. Please enter title manually.');
        return;
      }

      setDefaultTitle(resolvedTitle);
      setDefaultDescription(resolvedDescription);

      if (!editingVideo) {
        setCustomTitle((prev) => prev.trim() || resolvedTitle);
        setCustomDescription((prev) => prev.trim() || resolvedDescription);
      }

      if (triggerAiIfEnabled && useAiRef.current) {
        await generateAiCopy({
          videoId: extracted,
          defaultTitle: resolvedTitle,
          defaultDescription: resolvedDescription,
          authorName: resolvedAuthor,
          videoUrl: resolvedCanonical,
        });
      }
    } catch {
      setVideoId(extracted);
      setThumbnailUrl(fallbackThumb);
      setFetchWarning('Could not fetch YouTube metadata. Please enter title manually.');
    } finally {
      setIsFetchingMetadata(false);
    }
  };

  // Auto-detect valid YouTube URL when typed or pasted
  useEffect(() => {
    const trimmed = videoUrl.trim();
    if (!trimmed) {
      if (!editingVideo) {
        setVideoId('');
        setThumbnailUrl('');
        setAuthorName('');
        setDefaultTitle('');
        setDefaultDescription('');
        setFetchWarning(null);
        lastFetchedUrlRef.current = '';
      }
      return;
    }

    const extracted = extractYouTubeVideoId(trimmed);
    if (!extracted) return;

    // Immediate thumbnail preview feedback
    setVideoId(extracted);
    setThumbnailUrl(getYouTubeThumbnailUrl(extracted));
    setThumbnailError(false);

    if (trimmed === lastFetchedUrlRef.current) return;

    const timer = setTimeout(() => {
      fetchYouTubeMetadata(trimmed, true);
    }, 350);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoUrl]);

  const handleToggleAi = async (checked: boolean) => {
    setUseAi(checked);
    setFormError(null);
    if (checked && (defaultTitle || defaultDescription || customTitle)) {
      await generateAiCopy({
        videoId,
        defaultTitle: defaultTitle || customTitle,
        defaultDescription: defaultDescription || customDescription,
        authorName,
        videoUrl,
      });
    }
  };

  const resetForm = () => {
    setEditingVideo(null);
    setVideoUrl('');
    setVideoId('');
    setThumbnailUrl('');
    setThumbnailError(false);
    setAuthorName('');
    setDefaultTitle('');
    setDefaultDescription('');
    setCustomTitle('');
    setCustomDescription('');
    setUseAi(false);
    setFormError(null);
    setFetchWarning(null);
    lastFetchedUrlRef.current = '';
  };

  const handleSaveVideo = async (publishNow: boolean) => {
    const trimmedUrl = videoUrl.trim();
    const resolvedId = videoId || extractYouTubeVideoId(trimmedUrl) || '';

    if (!trimmedUrl || !resolvedId) {
      setFormError('Please paste a valid YouTube or Shorts URL before saving.');
      return;
    }

    setFormError(null);
    setSyncSuccessBanner(null);
    setIsSaving(true);

    const now = Date.now();
    const resolvedThumb = getYouTubeThumbnailUrl(resolvedId);
    const resolvedTitle =
      customTitle.trim() || defaultTitle.trim() || `YouTube Video (${resolvedId})`;
    const payload = {
      youtubeId: resolvedId,
      thumbnail: resolvedThumb,
      title: resolvedTitle,
      description: customDescription.trim(),
      type: 'youtube' as const,
      originalUrl: trimmedUrl,
      videoUrl: trimmedUrl,
      videoId: resolvedId,
      thumbnailUrl: resolvedThumb,
      authorName: authorName.trim(),
      defaultTitle: defaultTitle.trim(),
      defaultDescription: defaultDescription.trim(),
      aiGenerated: useAi,
      isPublished: publishNow,
      timestamp: now,
      updatedAt: now,
      publishedAt: publishNow ? now : editingVideo?.publishedAt ?? null,
    };

    try {
      if (editingVideo) {
        await update(ref(db, `website_videos/${editingVideo.id}`), payload);
        const msg = publishNow
          ? `Synced & published "${payload.title}" to /website_videos (isPublished: true).`
          : `Updated draft "${payload.title}" in /website_videos.`;
        if (publishNow) setSyncSuccessBanner(msg);
        showToast(msg);
      } else {
        const newRef = push(ref(db, 'website_videos'));
        await set(newRef, {
          ...payload,
          createdAt: now,
        });
        const msg = publishNow
          ? `Synced & published "${payload.title}" to /website_videos (isPublished: true).`
          : `Saved draft "${payload.title}" to /website_videos.`;
        if (publishNow) setSyncSuccessBanner(msg);
        showToast(msg);
      }
      resetForm();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save video to Firebase RTDB.';
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSyncPublishExisting = async (item: WebsiteVideoItem) => {
    setPublishingId(item.id);
    setSyncSuccessBanner(null);
    const now = Date.now();
    try {
      await update(ref(db, `website_videos/${item.id}`), {
        isPublished: true,
        publishedAt: now,
        updatedAt: now,
        timestamp: now,
      });
      const msg = `Synced & published "${item.title}" to live website feed (isPublished: true).`;
      setSyncSuccessBanner(msg);
      showToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Publish sync failed.';
      showToast(msg, 'error');
    } finally {
      setPublishingId(null);
    }
  };

  const handleUnpublishExisting = async (item: WebsiteVideoItem) => {
    setPublishingId(item.id);
    try {
      await update(ref(db, `website_videos/${item.id}`), {
        isPublished: false,
        updatedAt: Date.now(),
      });
      showToast(`Moved "${item.title}" back to Draft status.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to unpublish video.';
      showToast(msg, 'error');
    } finally {
      setPublishingId(null);
    }
  };

  const handleStartEdit = (item: WebsiteVideoItem) => {
    const rawUrl = item.originalUrl || item.videoUrl || '';
    const resolvedId = item.youtubeId || item.videoId || extractYouTubeVideoId(rawUrl) || '';
    lastFetchedUrlRef.current = rawUrl;
    setActiveMode('youtube');
    setEditingVideo(item);
    setVideoUrl(rawUrl);
    setVideoId(resolvedId);
    setThumbnailUrl(item.thumbnail || item.thumbnailUrl || (resolvedId ? getYouTubeThumbnailUrl(resolvedId) : ''));
    setThumbnailError(false);
    setAuthorName(item.authorName || '');
    setDefaultTitle(item.defaultTitle || item.title);
    setDefaultDescription(item.defaultDescription || item.description);
    setCustomTitle(item.title);
    setCustomDescription(item.description);
    setUseAi(Boolean(item.aiGenerated));
    setFormError(null);
    setFetchWarning(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmDelete = async () => {
    if (!videoToDelete) return;
    setIsDeleting(true);
    try {
      await remove(ref(db, `website_videos/${videoToDelete.id}`));
      showToast(`Deleted "${videoToDelete.title}" from /website_videos.`);
      if (editingVideo?.id === videoToDelete.id) {
        resetForm();
      }
      setVideoToDelete(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete video.';
      showToast(msg, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const publishedCount = videos.filter((v) => v.isPublished).length;
  const draftCount = videos.length - publishedCount;

  const filteredVideos = videos.filter((v) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (v.title || '').toLowerCase().includes(q) ||
      (v.description || '').toLowerCase().includes(q) ||
      (v.youtubeId || '').toLowerCase().includes(q) ||
      (v.videoId || '').toLowerCase().includes(q) ||
      (v.originalUrl || '').toLowerCase().includes(q) ||
      (v.authorName || '').toLowerCase().includes(q);
    const matchesFilter =
      publishFilter === 'ALL' ||
      (publishFilter === 'PUBLISHED' && v.isPublished) ||
      (publishFilter === 'DRAFT' && !v.isPublished);
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="space-y-6">
      {/* Mode Switcher Bar: Website Video Manager vs Website Gallery Upload */}
      <div className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0c0e11] border border-zinc-800 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveMode('youtube')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeMode === 'youtube'
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>Website Video Manager (YouTube &amp; Shorts)</span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                activeMode === 'youtube' ? 'text-zinc-900' : 'text-zinc-500'
              }`}
            >
              {videos.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMode('gallery')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeMode === 'gallery'
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Gallery Upload (Images, PDFs &amp; Drive)</span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                activeMode === 'gallery' ? 'text-zinc-900' : 'text-zinc-500'
              }`}
            >
              {galleryItems.length}
            </span>
          </button>
        </div>

        <span className="text-xs font-mono text-zinc-500 px-2 whitespace-nowrap">
          Target: {activeMode === 'gallery' ? '/website_gallery' : '/website_videos'}
        </span>
      </div>

      {activeMode === 'gallery' ? (
        <WebsiteGallerySection
          items={galleryItems}
          isLoading={isLoadingGallery}
          showToast={showToast}
        />
      ) : (
        <>
          {/* Top Form Card */}
          <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Video className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
                {editingVideo ? `Edit Video: ${editingVideo.title}` : 'Website Video Manager'}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Import YouTube videos, refine SEO copy, and publish to{' '}
                <span className="font-mono text-emerald-400">/website_videos</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-zinc-400">
            <span className="text-emerald-400">{publishedCount} Published</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">{draftCount} Drafts</span>
            {editingVideo && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1.5 text-xs font-sans font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </div>

        {syncSuccessBanner && (
          <div
            role="status"
            className="px-4 py-3 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{syncSuccessBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncSuccessBanner(null)}
              className="text-emerald-400 hover:text-white cursor-pointer"
              aria-label="Dismiss success notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="px-4 py-3 rounded-lg bg-red-950/50 border border-red-500/40 text-red-300 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {fetchWarning && (
          <div
            role="status"
            className="px-4 py-3 rounded-lg bg-amber-950/50 border border-amber-500/40 text-amber-300 text-xs flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{fetchWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setFetchWarning(null)}
              className="text-amber-400 hover:text-white cursor-pointer"
              aria-label="Dismiss warning"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="space-y-5">
          {/* YouTube Video URL + Small Preview Thumbnail Icon Right Next to Input */}
          <div className="space-y-2">
            <label htmlFor="yt-video-url" className="block text-xs font-medium text-zinc-300">
              YouTube Video URL <span className="text-emerald-400">*</span>
            </label>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {/* Small Preview Thumbnail Icon next to input */}
              <div
                className="w-20 h-11 rounded-lg bg-[#0c0e11] border border-zinc-800 overflow-hidden flex items-center justify-center shrink-0"
                title={videoId ? `YouTube Video ID: ${videoId}` : 'Video thumbnail preview'}
              >
                {thumbnailUrl && !thumbnailError ? (
                  <img
                    src={thumbnailUrl}
                    alt={customTitle || defaultTitle || 'YouTube thumbnail preview'}
                    referrerPolicy="no-referrer"
                    onError={() => setThumbnailError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Video className="w-4 h-4 text-zinc-500" />
                )}
              </div>

              <div className="relative flex-1 min-w-0">
                <Link2 className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3 pointer-events-none" />
                <input
                  id="yt-video-url"
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData('text');
                    if (pasted && extractYouTubeVideoId(pasted)) {
                      setTimeout(() => fetchYouTubeMetadata(pasted, true), 50);
                    }
                  }}
                  placeholder="Paste YouTube or Shorts URL (watch?v=... or youtube.com/shorts/...)"
                  className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white font-mono placeholder-zinc-500 outline-none transition-colors"
                />
              </div>

              <button
                type="button"
                onClick={() => fetchYouTubeMetadata(videoUrl, true)}
                disabled={isFetchingMetadata || !videoUrl.trim()}
                className="px-4 py-2.5 bg-[#0c0e11] hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-200 rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isFetchingMetadata ? 'animate-spin' : ''}`} />
                <span>{isFetchingMetadata ? 'Fetching...' : 'Fetch Video'}</span>
              </button>
            </div>

            {videoId && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 font-mono tabular-nums pt-0.5">
                <span className="text-emerald-400">ID: {videoId}</span>
                {authorName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans text-zinc-300">{authorName}</span>
                  </>
                )}
                {thumbnailUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-zinc-500 truncate max-w-md">{thumbnailUrl}</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Toggle: Use AI to Auto-generate Title & Description */}
          <div className="bg-[#0c0e11] border border-zinc-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <label
                  htmlFor="toggle-use-ai"
                  className="text-sm font-semibold text-white cursor-pointer select-none"
                >
                  Use AI to Auto-generate Title &amp; Description
                </label>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Automatically writes a concise, SEO-friendly title and summary from the YouTube video metadata.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {useAi && videoId && (
                <button
                  type="button"
                  onClick={() =>
                    generateAiCopy({
                      videoId,
                      defaultTitle: defaultTitle || customTitle,
                      defaultDescription: defaultDescription || customDescription,
                      authorName,
                      videoUrl,
                    })
                  }
                  disabled={isGeneratingAi}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingAi ? 'animate-spin' : ''}`} />
                  <span>{isGeneratingAi ? 'Generating...' : 'Regenerate Copy'}</span>
                </button>
              )}

              <button
                id="toggle-use-ai"
                type="button"
                role="switch"
                aria-checked={useAi}
                onClick={() => handleToggleAi(!useAi)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors cursor-pointer shrink-0 ${
                  useAi
                    ? 'bg-emerald-500 border-emerald-400'
                    : 'bg-zinc-800 border-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    useAi ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Custom Title & Custom Description */}
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="video-custom-title" className="block text-xs font-medium text-zinc-300">
                  Custom Title <span className="text-zinc-500">(auto-filled or manual entry)</span>
                </label>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                  {customTitle.length} chars
                </span>
              </div>
              <input
                id="video-custom-title"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Type video title manually or let YouTube/AI populate..."
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="video-custom-desc" className="block text-xs font-medium text-zinc-300">
                  Custom Description
                </label>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                  {customDescription.length} chars
                </span>
              </div>
              <textarea
                id="video-custom-desc"
                rows={3}
                value={customDescription}
                onChange={(e) => setCustomDescription(e.target.value)}
                placeholder="Type video description manually or let YouTube/AI populate..."
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg p-3.5 text-sm text-white placeholder-zinc-500 outline-none resize-y transition-colors"
              />
            </div>
          </div>

          {/* Form Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleSaveVideo(false)}
              disabled={isSaving}
              className="px-5 py-2.5 bg-[#0c0e11] hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4 text-amber-400" />
              <span>{editingVideo ? 'Save as Draft' : 'Save Draft'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSaveVideo(true)}
              disabled={isSaving}
              className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-zinc-950 font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <UploadCloud className="w-4 h-4" />
              )}
              <span>{isSaving ? 'Syncing...' : 'Sync / Publish'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Saved / Published Videos List */}
      <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-zinc-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
              Website Video Library ({videos.length})
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Real-time sync with <span className="font-mono text-emerald-400">/website_videos</span> · Click Sync/Publish to mark live
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-60">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search title, ID, channel..."
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 outline-none"
              />
            </div>

            <div className="flex items-center p-1 bg-[#0c0e11] border border-zinc-800 rounded-lg">
              {(['ALL', 'PUBLISHED', 'DRAFT'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPublishFilter(tab)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    publishFilter === tab
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab === 'ALL' ? 'All' : tab === 'PUBLISHED' ? 'Published' : 'Drafts'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="divide-y divide-zinc-800/60">
          {isLoading && videos.length === 0 ? (
            Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="p-5 flex flex-col sm:flex-row gap-4 animate-pulse">
                <div className="w-full sm:w-44 h-24 bg-zinc-800 rounded-lg shrink-0" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-2/3 bg-zinc-800 rounded" />
                  <div className="h-3 w-full bg-zinc-800 rounded" />
                  <div className="h-3 w-1/3 bg-zinc-800 rounded" />
                </div>
              </div>
            ))
          ) : filteredVideos.length === 0 ? (
            <div className="py-14 px-5 text-center">
              <p className="text-sm font-medium text-zinc-300">
                {videos.length === 0 ? 'No videos saved in /website_videos yet' : 'No matching videos'}
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                {videos.length === 0
                  ? 'Paste a YouTube Video URL above to import its title, description, thumbnail, and publish it.'
                  : 'Try clearing your search or switching the status filter.'}
              </p>
            </div>
          ) : (
            filteredVideos.map((item) => {
              const displayId = item.youtubeId || item.videoId;
              const displayUrl = item.originalUrl || item.videoUrl;
              const displayThumb =
                item.thumbnail || item.thumbnailUrl || (displayId ? getYouTubeThumbnailUrl(displayId) : '');
              const safeExternalUrl = getSafeWatchUrl(displayUrl, displayId);
              const isBusy = publishingId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-800/25 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row items-start gap-4 min-w-0 flex-1">
                    <div className="w-full sm:w-44 aspect-video rounded-lg bg-[#0c0e11] border border-zinc-800 overflow-hidden flex items-center justify-center shrink-0">
                      {displayThumb ? (
                        <img
                          src={displayThumb}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Video className="w-6 h-6 text-zinc-600" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className="inline-flex items-center gap-1.5 font-semibold"
                          style={{ color: item.isPublished ? '#10b981' : '#f59e0b' }}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{
                              backgroundColor: item.isPublished ? '#10b981' : '#f59e0b',
                              boxShadow: item.isPublished
                                ? '0 0 8px rgba(16, 185, 129, 0.75)'
                                : '0 0 8px rgba(245, 158, 11, 0.7)',
                            }}
                          />
                          <span>{item.isPublished ? 'Published (isPublished: true)' : 'Draft (Not Published)'}</span>
                        </span>
                        <span className="text-zinc-600" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-zinc-400">{displayId}</span>
                        <span className="text-zinc-600" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-zinc-500">
                          {formatTimestamp(item.timestamp || item.updatedAt || item.createdAt)}
                        </span>
                      </div>

                      <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                        {item.title}
                      </h3>

                      <p className="text-xs text-zinc-400 line-clamp-2 max-w-2xl">
                        {item.description || 'No description provided.'}
                      </p>

                      {safeExternalUrl && (
                        <div className="pt-0.5">
                          <a
                            href={safeExternalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-mono text-zinc-400 hover:text-emerald-400 transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span className="truncate max-w-sm">{safeExternalUrl}</span>
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.isPublished ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUnpublishExisting(item)}
                        className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0c0e11] hover:bg-zinc-800 border border-zinc-700 text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? 'Updating...' : 'Move to Draft'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSyncPublishExisting(item)}
                        className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Syncing...' : 'Sync/Publish'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleStartEdit(item)}
                      className="p-2 text-zinc-400 hover:text-emerald-400 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Edit video"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setVideoToDelete(item)}
                      className="p-2 text-zinc-400 hover:text-red-400 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Delete video"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Delete Confirmation Modal */}
      {videoToDelete && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#13161b] border border-zinc-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Delete Website Video?</h3>
              <button
                type="button"
                onClick={() => setVideoToDelete(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Remove <strong className="text-white">{videoToDelete.title}</strong> ({videoToDelete.videoId}) from{' '}
              <span className="font-mono text-emerald-400">/website_videos</span>?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setVideoToDelete(null)}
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
                {isDeleting ? 'Deleting...' : 'Delete Video'}
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};

export default VideoManagerModule;
