/**
 * Do not remove this watermark.
 *
 * NIXCODE - Advanced WhatsApp Send Private Relay
 *
 * Runtime:
 * - Baileys: @whiskeysockets/baileys (latest)
 *
 * Created by Nixel
 * WhatsApp: wa.me/6285188349341
 * Channel: https://whatsapp.com/channel/0029VbCV1ck8fewpdNb2TY2k
 *
 * Copyright (c) 2026 Nixel
 *
 * Permission is granted to use and modify this library
 * for personal or commercial projects.
 *
 * Reuploading, reselling, relicensing, or redistributing
 * this library as a standalone product is prohibited.
 *
 * Do not claim this project as your own original work.
 */
 
 "use strict";

import {
    generateMessageIDV2,
    generateParticipantHashV2,
    encodeWAMessage,
    encodeNewsletterMessage,
    encodeSignedDeviceIdentity,
    normalizeMessageContent,
    isHostedLidUser,
    isHostedPnUser,
    isLidUser,
    jidDecode,
    jidEncode,
    Curve,
    proto
} from 'baileys';

import { Boom } from "@hapi/boom";
import crypto from "crypto";

function encodeVarint(value) {
    const bytes = [];
    while (value >= 128) {
        bytes.push((value & 127) | 128);
        value >>>= 7;
    }
    bytes.push(value);
    return Buffer.from(bytes);
}

export function generateSigningKeyPair() {
    const keys = Curve.generateKeyPair();
    const pubBuffer = Buffer.concat([Buffer.from([0x05]), Buffer.from(keys.public)]);
    return { privateKey: Buffer.from(keys.private), publicKey: pubBuffer };
}

export function getMessageKey(seed) {
    const messageKey = crypto.createHmac("sha256", seed).update(Buffer.from([0x01])).digest();
    const salt = Buffer.alloc(32, 0);
    const info = Buffer.from("WhisperGroup");
    const prk = crypto.createHmac("sha256", salt).update(messageKey).digest();
    const t1 = crypto.createHmac("sha256", prk).update(Buffer.concat([info, Buffer.from([0x01])])).digest();
    const t2 = crypto.createHmac("sha256", prk).update(Buffer.concat([t1, info, Buffer.from([0x02])])).digest();
    const okm = Buffer.concat([t1, t2]);
    const iv = okm.slice(0, 16);
    const cipherKey = okm.slice(16, 48);
    return { iv, cipherKey };
}

export function deriveReportingTag(message, msgId, remoteJid) {
    if (!message.messageContextInfo) message.messageContextInfo = {};
    if (!Buffer.isBuffer(message.messageContextInfo.messageSecret) || message.messageContextInfo.messageSecret.length !== 32) {
        message.messageContextInfo.messageSecret = crypto.randomBytes(32);
    }
    const seed = message.messageContextInfo.messageSecret;
    const payload = Buffer.from(proto.Message.encode(message).finish());
    const salt = Buffer.alloc(32, 0);
    const info = Buffer.concat([
        Buffer.from(msgId, "utf8"),
        Buffer.from(remoteJid, "utf8"),
        Buffer.from(remoteJid, "utf8"),
        Buffer.from("Report Token", "utf8")
    ]);
    const prk = crypto.createHmac("sha256", salt).update(seed).digest();
    const t1 = crypto.createHmac("sha256", prk).update(Buffer.concat([info, Buffer.from([0x01])])).digest();
    const mac = crypto.createHmac("sha256", t1).update(payload).digest();

    const iv = Buffer.from([0x7a, 0x3b, 0x91, 0xc4, 0x2e, 0x1f, 0xd0, 0x63]);
    const vec = Buffer.from([0x29, 0x6b, 0xc3, 0x8a, 0x67, 0x47, 0x95, 0x2f, 0x2c, 0x0a]);
    const nonce = mac.subarray(0, 4);
    const stream = crypto.createHmac("sha256", iv).update(nonce).digest();

    const raw = Buffer.alloc(10);
    for (let i = 0; i < 10; i++) {
        raw[i] = vec[i] ^ iv[i & 7];
    }

    const sig = crypto.createHmac("sha256", iv).update(Buffer.concat([nonce, raw])).digest().subarray(0, 2);
    const block = Buffer.concat([raw, sig]);

    for (let i = 0; i < 12; i++) {
        block[i] ^= stream[i];
    }

    return Buffer.concat([nonce, block]);
}

