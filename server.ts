import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  detectCloudProvider,
  extractGoogleDriveConfirmUrl,
  extractGoogleDriveFileId,
  extractGoogleDriveFolderId,
  hasAudioExtension,
  isSafePublicHttpUrl,
  normalizeCloudDownloadUrl,
  parseGoogleDriveFolderHtml,
  parseHtmlForAudioLinks,
  parseM3uPlaylist,
  stripAudioExtension,
} from './src/services/cloudLinkParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const MAX_FETCH_BYTES = 200 * 1024 * 1024; // 200 MB safety cap per remote audio file

const DEMO_TRACKS = [
  {
    id: 'demo_horizon',
    title: 'Horizon Rhodes (Warm Keys)',
    fileName: 'Horizon_Rhodes.wav',
    rootHz: 220,
    chordHz: [220, 261.63, 329.63, 392.0],
    tempoBpm: 92,
  },
  {
    id: 'demo_midnight',
    title: 'Midnight Arpeggio (Ambient Pulse)',
    fileName: 'Midnight_Arpeggio.wav',
    rootHz: 174.61,
    chordHz: [174.61, 207.65, 261.63, 349.23],
    tempoBpm: 108,
  },
  {
    id: 'demo_solstice',
    title: 'Solstice Drift (Wide Pad)',
    fileName: 'Solstice_Drift.wav',
    rootHz: 196.0,
    chordHz: [196.0, 246.94, 293.66, 369.99],
    tempoBpm: 84,
  },
];

function synthesizeDemoWav(spec: (typeof DEMO_TRACKS)[number]): Buffer {
  const sampleRate = 44100;
  const durationSec = 8;
  const numFrames = sampleRate * durationSec;
  const dataSize = numFrames * 2 * 2; // 16-bit stereo
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  const beatSec = 60 / spec.tempoBpm;
  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const t = i / sampleRate;
    const beatT = t % beatSec;
    const step = Math.floor(t / beatSec) % spec.chordHz.length;
    const env = Math.min(1, beatT / 0.02) * Math.exp(-beatT * 2.4);
    const tail = t > durationSec - 0.5 ? Math.max(0, (durationSec - t) / 0.5) : 1;

    let l = 0;
    let r = 0;
    spec.chordHz.forEach((hz, idx) => {
      const pan = (idx / (spec.chordHz.length - 1)) * 0.7 - 0.35;
      const sig = Math.sin(2 * Math.PI * hz * t) * 0.14;
      l += sig * (0.5 - pan * 0.5);
      r += sig * (0.5 + pan * 0.5);
    });

    const leadHz = spec.chordHz[step] * 2;
    const lead = Math.sin(2 * Math.PI * leadHz * t) * env * 0.18;
    const bass = Math.sin(2 * Math.PI * (spec.rootHz / 2) * t) * env * 0.22;

    const sL = Math.max(-1, Math.min(1, Math.tanh((l + lead + bass) * tail)));
    const sR = Math.max(-1, Math.min(1, Math.tanh((r + lead + bass) * tail)));
    buf.writeInt16LE(sL < 0 ? Math.round(sL * 0x8000) : Math.round(sL * 0x7fff), offset);
    buf.writeInt16LE(sR < 0 ? Math.round(sR * 0x8000) : Math.round(sR * 0x7fff), offset + 2);
    offset += 4;
  }

  return buf;
}

function parseFilenameFromDisposition(headerVal: string | null): string | null {
  if (!headerVal) return null;
  const utfMatch = headerVal.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch) {
    try {
      return decodeURIComponent(utfMatch[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      // fall through
    }
  }
  const plainMatch = headerVal.match(/filename="?([^";]+)"?/i);
  return plainMatch ? plainMatch[1].trim() : null;
}

