import React, { useState, useRef } from 'react';
import { ref, push, set, remove } from 'firebase/database';
import {
  ref as storageRef,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import {
  UploadCloud,
  FileText,
  Video,
  Search,
  Trash2,
  ExternalLink,
  Copy,
  Play,
  RefreshCw,
  X,
  Download,
  FolderPlus,
  Calendar,
} from 'lucide-react';
import { db, storage } from '../firebase';
import { GalleryMediaItem, MediaCategory } from '../types';

interface GalleryModuleProps {
  mediaItems: GalleryMediaItem[];
  isLoadingMedia: boolean;
  showToast: (text: string, type?: 'success' | 'error') => void;
}

const normalizeCategory = (rawCategory: string): MediaCategory => {
  const lower = (rawCategory || '').toLowerCase();
  if (lower.includes('result')) return 'Results';
  if (lower.includes('video')) return 'Videos';
  return 'Photos';
};

const formatBytes = (bytes: number): string => {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

export const GalleryModule: React.FC<GalleryModuleProps> = ({
  mediaItems,
  isLoadingMedia,
  showToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const todayIso = new Date().toISOString().split('T')[0];

  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaCategory, setMediaCategory] = useState<MediaCategory>('Results');
  const [mediaDate, setMediaDate] = useState(todayIso);
  const [mediaDescription, setMediaDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MediaCategory>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [mediaToDelete, setMediaToDelete] = useState<GalleryMediaItem | null>(null);
  const [isDeletingMedia, setIsDeletingMedia] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<GalleryMediaItem | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 100 * 1024 * 1024) {
      setValidationError('File exceeds 100MB limit. Please select a smaller file.');
      return;
    }

    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
    }

    setSelectedFile(file);
    setValidationError(null);

    if (file.type.startsWith('image/')) {
      setFilePreviewUrl(URL.createObjectURL(file));
    } else {
      setFilePreviewUrl(null);
    }
  };

  const handleClearSelectedFile = () => {
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
      setFilePreviewUrl(null);
    }
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaTitle.trim()) {
      setValidationError('Please enter a Title for this upload.');
      return;
    }
    if (!mediaDate) {
      setValidationError('Please select a Date.');
      return;
    }
    if (!selectedFile) {
      setValidationError('Please select an Image, Video, or PDF file (up to 100MB).');
      return;
    }

    setValidationError(null);
    setIsUploadingMedia(true);
    setUploadProgress(0);

    const safeName = selectedFile.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const storagePath = `website_gallery/${Date.now()}_${safeName}`;
    const fileStorageRef = storageRef(storage, storagePath);

    try {
      const uploadTask = uploadBytesResumable(fileStorageRef, selectedFile);

      uploadTask.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0) {
            const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
            setUploadProgress(pct);
          }
        },
        (error) => {
          showToast('Firebase Storage upload failed: ' + error.message, 'error');
          setIsUploadingMedia(false);
        },
        async () => {
          try {
            const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
            const galleryDbRef = ref(db, 'website_gallery');
            const newRef = push(galleryDbRef);

            const detectedType: 'image' | 'video' | 'pdf' = selectedFile.type.startsWith('video')
              ? 'video'
              : selectedFile.type === 'application/pdf' || selectedFile.name.toLowerCase().endsWith('.pdf')
              ? 'pdf'
              : 'image';

            await set(newRef, {
              title: mediaTitle.trim(),
              description: mediaDescription.trim(),
              category: mediaCategory,
              date: mediaDate,
              downloadURL,
              url: downloadURL,
              fileName: selectedFile.name,
              fileType: selectedFile.type || 'application/octet-stream',
              fileSize: selectedFile.size,
              storagePath,
              mediaType: detectedType,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            });

            showToast(`"${mediaTitle.trim()}" uploaded and saved to /website_gallery`);
            setMediaTitle('');
            setMediaDescription('');
            setMediaDate(todayIso);
            handleClearSelectedFile();
            setUploadProgress(0);
          } catch (dbErr: any) {
            showToast('Failed to save metadata to /website_gallery: ' + dbErr.message, 'error');
          } finally {
            setIsUploadingMedia(false);
          }
        }
      );
    } catch (err: any) {
      showToast('Upload error: ' + err.message, 'error');
      setIsUploadingMedia(false);
    }
  };

  const handleDeleteMedia = async () => {
    if (!mediaToDelete) return;
    setIsDeletingMedia(true);
    try {
      if (mediaToDelete.storagePath) {
        try {
          await deleteObject(storageRef(storage, mediaToDelete.storagePath));
        } catch {
          // Proceed even if object was already removed from Storage
        }
      }
      await remove(ref(db, `website_gallery/${mediaToDelete.id}`));
      showToast(`Deleted "${mediaToDelete.title}" from gallery`);
      setMediaToDelete(null);
    } catch (err: any) {
      showToast('Failed to delete media item: ' + err.message, 'error');
    } finally {
      setIsDeletingMedia(false);
    }
  };

  const handleCopyUrl = (url: string, title: string) => {
    if (!url) return;
    navigator.clipboard
      .writeText(url)
      .then(() => showToast(`Copied direct URL for "${title}"`))
      .catch(() => showToast('Could not copy URL to clipboard', 'error'));
  };

  const filteredItems = mediaItems.filter((item) => {
    const itemCat = normalizeCategory(item.category);
    const matchesCat = categoryFilter === 'ALL' || itemCat === categoryFilter;
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      (item.title || '').toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q) ||
      (item.fileName || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* 1. Upload Media Form */}
      <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-5 border-b border-zinc-800/80">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
              Upload to Center Gallery & Achievements
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Uploads Images, Videos, and PDFs (up to 100MB) to Firebase Storage and syncs to{' '}
              <span className="font-mono text-emerald-400">/website_gallery</span>
            </p>
          </div>
          {isUploadingMedia && (
            <span className="inline-flex items-center gap-2 text-xs font-mono tabular-nums text-emerald-400">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Uploading {uploadProgress}%</span>
            </span>
          )}
        </div>

        {validationError && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-950/50 border border-red-500/40 text-red-300 text-xs">
            {validationError}
          </div>
        )}

        <form onSubmit={handleUploadMedia} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Title <span className="text-emerald-400">*</span>
              </label>
              <input
                type="text"
                value={mediaTitle}
                onChange={(e) => setMediaTitle(e.target.value)}
                placeholder="e.g. EPS-TOPIK Batch 42 Results"
                disabled={isUploadingMedia}
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Category <span className="text-emerald-400">*</span>
              </label>
              <select
                value={mediaCategory}
                onChange={(e) => setMediaCategory(e.target.value as MediaCategory)}
                disabled={isUploadingMedia}
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white outline-none cursor-pointer transition-colors"
              >
                <option value="Results">Results (PDF / Score Sheets)</option>
                <option value="Photos">Photos (Class & Campus)</option>
                <option value="Videos">Videos (Training & Clips)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Date <span className="text-emerald-400">*</span>
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={mediaDate}
                  onChange={(e) => setMediaDate(e.target.value)}
                  disabled={isUploadingMedia}
                  className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-3.5 pr-9 py-2.5 text-sm text-white font-mono tabular-nums outline-none transition-colors"
                />
                <Calendar className="w-4 h-4 text-zinc-500 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">Description (Optional)</label>
            <input
              type="text"
              value={mediaDescription}
              onChange={(e) => setMediaDescription(e.target.value)}
              placeholder="Brief caption or batch details shown on the public gallery..."
              disabled={isUploadingMedia}
              className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              Media File (Image, Video, or PDF up to 100MB) <span className="text-emerald-400">*</span>
            </label>

            <input
              ref={fileInputRef}
              id="gallery-file-input"
              type="file"
              accept="image/*,video/*,application/pdf"
              onChange={handleFileChange}
              disabled={isUploadingMedia}
              className="hidden"
            />

            {!selectedFile ? (
              <label
                htmlFor="gallery-file-input"
                className="flex flex-col items-center justify-center border border-dashed border-zinc-700 hover:border-emerald-500/60 bg-[#0c0e11] hover:bg-[#101318] rounded-xl p-6 cursor-pointer transition-colors"
              >
                <div className="w-11 h-11 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 mb-3">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <span className="text-sm font-semibold text-zinc-200">
                  Click to choose an Image, Video, or PDF
                </span>
                <span className="text-xs text-zinc-500 mt-1">
                  Maximum file size: 100 MB · Uploaded directly to Firebase Storage
                </span>
              </label>
            ) : (
              <div className="flex items-center justify-between gap-4 p-3.5 bg-[#0c0e11] border border-emerald-500/40 rounded-xl">
                <div className="flex items-center gap-3 min-w-0">
                  {filePreviewUrl ? (
                    <img
                      src={filePreviewUrl}
                      alt="Selected preview"
                      className="w-12 h-12 rounded-lg object-cover border border-zinc-700 shrink-0"
                    />
                  ) : selectedFile.type.startsWith('video') ? (
                    <div className="w-12 h-12 rounded-lg bg-zinc-800 flex items-center justify-center text-emerald-400 shrink-0">
                      <Video className="w-5 h-5" />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-zinc-800 flex items-center justify-center text-red-400 shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="text-sm font-mono font-medium text-white truncate">
                      {selectedFile.name}
                    </div>
                    <div className="text-xs text-zinc-400 font-mono tabular-nums mt-0.5">
                      {selectedFile.type.startsWith('video')
                        ? 'Video'
                        : selectedFile.type === 'application/pdf'
                        ? 'PDF Document'
                        : 'Image'}{' '}
                      · {formatBytes(selectedFile.size)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label
                    htmlFor="gallery-file-input"
                    className="px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded-lg cursor-pointer transition-colors"
                  >
                    Replace
                  </label>
                  <button
                    type="button"
                    onClick={handleClearSelectedFile}
                    disabled={isUploadingMedia}
                    className="p-1.5 text-zinc-400 hover:text-red-400 cursor-pointer"
                    title="Clear file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {isUploadingMedia && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-emerald-400">Uploading file to Firebase Storage...</span>
                <span className="text-white font-semibold">{uploadProgress}%</span>
              </div>
              <div className="w-full bg-zinc-800 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-emerald-500 h-2 rounded-full transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isUploadingMedia}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isUploadingMedia ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <UploadCloud className="w-4 h-4" />
              )}
              <span>{isUploadingMedia ? `Uploading (${uploadProgress}%)` : 'Upload Media'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. Uploaded Media Grid */}
      <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-zinc-800/80">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
              Published Gallery Media ({filteredItems.length})
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Live assets synced with Center Gallery & Achievements on ok-korean.online
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search title or filename..."
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 outline-none"
              />
            </div>

            <div className="flex items-center p-1 bg-[#0c0e11] border border-zinc-800 rounded-lg overflow-x-auto">
              {(['ALL', 'Results', 'Photos', 'Videos'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {cat === 'ALL' ? 'All' : cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isLoadingMedia && mediaItems.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="bg-[#0c0e11] border border-zinc-800 rounded-xl overflow-hidden animate-pulse">
                <div className="h-44 bg-zinc-800/60" />
                <div className="p-4 space-y-2">
                  <div className="h-4 w-2/3 bg-zinc-800 rounded" />
                  <div className="h-3 w-1/2 bg-zinc-800 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-14 text-center border border-dashed border-zinc-800 rounded-xl bg-[#0c0e11]">
            <FolderPlus className="w-8 h-8 text-zinc-600 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-zinc-300">
              {mediaItems.length === 0 ? 'No gallery items uploaded yet' : 'No matching gallery items'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              {mediaItems.length === 0
                ? 'Upload an image, video, or PDF result sheet using the form above.'
                : 'Try adjusting your category filter or search term.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredItems.map((item) => {
              const isPdf =
                item.mediaType === 'pdf' ||
                item.fileType === 'application/pdf' ||
                item.fileName?.toLowerCase().endsWith('.pdf');
              const isVid = item.mediaType === 'video' || item.fileType?.startsWith('video');
              const displayDate =
                item.date ||
                (item.createdAt ? new Date(item.createdAt).toISOString().split('T')[0] : '—');
              const displayCategory = normalizeCategory(item.category);
              const isBroken = brokenImages[item.id];

              return (
                <article
                  key={item.id}
                  className="bg-[#0c0e11] border border-zinc-800/90 hover:border-zinc-700 rounded-xl overflow-hidden flex flex-col justify-between transition-colors"
                >
                  {/* Thumbnail Area */}
                  <div className="relative h-44 bg-black/70 border-b border-zinc-800/80 flex items-center justify-center overflow-hidden">
                    {isPdf ? (
                      <button
                        type="button"
                        onClick={() => setLightboxItem(item)}
                        className="w-full h-full flex flex-col items-center justify-center p-4 text-center hover:bg-zinc-900/50 transition-colors cursor-pointer"
                      >
                        <FileText className="w-9 h-9 text-red-400 mb-2" />
                        <span className="text-xs font-mono font-semibold text-zinc-200">PDF Document</span>
                        <span className="text-xs font-mono text-zinc-500 mt-0.5 truncate max-w-[220px]">
                          {item.fileName}
                        </span>
                      </button>
                    ) : isVid ? (
                      <button
                        type="button"
                        onClick={() => setLightboxItem(item)}
                        className="w-full h-full relative flex items-center justify-center bg-black cursor-pointer group"
                        title="Play video"
                      >
                        <video
                          src={item.downloadURL}
                          className="w-full h-full object-cover opacity-75"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-center justify-center">
                          <div className="w-11 h-11 rounded-full bg-emerald-500 text-zinc-950 flex items-center justify-center group-hover:scale-105 transition-transform">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </div>
                        </div>
                      </button>
                    ) : !isBroken && item.downloadURL ? (
                      <img
                        src={item.downloadURL}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenImages((prev) => ({ ...prev, [item.id]: true }))}
                        onClick={() => setLightboxItem(item)}
                        className="w-full h-full object-cover cursor-pointer hover:scale-[1.02] transition-transform duration-200"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-zinc-900/60">
                        <FolderPlus className="w-7 h-7 text-zinc-500 mb-1.5" />
                        <span className="text-xs text-zinc-400 truncate max-w-[200px]">{item.title}</span>
                      </div>
                    )}
                  </div>

                  {/* Body with clean unboxed metadata */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-mono tabular-nums mb-1.5">
                        <span className="text-emerald-400 font-medium">{displayCategory}</span>
                        <span aria-hidden="true">·</span>
                        <span>{displayDate}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatBytes(item.fileSize)}</span>
                      </div>
                      <h3 className="text-sm font-bold text-white line-clamp-1" title={item.title}>
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-xs text-zinc-400 line-clamp-2 mt-1" title={item.description}>
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setLightboxItem(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:text-white bg-zinc-800/80 hover:bg-zinc-800 rounded-md transition-colors cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyUrl(item.downloadURL, item.title)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-md transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy URL</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setMediaToDelete(item)}
                        className="p-1.5 text-zinc-400 hover:text-red-400 rounded-md hover:bg-red-950/30 transition-colors cursor-pointer"
                        title="Delete media"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Delete Media Modal */}
      {mediaToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#13161b] border border-zinc-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Delete Media Item?</h3>
              <button
                type="button"
                onClick={() => setMediaToDelete(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Permanently remove <strong className="text-white">{mediaToDelete.title}</strong> from Firebase Storage and{' '}
              <span className="font-mono text-emerald-400">/website_gallery</span>?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeletingMedia}
                onClick={() => setMediaToDelete(null)}
                className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingMedia}
                onClick={handleDeleteMedia}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-500 rounded-lg cursor-pointer"
              >
                {isDeletingMedia ? 'Deleting...' : 'Delete Item'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Preview Modal */}
      {lightboxItem && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="max-w-4xl w-full bg-[#13161b] border border-zinc-800 rounded-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">{lightboxItem.title}</h3>
                <p className="text-xs text-zinc-400 font-mono tabular-nums mt-0.5">
                  {normalizeCategory(lightboxItem.category)} · {lightboxItem.date || '—'} ·{' '}
                  {formatBytes(lightboxItem.fileSize)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={lightboxItem.downloadURL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-medium text-zinc-200 hover:text-white bg-zinc-800 rounded-lg inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Open Original</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-black/60 min-h-[280px]">
              {lightboxItem.mediaType === 'video' || lightboxItem.fileType?.startsWith('video') ? (
                <video
                  src={lightboxItem.downloadURL}
                  controls
                  autoPlay
                  className="max-h-[68vh] max-w-full rounded-lg"
                />
              ) : lightboxItem.mediaType === 'pdf' || lightboxItem.fileType === 'application/pdf' ? (
                <div className="flex flex-col items-center justify-center p-8 text-center space-y-4">
                  <FileText className="w-14 h-14 text-red-400" />
                  <div className="text-sm text-zinc-200 font-mono">{lightboxItem.fileName}</div>
                  <a
                    href={lightboxItem.downloadURL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-lg font-bold text-xs inline-flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Open / Download PDF</span>
                  </a>
                </div>
              ) : (
                <img
                  src={lightboxItem.downloadURL}
                  alt={lightboxItem.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[68vh] max-w-full object-contain rounded-lg"
                />
              )}
            </div>

            {lightboxItem.description && (
              <div className="p-3.5 bg-[#0c0e11] border-t border-zinc-800 text-xs text-zinc-300">
                {lightboxItem.description}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
