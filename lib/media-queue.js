/**
 * Sistema de Cola Multicarril para envío de medios y texto.
 * Optimizado para mitigar errores 429 (Rate Overlimit) de WhatsApp en bots de alta concurrencia.
 * 
 * @module media-queue
 */

/**
 * Retraso basado en promesas.
 * @param {number} ms Milisegundos a esperar
 * @returns {Promise<void>}
 */
import { isBoom } from '@hapi/boom';
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Extrae el código de estado HTTP de los objetos de error de Baileys.
 * @param {Error|any} error 
 * @returns {number|undefined}
 */
function getErrorCode(error) {
    if (!error) return undefined;
    const candidates = [
        error?.data,
        error?.statusCode,
        error?.output?.statusCode,
        error?.output?.payload?.statusCode,
        error?.cause?.statusCode,
        error?.cause?.code
    ];
    for (const value of candidates) {
        const code = Number(value);
        if (Number.isFinite(code)) return code;
    }
    return undefined;
}

/**
 * Determina si el error es un rate-overlimit (429).
 * @param {Error|any} error 
 * @returns {boolean}
 */
export function isRateOverlimitError(error) {
    if (!error) return false;
    
    let code;
    if (isBoom(error)) {
        code = error.output?.statusCode;
    } else {
        code = getErrorCode(error);
    }

    const message = String(
        error?.message ||
        error?.output?.payload?.message ||
        error?.cause?.message ||
        error ||
        ''
    ).toLowerCase();

    return (
        code === 429 ||
        message.includes('rate-overlimit') ||
        message.includes('too many requests')
    );
}

/**
 * Determina si el error es reintentable (429 o transitorio de red).
 * @param {Error|any} error 
 * @returns {boolean}
 */
function isRetryableError(error) {
    if (isRateOverlimitError(error)) return true;
    
    const msg = (error?.message || '').toLowerCase();
    const code = error?.code || getErrorCode(error);
    
    const networkCodes = ['ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', 'ENETUNREACH'];
    const networkStrings = [
        'upload failed', 
        'failed on all hosts', 
        'media upload', 
        'connection reset', 
        'socket hang up', 
        'timed out'
    ];

    if (networkCodes.includes(code)) return true;
    for (const str of networkStrings) {
        if (msg.includes(str)) return true;
    }

    return false;
}

/**
 * Clasifica el JID para determinar el carril adecuado.
 * @param {string} jid El JID del destinatario
 * @returns {'private' | 'group' | 'broadcast'}
 */
export function classifyJid(jid) {
    if (!jid) return 'group';
    if (jid.endsWith('@s.whatsapp.net')) return 'private';
    if (jid.endsWith('@g.us')) return 'group';
    if (jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) return 'broadcast';
    return 'group'; // Default seguro
}

/**
 * Determina si el contenido tiene carga multimedia.
 * @param {any} content El objeto de contenido del mensaje
 * @returns {boolean}
 */
export function hasMediaPayload(content) {
    if (!content) return false;
    const mediaKeys = ['image', 'video', 'audio', 'audioFooter', 'document', 'sticker'];
    for (const key of mediaKeys) {
        if (content[key] !== undefined && content[key] !== null) {
            return true;
        }
    }
    return false;
}

/**
 * Semáforo asíncrono para limitar operaciones globales concurrentes.
 */
class Semaphore {
    /**
     * @param {number} max Máximo de slots concurrentes
     */
    constructor(max) {
        this.max = max;
        this.activeCount = 0;
        this.waiters = [];
    }

    /**
     * Adquiere un slot del semáforo.
     * @returns {Promise<void>}
     */
    acquire() {
        if (this.activeCount < this.max) {
            this.activeCount++;
            return Promise.resolve();
        }
        return new Promise(resolve => this.waiters.push(resolve));
    }

    /**
     * Libera un slot y despierta al siguiente en espera si lo hay.
     */
    release() {
        this.activeCount--;
        if (this.waiters.length > 0) {
            this.activeCount++;
            const resolve = this.waiters.shift();
            resolve();
        }
    }

    get pending() {
        return this.waiters.length;
    }

    get active() {
        return this.activeCount;
    }
}

/**
 * Cola de carril individual que gestiona la ejecución en serie con concurrencia limitada y separación temporal (minGap).
 */
class LaneQueue {
    /**
     * @param {Object} config
     * @param {string} config.name
     * @param {number} config.concurrency
     * @param {number} config.minGapMs
     */
    constructor({ name, concurrency, minGapMs }) {
        this.name = name;
        this.concurrency = concurrency;
        this.minGapMs = minGapMs;
        
        this._workers = 0;
        this._queue = [];
        this._lastRunAt = 0;
        this._isPaused = false;
        this._pauseTimer = null;
    }

