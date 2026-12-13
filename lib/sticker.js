import * as fs from "fs";
import * as crypto from "crypto";
import fluent_ffmpeg from "fluent-ffmpeg";
import { fileTypeFromBuffer } from "file-type";
import webp from "node-webpmux";
import fetch from "node-fetch";
import { tmpPath } from "./tmp.js";
import { getFfmpegBin, getFfmpegFrameSyncOption, execFileAsync, FFMPEG_TIMEOUT_MS, FFMPEG_MAX_BUFFER } from "./audio-sticker-proto.js";
import { probeMediaInfo, needsVideoColorSanitization, sanitizeVideoFileForFfmpeg } from "./audio-sticker-webp.js";

function runFluentStickerEncode(inputPath, outPath, ext, isVideo, maxSide, { simpleFilter = false } = {}) {
    return new Promise((resolve, reject) => {
        const ffmpegBin = getFfmpegBin();
        const cmd = isVideo
            ? fluent_ffmpeg(inputPath).inputFormat(ext)
            : fluent_ffmpeg(inputPath).input(inputPath);
        if (ffmpegBin && ffmpegBin !== "ffmpeg") {
            cmd.setFfmpegPath(ffmpegBin);
        }
        const vf = simpleFilter
            ? `fps=15,format=yuv420p,scale=${maxSide}:${maxSide}:force_original_aspect_ratio=decrease:flags=bilinear,format=rgba,pad=${maxSide}:${maxSide}:(ow-iw)/2:(oh-ih)/2:color=#00000000,format=yuva420p,setsar=1`
            : `scale='min(${maxSide},iw)':min'(${maxSide},ih)':force_original_aspect_ratio=decrease,fps=15, pad=${maxSide}:${maxSide}:-1:-1:color=white@0.0, split [a][b]; [a] palettegen=reserve_transparent=on:transparency_color=ffffff [p]; [b][p] paletteuse`;
        if (simpleFilter) {
            cmd.inputOptions(["-fflags", "+genpts+igndts+discardcorrupt", "-err_detect", "ignore_err", "-reinit_filter", "0"]);
        }
        cmd.on("error", reject)
            .on("end", async () => {
                try {
                    const buf = await fs.promises.readFile(outPath);
                    if (!buf || buf.length < 32) return reject(new Error("Sticker WebP vacío"));
                    resolve(buf);
                } catch (err) {
                    reject(err);
                }
            })
            .addOutputOptions(["-vcodec", "libwebp", "-vf", vf])
            .toFormat("webp")
            .save(outPath);
    });
}

