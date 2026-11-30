import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  createSampleDemoZipBlob,
  extractTracksFromLocalInput,
  extractTracksFromZipBlob,
  isValidZipAudioPath,
} from './localBatchExtractor.ts';

test('isValidZipAudioPath filters macOS resource forks, dotfiles, folders, and non-audio files', () => {
  assert.equal(isValidZipAudioPath('Album/01_Track.mp3'), true);
  assert.equal(isValidZipAudioPath('02_Lossless.FLAC'), true);
  assert.equal(isValidZipAudioPath('__MACOSX/Album/._01_Track.mp3'), false);
  assert.equal(isValidZipAudioPath('Album/._01_Track.mp3'), false);
  assert.equal(isValidZipAudioPath('.DS_Store'), false);
  assert.equal(isValidZipAudioPath('Album/cover.jpg'), false);
  assert.equal(isValidZipAudioPath('Album/'), false);
});

test('extractTracksFromZipBlob extracts audio tracks in order and reads playable audio bytes', async () => {
  const { blob, fileName } = await createSampleDemoZipBlob();
  const result = await extractTracksFromZipBlob(blob, fileName);

  assert.equal(result.tracks.length, 3);
  assert.equal(result.skippedCount, 2); // cover_notes.txt + __MACOSX entry
  assert.deepEqual(
    result.tracks.map((t) => t.fileName),
    ['01_Velvet_Horizon.wav', '02_Neon_Drift.wav', '03_Lunar_Echo.wav'],
  );
  assert.equal(result.tracks.every((t) => t.selected), true);

  const firstBlob = await result.tracks[0].loadBlob?.();
  assert.ok(firstBlob && firstBlob.size > 44);
  const header = new Uint8Array(await firstBlob.slice(0, 4).arrayBuffer());
  assert.equal(String.fromCharCode(...header), 'RIFF');
});

test('extractTracksFromLocalInput handles mixed local audio files and nested ZIP archives', async () => {
  const zip = new JSZip();
  zip.file('Bonus/03_Zipped_Song.mp3', new Uint8Array([0x49, 0x44, 0x33, 0x03]));
  zip.file('Bonus/notes.pdf', 'ignored');
  const zipBlob = await zip.generateAsync({ type: 'blob' });

  const localSong = new File([new Uint8Array([1, 2, 3, 4]).buffer], '01_Direct_Local.wav', {
    type: 'audio/wav',
  });
  const localZip = new File([zipBlob], 'BonusPack.zip', { type: 'application/zip' });
  const ignoredImage = new File([new Uint8Array([9, 9]).buffer], 'cover.png', { type: 'image/png' });

  const result = await extractTracksFromLocalInput([localSong, localZip, ignoredImage]);
  assert.equal(result.tracks.length, 2);
  assert.equal(result.skippedCount, 2); // cover.png + notes.pdf
  assert.deepEqual(
    result.tracks.map((t) => t.fileName),
    ['01_Direct_Local.wav', '03_Zipped_Song.mp3'],
  );

  const directBlob = await result.tracks[0].loadBlob?.();
  assert.equal(directBlob?.size, 4);
  const zippedBlob = await result.tracks[1].loadBlob?.();
  assert.equal(zippedBlob?.size, 4);
});