function extractTitleFromHtml(html: string): string | null {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return null;
  return m[1].replace(/\s*-\s*Google Drive\s*$/i, '').replace(/\s+/g, ' ').trim() || null;
}

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Demo public cloud pack endpoints (serves real synthesized stereo WAVs over HTTP)
  app.get('/api/demo-cloud-pack/playlist.m3u', (_req, res) => {
    const lines = ['#EXTM3U'];
    for (const track of DEMO_TRACKS) {
      lines.push(`#EXTINF:8,${track.title}`);
      lines.push(`/api/demo-cloud-pack/${track.fileName}`);
    }
    res.setHeader('Content-Type', 'audio/x-mpegurl; charset=utf-8');
    res.send(lines.join('\n'));
  });

  app.get('/api/demo-cloud-pack/:fileName', (req, res) => {
    const spec = DEMO_TRACKS.find((t) => t.fileName === req.params.fileName);
    if (!spec) {
      res.status(404).json({ error: 'Sample cloud track not found.' });
      return;
    }
    const wav = synthesizeDemoWav(spec);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Disposition', `inline; filename="${spec.fileName}"`);
    res.setHeader('Content-Length', String(wav.byteLength));
    res.send(wav);
  });

  // Inspect public cloud links (Google Drive folder/file, Dropbox, OneDrive, M3U, HTML index, direct audio)
  app.post('/api/cloud/inspect', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Please paste a publicly accessible link.' });
      return;
    }

    if (rawUrl.startsWith('/api/demo-cloud-pack') || rawUrl.includes('/api/demo-cloud-pack')) {
      res.json({
        provider: 'demo_pack',
        sourceTitle: 'AURA Public Cloud Demo Album (3 Tracks)',
        tracks: DEMO_TRACKS.map((t) => ({
          id: t.id,
          title: t.title,
          fileName: t.fileName,
          sourceUrl: `/api/demo-cloud-pack/${t.fileName}`,
          downloadUrl: `/api/demo-cloud-pack/${t.fileName}`,
          mimeType: 'audio/wav',
          sizeBytes: 44 + 44100 * 8 * 4,
        })),
      });
      return;
    }

    if (!isSafePublicHttpUrl(rawUrl)) {
      res.status(400).json({ error: 'URL must be a public http:// or https:// cloud or audio link.' });
      return;
    }

    const provider = detectCloudProvider(rawUrl);

    try {
      if (provider === 'google_drive_folder') {
        const folderId = extractGoogleDriveFolderId(rawUrl)!;
        const embedUrl = `https://drive.google.com/embeddedfolderview?id=${folderId}#list`;
        const embedResp = await fetch(embedUrl, {
          headers: BROWSER_HEADERS,
          redirect: 'follow',
          signal: AbortSignal.timeout(20000),
        });
        const embedHtml = await embedResp.text();

        if (embedResp.url.includes('accounts.google.com')) {
          res.status(403).json({
            error:
              'This Google Drive folder is private or requires login. Change its sharing setting to "Anyone with the link" (Viewer) and try again.',
          });
          return;
        }

        let tracks = parseGoogleDriveFolderHtml(embedHtml);
        let sourceTitle = extractTitleFromHtml(embedHtml) || 'Google Drive Public Folder';

        if (tracks.length === 0) {
          const folderResp = await fetch(`https://drive.google.com/drive/folders/${folderId}`, {
            headers: BROWSER_HEADERS,
            redirect: 'follow',
            signal: AbortSignal.timeout(20000),
          });
          const folderHtml = await folderResp.text();
          if (folderResp.url.includes('accounts.google.com')) {
            res.status(403).json({
              error:
                'Google Drive requested authentication for this folder. Make sure link sharing is set to "Anyone with the link".',
            });
            return;
          }
          tracks = parseGoogleDriveFolderHtml(folderHtml);
          sourceTitle = extractTitleFromHtml(folderHtml) || sourceTitle;
        }

        if (tracks.length === 0) {
          res.status(404).json({
            error:
              'No public audio files (.mp3, .wav, .flac, .m4a, .ogg, .aac, .webm) were found in that Google Drive folder. Verify the folder is shared publicly ("Anyone with the link") and contains audio files directly inside it.',
          });
          return;
        }

        res.json({ provider, sourceTitle, tracks });
        return;
      }

      if (provider === 'google_drive_file') {
        const fileId = extractGoogleDriveFileId(rawUrl)!;
        const viewResp = await fetch(`https://drive.google.com/file/d/${fileId}/view`, {
          headers: BROWSER_HEADERS,
          redirect: 'follow',
          signal: AbortSignal.timeout(20000),
        });
        if (viewResp.url.includes('accounts.google.com')) {
          res.status(403).json({
            error:
              'This Google Drive file is private. Set sharing to "Anyone with the link" first.',
          });
          return;
        }
        const html = await viewResp.text();
        const pageTitle = extractTitleFromHtml(html) || `Drive_Track_${fileId.slice(0, 6)}.mp3`;
        const fileName = hasAudioExtension(pageTitle) ? pageTitle : `${pageTitle}.mp3`;
        res.json({
          provider,
          sourceTitle: stripAudioExtension(fileName),
          tracks: [
            {
              id: `gdrive_${fileId}`,
              title: stripAudioExtension(fileName),
              fileName,
              sourceUrl: rawUrl,
              downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
            },
          ],
        });
        return;
      }

      // Dropbox / OneDrive / Direct audio / M3U / Web page
      const downloadCandidate = normalizeCloudDownloadUrl(rawUrl);
      const resp = await fetch(downloadCandidate, {
        headers: BROWSER_HEADERS,
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
      });

      if (!resp.ok) {
        res.status(resp.status).json({
          error: `Cloud server returned HTTP ${resp.status}. Ensure the link is publicly accessible without login.`,
        });
        return;
      }

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      const contentLength = Number(resp.headers.get('content-length') || 0);
      const dispName = parseFilenameFromDisposition(resp.headers.get('content-disposition'));

      // Direct binary audio stream
      if (
        contentType.startsWith('audio/') ||
        contentType.includes('application/octet-stream') ||
        (provider === 'direct_audio' && !contentType.includes('text/html'))
      ) {
        void resp.body?.cancel();
        const urlPathName = decodeURIComponent(new URL(resp.url || downloadCandidate).pathname.split('/').pop() || 'track.mp3');
        const fileName = dispName || (hasAudioExtension(urlPathName) ? urlPathName : `${urlPathName}.mp3`);
        res.json({
          provider,
          sourceTitle: stripAudioExtension(fileName),
          tracks: [
            {
              id: `track_${Date.now()}`,
              title: stripAudioExtension(fileName),
              fileName,
              sourceUrl: rawUrl,
              downloadUrl: downloadCandidate,
              mimeType: contentType || undefined,
              sizeBytes: contentLength > 0 ? contentLength : undefined,
            },
          ],
        });
        return;
      }

      // M3U or HTML index
      const text = await resp.text();
      if (rawUrl.toLowerCase().includes('.m3u') || text.trimStart().startsWith('#EXTM3U')) {
        const tracks = parseM3uPlaylist(text, resp.url || rawUrl);
        if (tracks.length === 0) {
          res.status(404).json({ error: 'No audio entries found in the M3U playlist.' });
          return;
        }
        res.json({
          provider: 'web_page',
          sourceTitle: 'Public Playlist',
          tracks,
        });
        return;
      }

      const tracks = parseHtmlForAudioLinks(text, resp.url || rawUrl);
      if (tracks.length === 0) {
        res.status(404).json({
          error:
            'No downloadable audio files were found at this link. If this is a cloud folder, ensure link sharing is public ("Anyone with the link") and points to audio files or an open directory.',
        });
        return;
      }

      res.json({
        provider,
        sourceTitle: extractTitleFromHtml(text) || 'Public Cloud Folder',
        tracks,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to inspect public cloud link.';
      res.status(502).json({ error: `Cloud link inspection failed: ${msg}` });
    }
  });

  // Stream / proxy public audio file bytes to the browser for Web Audio decoding
  app.get('/api/cloud/fetch', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url query parameter.' });
      return;
    }

    // Internal sample cloud pack shortcut
    if (rawUrl.startsWith('/api/demo-cloud-pack/')) {
      const name = rawUrl.replace('/api/demo-cloud-pack/', '');
      const spec = DEMO_TRACKS.find((t) => t.fileName === name);
      if (!spec) {
        res.status(404).json({ error: 'Demo track not found.' });
        return;
      }
      const wav = synthesizeDemoWav(spec);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(wav.byteLength));
      res.send(wav);
      return;
    }

    if (!isSafePublicHttpUrl(rawUrl)) {
      res.status(400).json({ error: 'Unsafe or invalid public audio URL.' });
      return;
    }

    try {
      const normalized = normalizeCloudDownloadUrl(rawUrl);
      let upstream = await fetch(normalized, {
        headers: BROWSER_HEADERS,
        redirect: 'follow',
        signal: AbortSignal.timeout(45000),
      });

      const driveFileId = extractGoogleDriveFileId(rawUrl) ?? extractGoogleDriveFileId(normalized);
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();

      // Handle Google Drive virus-scan confirmation interstitial for larger files
      if (driveFileId && ct.includes('text/html')) {
        const html = await upstream.text();
        if (upstream.url.includes('accounts.google.com')) {
          res.status(403).json({ error: 'Google Drive file requires sign-in (not public).' });
          return;
        }
        const confirmUrl = extractGoogleDriveConfirmUrl(html, driveFileId);
        if (!confirmUrl || !isSafePublicHttpUrl(confirmUrl)) {
          res.status(403).json({
            error: 'Google Drive did not allow direct download. Confirm the file is publicly shared.',
          });
          return;
        }
        upstream = await fetch(confirmUrl, {
          headers: BROWSER_HEADERS,
          redirect: 'follow',
          signal: AbortSignal.timeout(45000),
        });
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Upstream download failed (${upstream.status}).` });
        return;
      }

      const lenHeader = Number(upstream.headers.get('content-length') || 0);
      if (lenHeader > MAX_FETCH_BYTES) {
        void upstream.body?.cancel();
        res.status(413).json({ error: 'Remote audio file exceeds the 200 MB browser processing limit.' });
        return;
      }

      const finalCt = upstream.headers.get('content-type') || 'application/octet-stream';
      if (finalCt.toLowerCase().includes('text/html')) {
        res.status(422).json({
          error: 'Link returned a web page instead of an audio stream. Verify direct or public share permissions.',
        });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > MAX_FETCH_BYTES) {
        res.status(413).json({ error: 'Remote audio file exceeds the 200 MB browser processing limit.' });
        return;
      }

      res.setHeader('Content-Type', finalCt);
      res.setHeader('Content-Length', String(arrayBuf.byteLength));
      const disp = upstream.headers.get('content-disposition');
      if (disp) res.setHeader('Content-Disposition', disp);
      res.send(Buffer.from(arrayBuf));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch audio stream.';
      res.status(502).json({ error: msg });
    }
  });

  // Honest Android APK release check — never fakes or simulates an APK binary
  const resolveExistingApkPath = (): string | null => {
    const candidates = [
      path.resolve(__dirname, 'android/app/build/outputs/apk/release/app-release.apk'),
      path.resolve(__dirname, 'android/app/build/outputs/apk/debug/app-debug.apk'),
      path.resolve(__dirname, 'dist/aura-spatial-release.apk'),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
    return null;
  };

  app.get('/api/android/release-status', (_req, res) => {
    const apkPath = resolveExistingApkPath();
    const apkStat = apkPath ? fs.statSync(apkPath) : null;
    const androidProjectIncluded = fs.existsSync(
      path.resolve(__dirname, 'android/app/build.gradle.kts'),
    );
    res.json({
      apkAvailable: Boolean(apkPath),
      apkDownloadUrl: apkPath ? '/api/android/release-apk' : null,
      apkFileName: apkPath ? path.basename(apkPath) : null,
      apkSizeBytes: apkStat ? apkStat.size : null,
      androidProjectIncluded,
      packageName: 'com.aura.spatialaudio',
      minAndroidVersion: 'Android 10 (API 29)',
      targetAndroidVersion: 'Android 15 (API 35)',
      reason: apkPath
        ? 'Compiled Android APK is available on disk.'
        : 'JDK and Android SDK are not installed in this server container, so a signed APK binary has not been compiled here. Open /android in Android Studio or run ./gradlew assembleRelease locally.',
    });
  });

  app.get('/api/android/release-apk', (_req, res) => {
    const apkPath = resolveExistingApkPath();
    if (!apkPath) {
      res.status(404).json({
        error:
          'No compiled Android APK exists in this environment. Build /android/app with Gradle & Android SDK first.',
      });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(apkPath)}"`);
    fs.createReadStream(apkPath).pipe(res);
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
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AURA Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
