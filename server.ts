import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return VIDEO_ID_REGEX.test(seg) ? seg : null;
  }

  const vParam = parsed.searchParams.get('v');
  if (vParam && VIDEO_ID_REGEX.test(vParam)) {
    return vParam;
  }

  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) {
    const candidate = parts[1];
    return VIDEO_ID_REGEX.test(candidate) ? candidate : null;
  }

  return null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/');
}

function unescapeJsonString(raw: string): string {
  try {
    return JSON.parse(`"${raw}"`);
  } catch {
    return raw.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
}

async function fetchWatchPageMetadata(videoId: string): Promise<{ title: string; description: string }> {
  try {
    const resp = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; OECDispatchConsole/1.0)',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return { title: '', description: '' };
    const html = await resp.text();

    let title = '';
    const ogTitleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']*)["']/i);
    if (ogTitleMatch?.[1]) {
      title = decodeHtmlEntities(ogTitleMatch[1]).trim();
    } else {
      const titleTagMatch = html.match(/<title>([^<]*)<\/title>/i);
      if (titleTagMatch?.[1]) {
        title = decodeHtmlEntities(titleTagMatch[1]).replace(/\s*-\s*YouTube$/i, '').trim();
      }
    }

    let description = '';
    // Prefer full shortDescription from ytInitialPlayerResponse JSON if present
    const shortMatch = html.match(/"shortDescription":"((?:\\.|[^"\\])*)"/);
    if (shortMatch?.[1]) {
      const desc = unescapeJsonString(shortMatch[1]).trim();
      if (desc) description = desc.slice(0, 1200);
    }

    if (!description) {
      const ogMatch = html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']*)["']/i);
      if (ogMatch?.[1]) {
        description = decodeHtmlEntities(ogMatch[1]).trim();
      }
    }

    if (!description) {
      const metaMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i);
      if (metaMatch?.[1]) {
        description = decodeHtmlEntities(metaMatch[1]).trim();
      }
    }

    return { title, description };
  } catch {
    return { title: '', description: '' };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. Fetch YouTube Video Metadata via YouTube Data API v3 (if key provided) or oEmbed + watch metadata
  app.post('/api/youtube/metadata', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 500) {
      res.status(400).json({ error: 'Please provide a valid YouTube video URL.' });
      return;
    }

    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId) {
      res.status(400).json({
        error: 'Could not extract a valid YouTube video ID. Supported formats: youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/...',
      });
      return;
    }

    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const defaultThumb = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;

    try {
      const youtubeApiKey = process.env.YOUTUBE_API_KEY?.trim();
      if (youtubeApiKey) {
        const apiUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${videoId}&key=${encodeURIComponent(youtubeApiKey)}`;
        const ytRes = await fetch(apiUrl, { signal: AbortSignal.timeout(7000) });
        const ytContentType = (ytRes.headers.get('content-type') || '').toLowerCase();
        if (ytRes.ok && ytContentType.includes('application/json')) {
          const ytJson = (await ytRes.json()) as {
            items?: Array<{
              snippet?: {
                title?: string;
                description?: string;
                channelTitle?: string;
                thumbnails?: {
                  high?: { url?: string };
                  medium?: { url?: string };
                  maxres?: { url?: string };
                };
              };
            }>;
          };
          const snippet = ytJson.items?.[0]?.snippet;
          if (snippet) {
            res.json({
              videoId,
              canonicalUrl,
              title: snippet.title || '',
              description: snippet.description || '',
              authorName: snippet.channelTitle || '',
              thumbnailUrl:
                snippet.thumbnails?.high?.url ||
                snippet.thumbnails?.medium?.url ||
                snippet.thumbnails?.maxres?.url ||
                defaultThumb,
            });
            return;
          }
        }
      }

      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
      const [oembedRes, pageMeta] = await Promise.all([
        fetch(oembedUrl, { signal: AbortSignal.timeout(7000) }),
        fetchWatchPageMetadata(videoId),
      ]);

      const oembedContentType = (oembedRes.headers.get('content-type') || '').toLowerCase();
      if (oembedRes.ok && oembedContentType.includes('application/json')) {
        const oembedData = (await oembedRes.json()) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        };

        const title =
          (typeof oembedData.title === 'string' ? oembedData.title.trim() : '') ||
          pageMeta.title;
        const authorName = typeof oembedData.author_name === 'string' ? oembedData.author_name.trim() : '';
        const thumbnailUrl =
          typeof oembedData.thumbnail_url === 'string' && oembedData.thumbnail_url.startsWith('https://')
            ? oembedData.thumbnail_url
            : defaultThumb;

        const fallbackDescription =
          pageMeta.description ||
          (authorName && title ? `${title} — Published by ${authorName}` : title);

        res.json({
          videoId,
          canonicalUrl,
          title,
          description: fallbackDescription,
          authorName,
          thumbnailUrl,
        });
        return;
      }

      const isGenericBoilerplate =
        !pageMeta.title &&
        /^enjoy the videos and music you love/i.test(pageMeta.description);

      if (pageMeta.title || (pageMeta.description && !isGenericBoilerplate)) {
        res.json({
          videoId,
          canonicalUrl,
          title: pageMeta.title,
          description: pageMeta.description,
          authorName: '',
          thumbnailUrl: defaultThumb,
        });
        return;
      }

      res.status(200).json({
        videoId,
        canonicalUrl,
        title: '',
        description: '',
        authorName: '',
        thumbnailUrl: defaultThumb,
        metadataUnavailable: true,
        warning: 'Could not fetch YouTube metadata. Please enter title manually.',
      });
    } catch {
      res.status(200).json({
        videoId,
        canonicalUrl,
        title: '',
        description: '',
        authorName: '',
        thumbnailUrl: defaultThumb,
        metadataUnavailable: true,
        warning: 'Could not fetch YouTube metadata. Please enter title manually.',
      });
    }
  });

  // 2. Generate concise SEO-friendly Title & Description via Gemini API
  app.post('/api/video/generate-copy', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(500).json({
        error: 'Gemini API key is missing. Add GEMINI_API_KEY in Settings > Secrets to use AI auto-generation.',
      });
      return;
    }

    const defaultTitle = typeof req.body?.defaultTitle === 'string' ? req.body.defaultTitle.trim().slice(0, 300) : '';
    const defaultDescription =
      typeof req.body?.defaultDescription === 'string' ? req.body.defaultDescription.trim().slice(0, 2000) : '';
    const authorName = typeof req.body?.authorName === 'string' ? req.body.authorName.trim().slice(0, 150) : '';
    const videoUrl = typeof req.body?.videoUrl === 'string' ? req.body.videoUrl.trim().slice(0, 300) : '';

    if (!defaultTitle && !defaultDescription) {
      res.status(400).json({
        error: 'Paste a valid YouTube URL first so video metadata can be summarized.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = [
        'Create a concise, clear, SEO-friendly video title and description for the official OEC Dispatch & Training Center website gallery.',
        `Original YouTube Title: ${defaultTitle || 'N/A'}`,
        `Channel / Author: ${authorName || 'N/A'}`,
        `Original Description: ${defaultDescription || 'N/A'}`,
        `Video URL: ${videoUrl || 'N/A'}`,
        'Requirements:',
        '- Title: punchy, informative, plain text, max 70 characters.',
        '- Description: engaging, search-friendly 1–2 sentence summary, plain text, max 220 characters.',
        '- Do not include emojis, hashtags, or markdown formatting.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an SEO copywriter for an overseas employment and Korean language training center. Return clean JSON matching the requested schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: 'Concise, SEO-friendly video title (max 70 characters, plain text).',
              },
              description: {
                type: Type.STRING,
                description: 'Concise, SEO-friendly 1-2 sentence video summary (max 220 characters, plain text).',
              },
            },
            required: ['title', 'description'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText) as { title?: string; description?: string };
      res.json({
        title: (parsed.title || defaultTitle).trim(),
        description: (parsed.description || defaultDescription).trim(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI generation failed.';
      res.status(502).json({ error: `AI generation failed: ${message}` });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OEC Dispatch Console server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
