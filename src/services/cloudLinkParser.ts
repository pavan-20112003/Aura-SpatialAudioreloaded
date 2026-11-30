import type {
  BatchCommonSettings,
  CloudProviderType,
  SongOverrideSettings,
} from '../types/batch.ts';

export interface ParsedCloudTrack {
  id: string;
  title: string;
  fileName: string;
  sourceUrl: string;
  downloadUrl: string;
  mimeType?: string;
  sizeBytes?: number;
}

const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'flac',
  'm4a',
  'aac',
  'ogg',
  'oga',
  'opus',
  'webm',
]);

export function hasAudioExtension(nameOrUrl: string): boolean {
  const clean = nameOrUrl.split('?')[0].split('#')[0].toLowerCase();
  const dot = clean.lastIndexOf('.');
  if (dot < 0) return false;
  return AUDIO_EXTENSIONS.has(clean.slice(dot + 1));
}

export function stripAudioExtension(name: string): string {
  return name.replace(/\.(mp3|wav|flac|m4a|aac|ogg|oga|opus|webm)$/i, '');
}

export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/');
}

export function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  if (host.startsWith('fe80:') || host.startsWith('fc00:') || host.startsWith('fd')) {
    return true;
  }
  return false;
}

export function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return !isPrivateOrLocalHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function extractGoogleDriveFolderId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    if (!parsed.hostname.includes('drive.google.com')) return null;
    const folderMatch = parsed.pathname.match(/\/folders\/([a-zA-Z0-9_-]+)/);
    if (folderMatch) return folderMatch[1];
    if (parsed.pathname.includes('embeddedfolderview')) {
      const id = parsed.searchParams.get('id');
      if (id) return id;
    }
    return null;
  } catch {
    return null;
  }
}

export function extractGoogleDriveFileId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    if (!parsed.hostname.includes('drive.google.com') && !parsed.hostname.includes('drive.usercontent.google.com')) {
      return null;
    }
    if (extractGoogleDriveFolderId(url)) return null;
    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) return fileMatch[1];
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) return idParam;
    return null;
  } catch {
    return null;
  }
}

export function detectCloudProvider(url: string): CloudProviderType {
  const trimmed = url.trim();
  if (trimmed.startsWith('/api/demo-cloud-pack') || trimmed.includes('/api/demo-cloud-pack')) {
    return 'demo_pack';
  }
  if (extractGoogleDriveFolderId(trimmed)) return 'google_drive_folder';
  if (extractGoogleDriveFileId(trimmed)) return 'google_drive_file';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('dropbox.com') || host.includes('dropboxusercontent.com')) return 'dropbox';
    if (host.includes('1drv.ms') || host.includes('onedrive.live.com') || host.includes('sharepoint.com')) {
      return 'onedrive';
    }
    if (hasAudioExtension(parsed.pathname)) return 'direct_audio';
    return 'web_page';
  } catch {
    return 'web_page';
  }
}

export function normalizeCloudDownloadUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const driveFileId = extractGoogleDriveFileId(trimmed);
  if (driveFileId) {
    return `https://drive.google.com/uc?export=download&id=${driveFileId}`;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('dropbox.com')) {
      parsed.searchParams.set('dl', '1');
      return parsed.toString();
    }
    if (host.includes('onedrive.live.com') && !parsed.searchParams.has('download')) {
      parsed.searchParams.set('download', '1');
      return parsed.toString();
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

/**
 * Parses Google Drive embeddedfolderview or standard SSR folder HTML to extract audio tracks.
 */
export function parseGoogleDriveFolderHtml(html: string): ParsedCloudTrack[] {
  const tracks: ParsedCloudTrack[] = [];
  const seenIds = new Set<string>();

  // Strategy 1: embeddedfolderview flip-entry blocks
  const flipRegex = /<div[^>]*class="[^"]*flip-entry[^"]*"[^>]*id="entry-([a-zA-Z0-9_-]+)"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi;
  let match: RegExpExecArray | null;
  while ((match = flipRegex.exec(html)) !== null) {
    const fileId = match[1];
    const block = match[2];
    const titleMatch = block.match(/class="[^"]*flip-entry-title[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const rawName = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '').trim()) : '';
    if (!fileId || !rawName) continue;
    if (!hasAudioExtension(rawName)) continue;
    if (seenIds.has(fileId)) continue;
    seenIds.add(fileId);
    tracks.push({
      id: `gdrive_${fileId}`,
      title: stripAudioExtension(rawName),
      fileName: rawName,
      sourceUrl: `https://drive.google.com/file/d/${fileId}/view`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
    });
  }

  // Strategy 2: anchor links to drive.google.com/file/d/<ID>
  if (tracks.length === 0) {
    const anchorRegex = /<a[^>]+href="(https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    while ((match = anchorRegex.exec(html)) !== null) {
      const fileId = match[2];
      const text = decodeHtmlEntities(match[3].replace(/<[^>]+>/g, '').trim());
      if (!fileId || !text || !hasAudioExtension(text) || seenIds.has(fileId)) continue;
      seenIds.add(fileId);
      tracks.push({
        id: `gdrive_${fileId}`,
        title: stripAudioExtension(text),
        fileName: text,
        sourceUrl: `https://drive.google.com/file/d/${fileId}/view`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
      });
    }
  }

  // Strategy 3: Google Drive SSR data-id + tooltip / filename attributes
  if (tracks.length === 0) {
    const ssrRegex = /data-id="([a-zA-Z0-9_-]{15,})"[^>]*(?:aria-label|data-tooltip)="([^"]+)"/gi;
    while ((match = ssrRegex.exec(html)) !== null) {
      const fileId = match[1];
      const label = decodeHtmlEntities(match[2].trim());
      const cleaned = label.replace(/\s+(?:Audio|MP3|WAV|FLAC|OGG|M4A).*$/i, '').trim();
      const candidate = hasAudioExtension(cleaned) ? cleaned : hasAudioExtension(label) ? label : '';
      if (!candidate || seenIds.has(fileId)) continue;
      seenIds.add(fileId);
      tracks.push({
        id: `gdrive_${fileId}`,
        title: stripAudioExtension(candidate),
        fileName: candidate,
        sourceUrl: `https://drive.google.com/file/d/${fileId}/view`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
      });
    }
  }

  return tracks;
}