    /**
     * Encola una tarea.
     * @param {Function} taskFn Función que devuelve una promesa
     * @returns {Promise<any>}
     */
    enqueue(taskFn) {
        return new Promise((resolve, reject) => {
            this._queue.push({ taskFn, resolve, reject });
            this._drain();
        });
    }

    /**
     * Procesa la cola.
     */
    async _drain() {
        if (this._isPaused) return;
        
        while (this._queue.length > 0 && this._workers < this.concurrency) {
            if (this._isPaused) break;
            
            const item = this._queue.shift();
            this._workers++;
            
            this._runTask(item).finally(() => {
                this._workers--;
                this._drain();
            });
        }
    }

    /**
     * Ejecuta una tarea individual con cumplimiento de minGap.
     * @param {Object} item 
     */
    async _runTask(item) {
        try {
            const now = Date.now();
            const timeSinceLastRun = now - this._lastRunAt;
            
            if (timeSinceLastRun < this.minGapMs) {
                const waitTime = this.minGapMs - timeSinceLastRun;
                await sleep(waitTime);
            }
            
            this._lastRunAt = Date.now();
            const result = await item.taskFn();
            item.resolve(result);
        } catch (error) {
            item.reject(error);
        } finally {
            // GC cleanup
            item.taskFn = null;
            item.resolve = null;
            item.reject = null;
            Object.keys(item).forEach(k => delete item[k]);
        }
    }

    get pending() {
        return this._queue.length;
    }

    get active() {
        return this._workers;
    }

    /**
     * Vacía la cola cancelando todo lo pendiente (útil en connection close).
     */
    flush() {
        while (this._queue.length > 0) {
            const item = this._queue.shift();
            if (item.reject) item.reject(new Error('SOCKET_CLOSED: Cola purgada por desconexión de Baileys'));
        }
    }

    /**
     * Pausa el procesamiento.
     */
    pause() {
        this._isPaused = true;
        if (this._pauseTimer) {
            clearTimeout(this._pauseTimer);
            this._pauseTimer = null;
        }
    }

    /**
     * Reanuda el procesamiento.
     */
    resume() {
        this._isPaused = false;
        this._drain();
    }

    /**
     * Pausa el carril temporalmente y reanuda después de un tiempo.
     * @param {number} ms Tiempo en milisegundos
     */
    pauseFor(ms) {
        this.pause();
        this._pauseTimer = setTimeout(() => this.resume(), ms);
    }
}

// Semáforo global para uploads de medios pesados (videos, imágenes, audios, documentos)
// Aumentado a 40 slots para aprovechar la RAM y núcleos del servidor.
const PROCESS_MEDIA_SEMAPHORE = new Semaphore(40);

/**
 * Gestor principal de la cola. Organiza los carriles y maneja la lógica de reintento.
 */
export class MediaQueueManager {
    constructor() {
        this.lanes = {
            // Alta concurrencia para texto y grupos para que los subbots no ralenticen al bot principal
            private: new LaneQueue({ name: 'private', concurrency: 4, minGapMs: 600 }),
            text: new LaneQueue({ name: 'text', concurrency: 12, minGapMs: 150 }),
            group: new LaneQueue({ name: 'group', concurrency: 8, minGapMs: 300 }),
            broadcast: new LaneQueue({ name: 'broadcast', concurrency: 2, minGapMs: 2500 }),
        };
        
        this.globalSemaphore = PROCESS_MEDIA_SEMAPHORE;
        this.blockedUntil = 0;
        
        this.totalProcessed = 0;
        this.totalErrors = 0;
        this.totalRateLimited = 0;
    }

