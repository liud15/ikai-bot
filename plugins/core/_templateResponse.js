// ═════════════════════════════════════════════════════════════════════════════
// RESPUESTAS INTERACTIVAS — Compatible con Baileys 7.0.0-rc14
//
// Este plugin ya no crea un mensaje sintético con generateWAMessage().
// Solo extrae el ID seleccionado y lo coloca en m.text para que handler.js
// lo procese en la misma ejecución.
// ═════════════════════════════════════════════════════════════════════════════

function parseNativeFlowParams(paramsJson) {
    if (!paramsJson) return {}

    if (typeof paramsJson === 'object') {
        return paramsJson
    }

    try {
        const parsed = JSON.parse(paramsJson)
        return parsed && typeof parsed === 'object'
            ? parsed
            : {}
    } catch (error) {
        console.warn(
            '[_templateResponse] paramsJson inválido:',
            error?.message || error
        )
        return {}
    }
}

function extractInteractiveResponse(message = {}) {
    const buttonsResponse =
        message?.buttonsResponseMessage

    if (buttonsResponse) {
        return {
            id:
                buttonsResponse.selectedButtonId ||
                '',
            text:
                buttonsResponse.selectedDisplayText ||
                ''
        }
    }

    const templateResponse =
        message?.templateButtonReplyMessage

    if (templateResponse) {
        return {
            id:
                templateResponse.selectedId ||
                '',
            text:
                templateResponse.selectedDisplayText ||
                ''
        }
    }

    const listResponse =
        message?.listResponseMessage

    if (listResponse) {
        return {
            id:
                listResponse.singleSelectReply
                    ?.selectedRowId ||
                '',
            text:
                listResponse.title ||
                listResponse.description ||
                ''
        }
    }

    const interactiveResponse =
        message?.interactiveResponseMessage

    if (interactiveResponse) {
        const params = parseNativeFlowParams(
            interactiveResponse
                ?.nativeFlowResponseMessage
                ?.paramsJson
        )

        return {
            id: String(
                params.id ||
                params.row_id ||
                params.rowId ||
                params.selected_id ||
                params.selectedId ||
                params.selected_row_id ||
                params.selectedRowId ||
                params.button_id ||
                params.buttonId ||
                params.command ||
                ''
            ).trim(),
            text: String(
                params.display_text ||
                params.displayText ||
                interactiveResponse?.body?.text ||
                ''
            ).trim()
        }
    }

    return {
        id: '',
        text: ''
    }
}

export async function all(m) {
    if (!m || m.isBaileys) return

    const message =
        m.message ||
        {}

    const isInteractiveResponse = Boolean(
        message.buttonsResponseMessage ||
        message.templateButtonReplyMessage ||
        message.listResponseMessage ||
        message.interactiveResponseMessage
    )

    if (!isInteractiveResponse) return

    const response =
        extractInteractiveResponse(message)

    const commandText =
        String(
            response.id ||
            response.text ||
            ''
        ).trim()

    if (!commandText) {
        console.warn(
            '[_templateResponse] Respuesta interactiva sin ID:',
            {
                mtype: m.mtype,
                messageId: m.id || m.key?.id,
                chat: m.chat
            }
        )
        return
    }

    /*
     * smsg() define m.text mediante getter/setter.
     * Al asignar aquí, handler.js continuará y reconocerá el ID como comando.
     *
     * Ejemplo:
     *   paramsJson: {"id":"#menu6"}
     *   m.text: "#menu6"
     */
    m.text = commandText
    m.isInteractiveResponse = true
}