/**
 * Parses M3U / M3U8 playlist text into audio track items.
 */
export function parseM3uPlaylist(text: string, baseUrl: string): ParsedCloudTrack[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const tracks: ParsedCloudTrack[] = [];
  let pendingTitle: string | null = null;

  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.indexOf(',');
      if (commaIdx >= 0) {
        pendingTitle = line.slice(commaIdx + 1).trim();
      }
      continue;
    }
    if (line.startsWith('#')) continue;

    let resolvedUrl = line;
    try {
      resolvedUrl = new URL(line, baseUrl).toString();
    } catch {
      continue;
    }
    const pathName = new URL(resolvedUrl).pathname;
    const rawFile = decodeURIComponent(pathName.split('/').pop() || 'track.wav');
    const fileName = hasAudioExtension(rawFile) ? rawFile : `${rawFile}.mp3`;
    const title = pendingTitle || stripAudioExtension(fileName);
    pendingTitle = null;

    tracks.push({
      id: `m3u_${tracks.length + 1}_${fileName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}`,
      title,
      fileName,
      sourceUrl: resolvedUrl,
      downloadUrl: normalizeCloudDownloadUrl(resolvedUrl),
    });
  }

  return tracks;
}

/**
 * Extracts direct audio URLs from public HTML directory listings, Dropbox folder HTML, or audio tags.
 */
export function parseHtmlForAudioLinks(html: string, baseUrl: string): ParsedCloudTrack[] {
  const tracks: ParsedCloudTrack[] = [];
  const seen = new Set<string>();
  const attrRegex = /(?:href|src)=["']([^"'#]+)["'](?:\s*[^>]*>([\s\S]*?)<\/a>)?/gi;

  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(html)) !== null) {
    const rawHref = decodeHtmlEntities(match[1].trim());
    if (!rawHref || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:')) continue;

    let resolved: string;
    try {
      resolved = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }
    if (!hasAudioExtension(resolved)) continue;
    const normalized = normalizeCloudDownloadUrl(resolved);
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    const parsed = new URL(resolved);
    const rawFile = decodeURIComponent(parsed.pathname.split('/').pop() || 'track.mp3');
    const linkLabel = match[2] ? decodeHtmlEntities(match[2].replace(/<[^>]+>/g, '').trim()) : '';
    const title = linkLabel && linkLabel.length < 120 && !linkLabel.includes('http')
      ? stripAudioExtension(linkLabel)
      : stripAudioExtension(rawFile);

    tracks.push({
      id: `web_${tracks.length + 1}_${rawFile.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}`,
      title,
      fileName: rawFile,
      sourceUrl: resolved,
      downloadUrl: normalized,
    });
  }

  return tracks;
}

/**
 * Resolves effective batch mastering settings for a single song without mutating common settings or sibling tracks.
 */
export function resolveSongBatchSettings(
  common: BatchCommonSettings,
  override?: SongOverrideSettings,
): BatchCommonSettings {
  if (!override) {
    return { ...common };
  }
  return {
    ...common,
    ...override,
  };
}

/**
 * Extracts Google Drive virus-scan confirmation URL from an HTML interstitial response, if present.
 */
export function extractGoogleDriveConfirmUrl(html: string, fallbackFileId?: string): string | null {
  const formMatch = html.match(/<form[^>]*id="download-form"[^>]*action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/i);
  if (formMatch) {
    const actionUrl = decodeHtmlEntities(formMatch[1]);
    const formBody = formMatch[2];
    const params = new URLSearchParams();
    const inputRegex = /<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"[^>]*>/gi;
    let m: RegExpExecArray | null;
    while ((m = inputRegex.exec(formBody)) !== null) {
      params.set(m[1], decodeHtmlEntities(m[2]));
    }
    if (fallbackFileId && !params.has('id')) {
      params.set('id', fallbackFileId);
    }
    return `${actionUrl}?${params.toString()}`;
  }

  const confirmMatch = html.match(/confirm=([0-9A-Za-z_-]+)/);
  if (confirmMatch && fallbackFileId) {
    return `https://drive.usercontent.google.com/download?id=${fallbackFileId}&export=download&confirm=${confirmMatch[1]}`;
  }
  return null;
}