export function encryptGroupMessage(plaintext, chainSeed, privateKeyObject, keyId) {
    const iteration = 0;
    const { iv, cipherKey } = getMessageKey(chainSeed);
    const cipher = crypto.createCipheriv("aes-256-cbc", cipherKey, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const idBuf = Buffer.concat([Buffer.from([0x08]), encodeVarint(keyId)]);
    const iterBuf = Buffer.concat([Buffer.from([0x10]), encodeVarint(iteration)]);
    const cipherBuf = Buffer.concat([Buffer.from([0x1A]), encodeVarint(ciphertext.length), ciphertext]);
    const messageProto = Buffer.concat([idBuf, iterBuf, cipherBuf]);
    const messageToSign = Buffer.concat([Buffer.from([0x33]), messageProto]);
    const signature = Curve.sign(privateKeyObject, messageToSign);
    return Buffer.concat([messageToSign, Buffer.from(signature)]);
}

export function createSKDM(keyId, iteration, chainSeed, signingPubKey) {
    const idBuf = Buffer.concat([Buffer.from([0x08]), encodeVarint(keyId)]);
    const iterBuf = Buffer.concat([Buffer.from([0x10]), encodeVarint(iteration)]);
    const chainBuf = Buffer.concat([Buffer.from([0x1A]), encodeVarint(chainSeed.length), chainSeed]);
    const signBuf = Buffer.concat([Buffer.from([0x22]), encodeVarint(signingPubKey.length), signingPubKey]);
    const message = Buffer.concat([idBuf, iterBuf, chainBuf, signBuf]);
    return Buffer.concat([Buffer.from([0x33]), message]);
}

const getMessageType = (message) => {
    const normalizedMessage = normalizeMessageContent(message);
    if (!normalizedMessage) return "text";
    if (normalizedMessage.reactionMessage || normalizedMessage.encReactionMessage) return "reaction";
    if (
        normalizedMessage.pollCreationMessage ||
        normalizedMessage.pollCreationMessageV2 ||
        normalizedMessage.pollCreationMessageV3 ||
        normalizedMessage.pollUpdateMessage
    ) return "poll";
    if (normalizedMessage.eventMessage) return "event";
    if (getMediaType(normalizedMessage) !== "") return "media";
    return "text";
};

const getMediaType = (message) => {
    if (message.imageMessage) return "image";
    if (message.ptvMessage) return "ptv";
    if (message.videoMessage) return message.videoMessage.gifPlayback ? "gif" : "video";
    if (message.audioMessage) return message.audioMessage.ptt ? "ptt" : "audio";
    if (message.contactMessage) return "vcard";
    if (message.documentMessage) return "document";
    if (message.contactsArrayMessage) return "contact_array";
    if (message.liveLocationMessage) return "livelocation";
    if (message.stickerMessage) return "sticker";
    if (message.stickerPackMessage || message.audioStickerPackMessage) return "sticker_pack";
    if (message.lottieStickerMessage || message.audioStickerMessage) return "sticker";
    if (message.albumMessage) return "collection";
    if (message.listMessage) return "list";
    if (message.listResponseMessage) return "list_response";
    if (message.buttonsResponseMessage) return "buttons_response";
    if (message.orderMessage) return "order";
    if (message.productMessage) return "product";
    if (message.interactiveResponseMessage) return "native_flow_response";
    if (message.groupInviteMessage) return "url";
    return "";
};

async function sPR(conn, jid, message, {
    messageId: msgId,
    additionalAttributes,
    useUserDevicesCache,
    useCachedGroupMetadata,
    statusJidList,
    additionalNodes,
    targetMe,
    mode = "exclude",
    target = [],
    hideDecryptFail = true,
    deviceMode = "all",
    onDeliveryMeta
} = {}) {
    const meId = conn.authState.creds.me.id;
    const meLid = conn.authState.creds.me?.lid;
    let reverseLidMapCache = null;

    // ── RESOLUCIÓN TRI-CAPA DE IDENTIDAD (LID <-> PHONE NUMBER) ──────
    const getLidForPn = async (pnJid) => {
        const cleanPn = jidDecode(pnJid)?.user || pnJid.split('@')[0];
        // Capa 1: Signal Repository en memoria
        try {
            const fromSignal = await conn.signalRepository?.lidMapping?.getLIDForPN(pnJid);
            if (fromSignal) return fromSignal;
        } catch {}

        // Capa 2: Base de datos local persistente del bot
        try {
            if (global.db?.data?.lidmap?.[cleanPn]) {
                const mapped = global.db.data.lidmap[cleanPn];
                return mapped.includes('@lid') ? mapped : `${mapped}@lid`;
            }
        } catch {}

        return null;
    };

    const getPnForLid = async (lidJid) => {
        const cleanLid = jidDecode(lidJid)?.user || lidJid.split('@')[0];
        // Capa 1: Signal Repository en memoria
        try {
            const fromSignal = await conn.signalRepository?.lidMapping?.getPNForLID(lidJid);
            if (fromSignal) return fromSignal;
        } catch {}

        // Capa 2: Base de datos local persistente del bot (mapeo inverso O(1) cacheado)
        try {
            if (!reverseLidMapCache) {
                reverseLidMapCache = new Map();
                const lidmap = global.db?.data?.lidmap || {};
                for (const [pn, mappedLid] of Object.entries(lidmap)) {
                    const cleanMapped = jidDecode(String(mappedLid))?.user || String(mappedLid).split("@")[0].split(":")[0];
                    if (cleanMapped) reverseLidMapCache.set(cleanMapped, pn);
                }
            }
            const foundPn = reverseLidMapCache.get(cleanLid);
            if (foundPn) return `${foundPn}@s.whatsapp.net`;
        } catch {}

        return null;
    };

    const processFilters = async (list) => {
        const rules = [];
        if (!Array.isArray(list)) return rules;
        for (const item of list) {
            if (!item) continue;
            const decoded = jidDecode(item);
            if (!decoded) continue;

            const hasDevice = item.includes(":");
            const targetDevice = hasDevice ? (decoded.device !== undefined ? decoded.device : 0) : null;

            rules.push({
                user: decoded.user,
                device: targetDevice,
                server: decoded.server
            });

            if (decoded.server === "s.whatsapp.net") {
                const lidJid = await getLidForPn(item);
                if (lidJid) {
                    const lidDecoded = jidDecode(lidJid);
                    if (lidDecoded) {
                        rules.push({
                            user: lidDecoded.user,
                            device: targetDevice,
                            server: lidDecoded.server
                        });
                    }
                }
            } else if (decoded.server === "lid") {
                const pnJid = await getPnForLid(item);
                if (pnJid) {
                    const pnDecoded = jidDecode(pnJid);
                    if (pnDecoded) {
                        rules.push({
                            user: pnDecoded.user,
                            device: targetDevice,
                            server: pnDecoded.server
                        });
                    }
                }
            }
        }
        return rules;
    };

    const parsedTargets = await processFilters(target);

    const isMatch = (targetJid, rules) => {
        const decoded = jidDecode(targetJid);
        if (!decoded) return false;

        const targetDevice = decoded.device !== undefined ? decoded.device : 0;

        for (const rule of rules) {
            if (rule.user === decoded.user) {
                if (rule.device === null) return true;
                if (rule.device === targetDevice) return true;
            }
        }
        return false;
    };

    let shouldIncludeDeviceIdentity = false;
    const statusJid = "status@broadcast";
    const { user, server } = jidDecode(jid);
    const isNewsletter = server === "newsletter";
    const isGroup = server === "g.us";
    const isStatus = jid === statusJid;
    const isGroupOrStatus = isGroup || isStatus;
    msgId = msgId || generateMessageIDV2(meId);
    useUserDevicesCache = useUserDevicesCache !== false;
    useCachedGroupMetadata = useCachedGroupMetadata !== false && !isStatus;
    const participants = [];
    const destinationJid = !isStatus ? jid : statusJid;
    const binaryNodeContent = [];
    const devices = [];

    const reportingToken = !isNewsletter && !isStatus ? deriveReportingTag(message, msgId, destinationJid) : null;

    const meMsg = { deviceSentMessage: { destinationJid, message }, messageContextInfo: message.messageContextInfo };
    const extraAttrs = {};
    const messages = normalizeMessageContent(message);

    if (isNewsletter) {
        const patched = conn.patchMessageBeforeSending ? await conn.patchMessageBeforeSending(message, []) : message;
        const bytes = encodeNewsletterMessage(patched);
        binaryNodeContent.push({ tag: "plaintext", attrs: {}, content: bytes });
        const stanza = {
            tag: "message",
            attrs: {
                to: jid,
                id: msgId,
                type: getMessageType(message),
                ...(additionalAttributes || {})
            },
            content: binaryNodeContent
        };
        await conn.sendNode(stanza);
        return msgId;
    }

    if (hideDecryptFail === true) {
        extraAttrs["decrypt-fail"] = "hide";
    }

    const mediaType = getMediaType(messages);
    if (mediaType) extraAttrs["mediatype"] = mediaType;

    if (messages?.pinInChatMessage || messages?.reactionMessage) {
        extraAttrs["decrypt-fail"] = "hide";
    }

    if (isGroupOrStatus) {
        let groupData = useCachedGroupMetadata && conn.cachedGroupMetadata ? await conn.cachedGroupMetadata(jid) : undefined;
        if (!(groupData && Array.isArray(groupData?.participants)) && !isStatus) {
            groupData = global.groupMetadataCache?.get?.(jid) || await conn.groupMetadata(jid);
        }

        const participantCanonicalByUser = new Map();
        const coveredParticipantUsers = new Set();
        const matchedParticipantIds = new Set();

        if (groupData?.participants) {
            for (const p of groupData.participants) {
                const pId = p.id || p.jid;
                const pLid = p.lid;
                const pPn = p.phoneNumber || p.pn;
                const canonicalUser = jidDecode(pId || pLid || pPn)?.user;
                if (!canonicalUser) continue;

                const variants = [];
                for (const candidate of [pId, pLid, pPn]) {
                    const decCand = candidate ? jidDecode(candidate) : null;
                    if (decCand?.user) {
                        participantCanonicalByUser.set(decCand.user, canonicalUser);
                        variants.push({ candidate, dec: decCand });
                    }
                }

                if (Array.isArray(target)) {
                    for (const item of target) {
                        if (!item) continue;
                        const decItem = jidDecode(item);
                        if (!decItem?.user) continue;
                        const hasDevice = item.includes(":");
                        const targetDevice = hasDevice ? (decItem.device !== undefined ? decItem.device : 0) : null;
                        if (variants.some(v => v.dec.user === decItem.user)) {
                            if (pId) matchedParticipantIds.add(pId);
                            for (const v of variants) {
                                coveredParticipantUsers.add(v.dec.user);
                                parsedTargets.push({
                                    user: v.dec.user,
                                    device: targetDevice,
                                    server: v.dec.server
                                });
                            }
                        }
                    }
                }
            }
        }

        const participantsList = groupData
            ? [...new Set(groupData.participants.map((p) => p.id || p.jid).filter(Boolean))]
            : [];
        if (groupData?.ephemeralDuration && groupData.ephemeralDuration > 0) {
            additionalAttributes = { ...additionalAttributes, expiration: groupData.ephemeralDuration.toString() };
        }
        if (isStatus && statusJidList) participantsList.push(...statusJidList);

        // ── OPTIMIZACIÓN ÉLITE O(K) DE RENDIMIENTO ───────────────────
        // En modo "include", solo consultamos USync para los targets y el bot.
        // En modo "exclude", omitimos usuarios excluidos por completo antes del USync.
        let queryList = participantsList;
        if (isGroup && mode === "include" && parsedTargets.length > 0) {
            const mePn = jidDecode(meId)?.user;
            const meLidU = meLid ? jidDecode(meLid)?.user : null;
            const targetUsers = new Set(parsedTargets.map(t => t.user));
            if (mePn && targetMe === true) targetUsers.add(mePn);
            if (meLidU && targetMe === true) targetUsers.add(meLidU);

            const filtered = [];
            const seenQueryUsers = new Set();
            for (const id of participantsList) {
                const dec = jidDecode(id);
                if (dec?.user && (targetUsers.has(dec.user) || matchedParticipantIds.has(id))) {
                    if (!filtered.includes(id)) filtered.push(id);
                    const canon = participantCanonicalByUser.get(dec.user) || dec.user;
                    seenQueryUsers.add(dec.user);
                    seenQueryUsers.add(canon);
                }
            }

            for (const t of target) {
                if (!t) continue;
                const decT = jidDecode(t);
                const canonT = decT?.user ? (participantCanonicalByUser.get(decT.user) || decT.user) : null;
                if (decT?.user && !seenQueryUsers.has(decT.user) && (!canonT || !seenQueryUsers.has(canonT)) && !filtered.includes(t)) {
                    filtered.push(t);
                    seenQueryUsers.add(decT.user);
                    if (canonT) seenQueryUsers.add(canonT);
                }
            }
            if (filtered.length > 0) queryList = filtered;
        } else if (isGroup && mode === "exclude" && parsedTargets.length > 0) {
            const meUsers = new Set(
                [jidDecode(meId)?.user, meLid ? jidDecode(meLid)?.user : null].filter(Boolean)
            );
            const fullExcludeUsers = new Set(
                parsedTargets
                    .filter(rule => rule.device === null && !(targetMe === true && meUsers.has(rule.user)))
                    .map(rule => rule.user)
            );
            if (fullExcludeUsers.size > 0) {
                queryList = participantsList.filter(id => {
                    const dec = jidDecode(id);
                    return !dec?.user || !fullExcludeUsers.has(dec.user);
                });
            }
        }

        if (queryList.length > 0) {
            devices.push(...(await conn.getUSyncDevices(queryList, !!useUserDevicesCache, false)));
        }
        if (isGroup) additionalAttributes = { ...additionalAttributes, addressing_mode: groupData?.addressingMode || "lid" };

        const patched = conn.patchMessageBeforeSending ? await conn.patchMessageBeforeSending(message) : message;
        if (Array.isArray(patched)) throw new Boom("Per-jid patching is not supported in groups");
        const bytes = encodeWAMessage(patched);

        const chainSeed = crypto.randomBytes(32);
        const { privateKey: signingKey, publicKey: signingPubKey } = generateSigningKeyPair();
        const keyId = crypto.randomBytes(4).readUInt32BE(0) & 0x7FFFFFFF;

        const skmsg = encryptGroupMessage(bytes, chainSeed, signingKey, keyId);
        const skdm = createSKDM(keyId, 0, chainSeed, signingPubKey);

        const senderKeyRecipients = [];
        const seenDeviceJids = new Set();
        const seenCanonicalDevices = new Set();
        const mePnUserDec = jidDecode(meId);
        const meLidUserDec = meLid ? jidDecode(meLid) : null;

        for (const device of devices) {
            const deviceJid = device.jid;
            if (!deviceJid || seenDeviceJids.has(deviceJid)) continue;
            const decDev = jidDecode(deviceJid);
            const isOwnDevice = (decDev?.user === mePnUserDec?.user) || (meLidUserDec && decDev?.user === meLidUserDec?.user);

            let shouldSendRealKey = true;
            if (mode === "include") {
                shouldSendRealKey = isMatch(deviceJid, parsedTargets);
            } else {
                shouldSendRealKey = !isMatch(deviceJid, parsedTargets);
            }

            if (isOwnDevice && typeof targetMe === "boolean") {
                shouldSendRealKey = targetMe;
            }

            const dId = decDev?.device !== undefined ? decDev.device : 0;
            if (deviceMode === "primary" && dId !== 0) shouldSendRealKey = false;
            if (deviceMode === "secondary" && dId === 0) shouldSendRealKey = false;

            if (shouldSendRealKey && !isHostedLidUser(deviceJid) && !isHostedPnUser(deviceJid) && device.device !== 99) {
                const canonUser = decDev?.user ? (participantCanonicalByUser.get(decDev.user) || decDev.user) : deviceJid;
                const canonDevKey = `${canonUser}:${dId}`;
                if (seenCanonicalDevices.has(canonDevKey)) continue;
                seenDeviceJids.add(deviceJid);
                seenCanonicalDevices.add(canonDevKey);
                senderKeyRecipients.push(deviceJid);
            }
        }

        if (isGroup && senderKeyRecipients.length === 0) {
            throw new Boom(
                mode === "exclude"
                    ? "No quedaron participantes válidos tras aplicar la exclusión."
                    : "No se encontraron dispositivos válidos para entregar el mensaje en el grupo.",
                { statusCode: 400 }
            );
        }

        const groupParticipantsNodes = [];

        if (senderKeyRecipients.length > 0) {
            // Aserción resiliente por lotes con fallback ante dispositivos desfasados
            try {
                await conn.assertSessions(senderKeyRecipients);
            } catch (sessErr) {
                const healthy = [];
                const BATCH_SIZE = 8;
                for (let i = 0; i < senderKeyRecipients.length; i += BATCH_SIZE) {
                    const batch = senderKeyRecipients.slice(i, i + BATCH_SIZE);
                    const checks = await Promise.allSettled(
                        batch.map(async (rec) => {
                            await conn.assertSessions([rec]);
                            return rec;
                        })
                    );
                    for (const res of checks) {
                        if (res.status === "fulfilled" && res.value) {
                            healthy.push(res.value);
                        }
                    }
                }
                if (healthy.length > 0) {
                    senderKeyRecipients.length = 0;
                    senderKeyRecipients.push(...healthy);
                } else {
                    throw sessErr;
                }
            }

            const senderKeyMsg = {
                senderKeyDistributionMessage: {
                    groupId: destinationJid,
                    axolotlSenderKeyDistributionMessage: skdm
                }
            };
            const { nodes: skdmNodes, shouldIncludeDeviceIdentity: s1 } = await conn.createParticipantNodes(senderKeyRecipients, senderKeyMsg);
            shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || s1;
            groupParticipantsNodes.push(...skdmNodes);
        }

        if (typeof onDeliveryMeta === "function") {
            try {
                onDeliveryMeta({
                    recipientDevices: senderKeyRecipients.length,
                    queriedTargets: queryList.length,
                    addressingMode: additionalAttributes?.addressing_mode || "lid"
                });
            } catch {}
        }

        if (groupParticipantsNodes.length > 0) {
            binaryNodeContent.push({ tag: "participants", attrs: {}, content: groupParticipantsNodes });
        }

        binaryNodeContent.push({ tag: "enc", attrs: { v: "2", type: "skmsg", ...extraAttrs }, content: skmsg });
    } else {
        let ownId = isLidUser(jid) && meLid ? meLid : meId;
        const { user: ownUser } = jidDecode(ownId);
        const targetUserServer = isLidUser(jid) ? "lid" : "s.whatsapp.net";
        devices.push({ user, device: 0, jid: jidEncode(user, targetUserServer, 0) });
        if (user !== ownUser) {
            const ownUserServer = isLidUser(jid) ? "lid" : "s.whatsapp.net";
            const ownUserForAddressing = isLidUser(jid) && meLid ? jidDecode(meLid).user : jidDecode(meId).user;
            devices.push({ user: ownUserForAddressing, device: 0, jid: jidEncode(ownUserForAddressing, ownUserServer, 0) });
        }
        if (additionalAttributes?.["category"] !== "peer") {
            devices.length = 0;
            const senderIdentity = isLidUser(jid) && meLid ? jidEncode(jidDecode(meLid)?.user, "lid", undefined) : jidEncode(jidDecode(meId)?.user, "s.whatsapp.net", undefined);
            devices.push(...(await conn.getUSyncDevices([senderIdentity, jid], true, false)));
        }

        const allRecipients = [];
        const meRecipients = [];
        const otherRecipients = [];
        const mePnUserDec = jidDecode(meId);
        const meLidUserDec = meLid ? jidDecode(meLid) : null;

        for (const device of devices) {
            const deviceJid = device.jid;
            const isExactSenderDevice = deviceJid === meId || (meLid && deviceJid === meLid);
            if (isExactSenderDevice) continue;

            let shouldSend = true;
            if (mode === "include") {
                shouldSend = isMatch(deviceJid, parsedTargets);
            } else {
                shouldSend = !isMatch(deviceJid, parsedTargets);
            }

            const isMe = (device.user === mePnUserDec?.user) || (meLidUserDec && device.user === meLidUserDec?.user);

            if (isMe && typeof targetMe === "boolean") {
                shouldSend = targetMe;
            }

            const decDev = jidDecode(deviceJid);
            const dId = decDev?.device !== undefined ? decDev.device : 0;
            if (deviceMode === "primary" && dId !== 0) shouldSend = false;
            if (deviceMode === "secondary" && dId === 0) shouldSend = false;

            if (!shouldSend) continue;

            if (isMe) {
                meRecipients.push(deviceJid);
                allRecipients.push(deviceJid);
            } else {
                otherRecipients.push(deviceJid);
                allRecipients.push(deviceJid);
            }
        }

        await conn.assertSessions(allRecipients);
        const [{ nodes: meNodes, shouldIncludeDeviceIdentity: s1 }, { nodes: otherNodes, shouldIncludeDeviceIdentity: s2 }] = await Promise.all([
            conn.createParticipantNodes(meRecipients, meMsg || message, extraAttrs),
            conn.createParticipantNodes(otherRecipients, message, extraAttrs, meMsg)
        ]);
        participants.push(...meNodes, ...otherNodes);
        if (meRecipients.length || otherRecipients.length) extraAttrs["phash"] = generateParticipantHashV2([...meRecipients, ...otherRecipients]);
        shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || s1 || s2;
    }

    if (participants.length) {
        if (additionalAttributes?.["category"] === "peer") {
            const peerNode = participants[0]?.content?.[0];
            if (peerNode) binaryNodeContent.push(peerNode);
        } else {
            binaryNodeContent.push({ tag: "participants", attrs: {}, content: participants });
        }
    }

    const stanza = {
        tag: "message",
        attrs: { id: msgId, to: destinationJid, type: getMessageType(message), ...(additionalAttributes || {}) },
        content: binaryNodeContent
    };

    if (shouldIncludeDeviceIdentity) {
        stanza.content.push({ tag: "device-identity", attrs: {}, content: encodeSignedDeviceIdentity(conn.authState.creds.account, true) });
    }

    if (reportingToken && !(additionalNodes && additionalNodes.some((n) => n.tag === "reporting"))) {
        stanza.content.push({
            tag: "reporting",
            attrs: {},
            content: [
                {
                    tag: "reporting_token",
                    attrs: { v: "2" },
                    content: reportingToken
                }
            ]
        });
    }

    const contactTcTokenData = !isGroup && !isStatus ? await conn.authState.keys.get("tctoken", [destinationJid]) : {};
    const tcTokenBuffer = contactTcTokenData[destinationJid]?.token;
    if (tcTokenBuffer) stanza.content.push({ tag: "tctoken", attrs: {}, content: tcTokenBuffer });

    if (additionalNodes && additionalNodes.length > 0) stanza.content.push(...additionalNodes);

    await conn.sendNode(stanza);

    return msgId;
}

export default sPR;