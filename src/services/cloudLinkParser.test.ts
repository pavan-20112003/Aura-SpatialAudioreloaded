import test from 'node:test';
import assert from 'node:assert/strict';
import type { BatchCommonSettings } from '../types/batch.ts';
import {
  detectCloudProvider,
  extractGoogleDriveConfirmUrl,
  extractGoogleDriveFileId,
  extractGoogleDriveFolderId,
  isSafePublicHttpUrl,
  normalizeCloudDownloadUrl,
  parseGoogleDriveFolderHtml,
  parseHtmlForAudioLinks,
  parseM3uPlaylist,
  resolveSongBatchSettings,
} from './cloudLinkParser.ts';

test('extracts Google Drive folder and file IDs across URL formats', () => {
  assert.equal(
    extractGoogleDriveFolderId('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz?usp=sharing'),
    '1AbCdEfGhIjKlMnOpQrStUvWxYz',
  );
  assert.equal(
    extractGoogleDriveFileId('https://drive.google.com/file/d/1XyZ987654321AbCdEf/view?usp=drive_link'),
    '1XyZ987654321AbCdEf',
  );
  assert.equal(
    extractGoogleDriveFileId('https://drive.google.com/open?id=1XyZ987654321AbCdEf'),
    '1XyZ987654321AbCdEf',
  );
  assert.equal(
    detectCloudProvider('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz'),
    'google_drive_folder',
  );
});

test('normalizes Dropbox, Google Drive, and OneDrive download URLs', () => {
  assert.equal(
    normalizeCloudDownloadUrl('https://www.dropbox.com/s/abc123/song.mp3?dl=0'),
    'https://www.dropbox.com/s/abc123/song.mp3?dl=1',
  );
  assert.equal(
    normalizeCloudDownloadUrl('https://drive.google.com/file/d/1XyZ987654321AbCdEf/view?usp=sharing'),
    'https://drive.google.com/uc?export=download&id=1XyZ987654321AbCdEf',
  );
  assert.equal(
    normalizeCloudDownloadUrl('https://onedrive.live.com/embed?resid=12345'),
    'https://onedrive.live.com/embed?resid=12345&download=1',
  );
});

test('parses public Google Drive folder HTML and ignores non-audio entries', () => {
  const sampleHtml = `
    <div class="flip-entry" id="entry-1TrackIdAlpha12345">
      <div class="flip-entry-info">
        <a href="https://drive.google.com/file/d/1TrackIdAlpha12345/view">
          <div class="flip-entry-title">Midnight Skyline.mp3</div>
        </a>
      </div>
    </div>
    <div class="flip-entry" id="entry-2NotesDocId67890">
      <div class="flip-entry-info">
        <a href="https://drive.google.com/file/d/2NotesDocId67890/view">
          <div class="flip-entry-title">Readme.txt</div>
        </a>
      </div>
    </div>
    <div class="flip-entry" id="entry-3TrackIdBeta98765">
      <div class="flip-entry-info">
        <a href="https://drive.google.com/file/d/3TrackIdBeta98765/view">
          <div class="flip-entry-title">Acoustic &amp; Rain.flac</div>
        </a>
      </div>
    </div>
  `;
  const tracks = parseGoogleDriveFolderHtml(sampleHtml);
  assert.equal(tracks.length, 2);
  assert.equal(tracks[0].title, 'Midnight Skyline');
  assert.equal(tracks[0].downloadUrl, 'https://drive.google.com/uc?export=download&id=1TrackIdAlpha12345');
  assert.equal(tracks[1].fileName, 'Acoustic & Rain.flac');
});

test('parses M3U playlists and HTML audio directory listings', () => {
  const m3u = `#EXTM3U
#EXTINF:14,Sunset Horizon
/api/demo-cloud-pack/sunset_horizon.wav
#EXTINF:18,Velvet Echoes
https://cdn.example.com/audio/velvet_echoes.mp3
`;
  const m3uTracks = parseM3uPlaylist(m3u, 'https://studio.example.com/list.m3u');
  assert.equal(m3uTracks.length, 2);
  assert.equal(m3uTracks[0].title, 'Sunset Horizon');
  assert.equal(m3uTracks[0].downloadUrl, 'https://studio.example.com/api/demo-cloud-pack/sunset_horizon.wav');

  const html = `
    <a href="/files/track1.wav">Track One</a>
    <a href="https://cdn.example.com/song2.ogg?token=abc">Song Two</a>
    <a href="/files/image.png">Cover</a>
  `;
  const webTracks = parseHtmlForAudioLinks(html, 'https://files.example.com/music/');
  assert.equal(webTracks.length, 2);
  assert.equal(webTracks[0].downloadUrl, 'https://files.example.com/files/track1.wav');
  assert.equal(webTracks[1].fileName, 'song2.ogg');
});

test('blocks private/local IP addresses for SSRF protection', () => {
  assert.equal(isSafePublicHttpUrl('https://drive.google.com/drive/folders/abc'), true);
  assert.equal(isSafePublicHttpUrl('http://127.0.0.1:3000/secret'), false);
  assert.equal(isSafePublicHttpUrl('http://localhost:8080/admin'), false);
  assert.equal(isSafePublicHttpUrl('http://192.168.1.10/nas.mp3'), false);
  assert.equal(isSafePublicHttpUrl('http://10.0.0.5/file.wav'), false);
  assert.equal(isSafePublicHttpUrl('file:///etc/passwd'), false);
});

test('extracts Google Drive large-file confirmation URL', () => {
  const html = `
    <form id="download-form" action="https://drive.usercontent.google.com/download" method="get">
      <input type="hidden" name="id" value="1AbCDefGhIj">
      <input type="hidden" name="export" value="download">
      <input type="hidden" name="confirm" value="t">
      <input type="hidden" name="uuid" value="uuid-999">
    </form>
  `;
  const url = extractGoogleDriveConfirmUrl(html, '1AbCDefGhIj');
  assert.equal(
    url,
    'https://drive.usercontent.google.com/download?id=1AbCDefGhIj&export=download&confirm=t&uuid=uuid-999',
  );
});

test('per-song override resolves independently without mutating common settings or other songs', () => {
  const common: BatchCommonSettings = {
    profileId: '8d',
    intensity: 75,
    stationaryMode: false,
    motionDirection: 'left_to_right',
    motionRate: 0.14,
    motionDepth: 60,
    eqPresetId: 'flat',
    limiterEnabled: true,
    format: 'mp3',
    wavBitDepth: 24,
    mp3Bitrate: 320,
    flacCompression: 5,
    oggQuality: 8,
    sampleRate: 'original',
  };

  const songA = resolveSongBatchSettings(common, {
    profileId: '16d',
    motionDirection: 'right_to_left',
    format: 'wav',
  });
  const songB = resolveSongBatchSettings(common, undefined);

  assert.equal(songA.profileId, '16d');
  assert.equal(songA.motionDirection, 'right_to_left');
  assert.equal(songA.format, 'wav');
  assert.equal(songA.intensity, 75);

  assert.equal(songB.profileId, '8d');
  assert.equal(songB.motionDirection, 'left_to_right');
  assert.equal(songB.format, 'mp3');
  assert.equal(common.profileId, '8d');
});