async function sticker6Internal(img, url, maxSide = 320) {
    if (url) {
        const res = await fetch(url);
        if (res.status !== 200) throw await res.text();
        img = Buffer.from(await res.arrayBuffer());
    }
    const type = (await fileTypeFromBuffer(img)) || {
        mime: "application/octet-stream",
        ext: "bin",
    };
    if (type.ext == "bin") throw img;

    const uid = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const tmp = tmpPath(`${uid}.${type.ext}`);
    const cleanBase = tmpPath(`${uid}_clean`);
    const out = tmp + ".webp";
    const ffmpegBin = getFfmpegBin();
    const isVideo = /video/i.test(type.mime);
    let activeInput = tmp;
    let activeExt = type.ext;
    let sanitizedPath = null;

    try {
        await fs.promises.writeFile(tmp, img);
        if (isVideo) {
            const meta = await probeMediaInfo(ffmpegBin, tmp).catch(() => null);
            if (needsVideoColorSanitization(meta)) {
                const san = await sanitizeVideoFileForFfmpeg(ffmpegBin, tmp, cleanBase, meta).catch(() => null);
                if (san?.sanitized && san.path) {
                    sanitizedPath = san.path;
                    activeInput = san.path;
                    activeExt = san.path.endsWith(".mkv") ? "matroska" : "mp4";
                }
            }
        }

        let resultSticker;
        try {
            resultSticker = await runFluentStickerEncode(activeInput, out, activeExt, isVideo, maxSide, { simpleFilter: false });
        } catch (firstErr) {
            if (isVideo && !sanitizedPath) {
                const san = await sanitizeVideoFileForFfmpeg(ffmpegBin, tmp, cleanBase, null).catch(() => null);
                if (san?.sanitized && san.path) {
                    sanitizedPath = san.path;
                    activeInput = san.path;
                    activeExt = san.path.endsWith(".mkv") ? "matroska" : "mp4";
                }
            }
            try {
                resultSticker = await runFluentStickerEncode(activeInput, out, activeExt, isVideo, maxSide, { simpleFilter: true });
            } catch (secondErr) {
                if (!isVideo) throw firstErr;
                const frameSyncOption = await getFfmpegFrameSyncOption(ffmpegBin);
                await execFileAsync(ffmpegBin, [
                    "-y",
                    "-fflags", "+genpts+igndts+discardcorrupt",
                    "-err_detect", "ignore_err",
                    "-reinit_filter", "0",
                    "-colorspace", "bt709",
                    "-color_primaries", "bt709",
                    "-color_trc", "bt709",
                    "-color_range", "tv",
                    "-i", activeInput,
                    "-vf", `fps=12,format=yuv420p,scale=${maxSide}:${maxSide}:force_original_aspect_ratio=decrease:flags=bilinear,format=rgba,pad=${maxSide}:${maxSide}:(ow-iw)/2:(oh-ih)/2:color=#00000000,format=yuva420p,setsar=1`,
                    "-c:v", "libwebp",
                    "-lossless", "0",
                    "-compression_level", "5",
                    "-q:v", "55",
                    "-loop", "0",
                    "-preset", "picture",
                    "-an",
                    frameSyncOption, "cfr",
                    out
                ], { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: FFMPEG_MAX_BUFFER }).catch((e) => {
                    console.error(secondErr || firstErr);
                    throw e;
                });
                resultSticker = await fs.promises.readFile(out);
            }
        }

        if (maxSide >= 320 && resultSticker.length > 1000000) {
            return await sticker6_compress(img, null);
        }
        return resultSticker;
    } catch (err) {
        console.error(err);
        throw img;
    } finally {
        await fs.promises.unlink(tmp).catch(() => {});
        if (sanitizedPath) await fs.promises.unlink(sanitizedPath).catch(() => {});
        await fs.promises.unlink(out).catch(() => {});
    }
}

function sticker6(img, url) {
    return sticker6Internal(img, url, 320);
}

function sticker6_compress(img, url) {
    return sticker6Internal(img, url, 224);
}

async function sticker5(
    img,
    url,
    packname,
    author,
    categories = [""],
    extra = {},
  ) {
    const { Sticker } = await import("wa-sticker-formatter");

    const buffer = await new Sticker(img ? img : url)
      .setPack(packname)
      .setAuthor(author)
      .setQuality(10)
      .toBuffer();
    return buffer;
  }

async function addExif(
    webpSticker,
    packname,
    author,
    categories = [""],
    extra = {}
) {
    const img = new webp.Image();
    const stickerPackId = crypto.randomBytes(32).toString("hex");
    const json = {
        "sticker-pack-id": stickerPackId,
        "sticker-pack-name": packname,
        "sticker-pack-publisher": author,
        emojis: categories,
        ...extra,
    };
    const exifAttr = Buffer.from([
        0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57,
        0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
    ]);
    const jsonBuffer = Buffer.from(JSON.stringify(json), "utf8");
    const exif = Buffer.concat([exifAttr, jsonBuffer]);
    exif.writeUIntLE(jsonBuffer.length, 14, 4);
    await img.load(webpSticker);
    img.exif = exif;
    return await img.save(null);
}

async function sticker(img, url, ...args) {
    let lastError;
    let stiker;
    for (const func of [
        global.support.ffmpeg && sticker6, sticker5
    ].filter((f) => f)) {
        try {
            console.log(`En sticker.js metodo en ejecucion: ${func.name}`);
            stiker = await func(img, url, ...args);
            if (stiker.includes("html")) continue;
            if (stiker.includes("WEBP")) {
                try {
                    return await addExif(stiker, ...args);
                } catch (e) {
                    console.error(e);
                    return stiker;
                }
            }
            throw stiker.toString();
        } catch (err) {
            lastError = err;
            continue;
        }
    }
    console.error(lastError);
    return lastError;
}

const support = {
    ffmpeg: true,
    ffprobe: true,
    ffmpegWebp: true,
    convert: true,
    magick: false,
    gm: false,
    find: false,
};

export { sticker, sticker6, addExif, support };
