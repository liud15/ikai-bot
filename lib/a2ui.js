import crypto from 'crypto';

/**
 * Verifica que Protobuf (`protococktail@3` / Baileys >=7.2.0) soporte `bloksWidget` (Tag 8)
 * y marca el descriptor de forma idempotente para callers legados.
 *
 * @param {object} proto - Objeto proto de baileys
 */
export function patchBaileysForBloksWidget(proto) {
    const IM = proto?.Message?.InteractiveMessage;
    if (!IM || IM._hasBloksWidgetPatch) return;

    IM._hasBloksWidgetPatch = true;
}

/**
 * Constructor de interfaces declarativas A2UI (v0.9 basic catalog).
 * Meta Bloks interpreta este árbol plano de componentes y los dibuja nativamente en WhatsApp.
 */
export class A2UIBuilder {
    constructor({
        catalogId = 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json',
        version = 'v0.9'
    } = {}) {
        this.version = version;
        this.catalogId = catalogId;
        this.components = [];
        this.rootChildren = [];
    }

    /**
     * Agrega un contenedor vertical (Column).
     */
    column(id, children, { align = 'center', justify = 'start' } = {}) {
        this.components.push({
            id,
            component: 'Column',
            align,
            justify,
            children: Array.isArray(children) ? children : [children]
        });
        return this;
    }

    /**
     * Agrega una tarjeta contenedora (Card).
     */
    card(id, child) {
        this.components.push({
            id,
            component: 'Card',
            child
        });
        return this;
    }

    /**
     * Agrega un bloque de texto con variantes (h1, h2, body, caption).
     */
    text(id, text, variant = 'body') {
        this.components.push({
            id,
            component: 'Text',
            text: String(text || ''),
            variant
        });
        return this;
    }

    /**
     * Agrega una imagen (avatar, icon, etc.).
     */
    image(id, url, { variant = 'icon', fit = 'cover' } = {}) {
        this.components.push({
            id,
            component: 'Image',
            url: String(url || ''),
            variant,
            fit
        });
        return this;
    }

    /**
     * Agrega un divisor de sección horizontal o vertical.
     */
    divider(id, axis = 'horizontal') {
        this.components.push({
            id,
            component: 'Divider',
            axis
        });
        return this;
    }

    /**
     * Agrega un botón con acción nativa (ej. openUrl).
     */
    button(id, buttonTextId, url, variant = 'primary') {
        this.components.push({
            id,
            component: 'Button',
            variant,
            child: buttonTextId,
            action: {
                call: 'openUrl',
                args: { url: String(url || '') }
            }
        });
        return this;
    }

    /**
     * Define los IDs de los componentes principales que estarán dentro del root Column.
     */
    root(childrenIds) {
        this.rootChildren = Array.isArray(childrenIds) ? childrenIds : [childrenIds];
        return this;
    }

    /**
     * Compila y genera el objeto `bloksWidget` listo para ser transmitido en un InteractiveMessage.
     */
    build({ uuid = crypto.randomUUID(), surfaceId = null } = {}) {
        if (!this.rootChildren.length) {
            throw new Error('A2UIBuilder: Debes definir al menos un elemento en root([...ids]) antes de llamar a build().');
        }

        const sid = surfaceId || `starcore-widget=${uuid}`;
        const rootComponent = {
            id: 'root',
            component: 'Column',
            align: 'center',
            justify: 'start',
            children: this.rootChildren
        };

        const data = JSON.stringify({
            version: this.version,
            createSurface: {
                surfaceId: sid,
                catalogId: this.catalogId,
                sendDataModel: true,
                components: [rootComponent, ...this.components]
            }
        });

        return {
            uuid,
            data,
            type: 'im_a2ui'
        };
    }
}