    /**
     * Encola una tarea con lógica de reintentos y backoff.
     * @param {string} jid 
     * @param {Function} taskFn 
     * @param {Object} options 
     */
    async enqueue(jid, taskFn, options = {}) {
        const {
            label = 'media',
            maxRetries = 2,
            rateBackoffMs = [8000, 20000, 60000],
            transientBackoffMs = [2000, 5000, 12000],
            isTextMessage = false
        } = options;

        const laneName = isTextMessage ? 'text' : classifyJid(jid);
        const lane = this.lanes[laneName];
        // Solo las subidas de multimedia pesadas requieren el semáforo global de proceso
        const needsMediaSemaphore = !isTextMessage;

        return lane.enqueue(async () => {
            // Esperar el cooldown global si está activo
            while (this.blockedUntil > Date.now()) {
                const wait = this.blockedUntil - Date.now();
                await sleep(wait);
            }

            if (needsMediaSemaphore) {
                await this.globalSemaphore.acquire();
            }
            let attempt = 0;

            try {
                while (true) {
                    try {
                        // Timeout de 120s para multimedia pesada (video/audio/documentos grandes)
                        // para evitar reintentos innecesarios que triplicarían el tiempo total.
                        // Texto mantiene 25s.
                        const TASK_TIMEOUT_MS = isTextMessage ? 25_000 : 120_000;
                        const result = await Promise.race([
                            taskFn(),
                            new Promise((_, rej) => setTimeout(
                                () => rej(new Error(`[media-queue] Timeout: tarea '${label}' excedió ${TASK_TIMEOUT_MS / 1000}s`)),
                                TASK_TIMEOUT_MS
                            ))
                        ]);
                        this.totalProcessed++;
                        return result;
                    } catch (error) {
                        if (!isRetryableError(error) || attempt >= maxRetries) {
                            throw error;
                        }

                        const isRateLimit = isRateOverlimitError(error);
                        if (isRateLimit) {
                            this.totalRateLimited++;
                            const backoffArray = rateBackoffMs;
                            const baseBackoff = backoffArray[Math.min(attempt, backoffArray.length - 1)];
                            const jitter = Math.floor(Math.random() * 1500);
                            const totalWait = baseBackoff + jitter;

                            console.warn(`[media-queue] [${laneName}] Rate limit en ${label}. Esperando ${totalWait}ms (${attempt + 1}/${maxRetries})`);
                            
                            this.blockedUntil = Date.now() + totalWait;
                            
                            // Pausar solo el carril afectado para no congelar otros tipos de mensajes
                            lane.pauseFor(totalWait);
                            
                            if (needsMediaSemaphore) this.globalSemaphore.release();
                            await sleep(totalWait);
                            if (needsMediaSemaphore) await this.globalSemaphore.acquire();
                        } else {
                            // Error transitorio
                            const backoffArray = transientBackoffMs;
                            const baseBackoff = backoffArray[Math.min(attempt, backoffArray.length - 1)];
                            const jitter = Math.floor(Math.random() * 1000);
                            const totalWait = baseBackoff + jitter;
                            
                            console.warn(`[media-queue] [${laneName}] Error transitorio en ${label}. Esperando ${totalWait}ms (${attempt + 1}/${maxRetries}). Error: ${error.message}`);
                            
                            if (needsMediaSemaphore) this.globalSemaphore.release();
                            await sleep(totalWait);
                            if (needsMediaSemaphore) await this.globalSemaphore.acquire();
                        }

                        attempt++;
                    }
                }
            } catch (finalError) {
                this.totalErrors++;
                throw finalError;
            } finally {
                if (needsMediaSemaphore) {
                    this.globalSemaphore.release();
                }
            }
        });
    }

    /**
     * Vacía todas las colas de la instancia, ideal al cerrar socket.
     */
    flush() {
        for (const lane of Object.values(this.lanes)) {
            lane.flush();
        }
    }

    /**
     * Obtiene estadísticas de rendimiento de la cola.
     */
    getStats() {
        const lanesStats = {};
        for (const [name, lane] of Object.entries(this.lanes)) {
            lanesStats[name] = {
                pending: lane.pending,
                active: lane.active,
                paused: lane._isPaused
            };
        }

        return {
            lanes: lanesStats,
            semaphore: {
                active: this.globalSemaphore.active,
                pending: this.globalSemaphore.pending
            },
            counters: {
                totalProcessed: this.totalProcessed,
                totalErrors: this.totalErrors,
                totalRateLimited: this.totalRateLimited
            },
            blockedUntil: this.blockedUntil > Date.now() ? this.blockedUntil : 0
        };
    }
}

/** Cache global de manejadores por socket */
const managers = new WeakMap();

/**
 * Obtiene o crea el manager para un socket determinado.
 * @param {any} conn El socket de Baileys
 * @returns {MediaQueueManager}
 */
export function getManagerForSocket(conn) {
    if (!managers.has(conn)) {
        managers.set(conn, new MediaQueueManager());
    }
    return managers.get(conn);
}

/**
 * API pública para encolar envíos multimedia.
 * @param {any} conn Socket
 * @param {string} jid Destinatario
 * @param {Function} taskFn Tarea
 * @param {Object} options Opciones
 */
export function enqueueMediaUpload(conn, jid, taskFn, options = {}) {
    const manager = getManagerForSocket(conn);
    return manager.enqueue(jid, taskFn, { ...options, isTextMessage: false });
}

/**
 * API pública para encolar envíos de texto.
 * @param {any} conn Socket
 * @param {string} jid Destinatario
 * @param {Function} taskFn Tarea
 * @param {Object} options Opciones
 */
export function enqueueTextSend(conn, jid, taskFn, options = {}) {
    const manager = getManagerForSocket(conn);
    return manager.enqueue(jid, taskFn, { ...options, isTextMessage: true });
}
