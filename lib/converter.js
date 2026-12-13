import {promises} from 'fs';
import {spawn} from 'child_process';
import { tmpPath } from './tmp.js';
import { getFfmpegPath } from './ytdl.js';

function ffmpeg(buffer, args = [], ext = '', ext2 = '') {
  return new Promise(async (resolve, reject) => {
    try {
      const tmp = tmpPath(+new Date + '.' + ext);
      const out = tmp + '.' + ext2;
      await promises.writeFile(tmp, buffer);
      spawn(getFfmpegPath ? getFfmpegPath() : 'ffmpeg', [
        '-y',
        '-i', tmp,
        ...args,
        out,
      ])
          .on('error', reject)
          .on('close', async (code) => {
            try {
                await promises.unlink(tmp);
                if (code !== 0) return reject(code);
                const data = await promises.readFile(out);
                await promises.unlink(out).catch(() => {});
                resolve({
                    data,
                    filename: out,
                    delete() {
                        return Promise.resolve(); // already cleaned up
                    },
                });
            } catch (e) {
                reject(e);
            }
          });
    } catch (e) {
      reject(e);
    }
  });
}

function toPTT(buffer, ext) {
  return ffmpeg(buffer, [
    '-vn',
    '-c:a', 'libopus',
    '-b:a', '128k',
    '-vbr', 'on',
    '-f', 'ogg',
  ], ext, 'ogg');
}

function toAudio(buffer, ext) {
  return ffmpeg(buffer, [
    '-vn',
    '-c:a', 'libopus',
    '-b:a', '128k',
    '-vbr', 'on',
    '-compression_level', '10',
    '-f', 'ogg',
  ], ext, 'ogg');
}

function toVideo(buffer, ext) {
  return ffmpeg(buffer, [
    '-c:v', 'libx264',
    '-c:a', 'aac',
    '-ab', '128k',
    '-ar', '44100',
    '-crf', '32',
    '-preset', 'slow',
  ], ext, 'mp4');
}

export {
  toAudio,
  toPTT,
  toVideo,
  ffmpeg,
};
