const DEFAULT_URL = 'https://github.com/WhiskeySockets/Baileys'
const DEFAULT_PHONE = '+51999999999'

let handler = async (m, { conn, usedPrefix, command, text }) => {
    const prefix = usedPrefix || '.'

    const sendPanel = async (content) => {
        const result = await conn.sendButtons(m.chat, content, m)

        console.log('[test-interactivos]', {
            command,
            jid: m.chat,
            messageId: result?.key?.id || null,
            hasMessage: Boolean(result?.message)
        })

        return result
    }

    try {
        switch (command) {
            case 'testinteractivos':
            case 'testpanel':
                return await sendPanel({
                    title: global.wm || global.botname || 'IKAIBOT-MD By Liu',
                    subtitle: 'Laboratorio de Native Flow',
                    text:
                        'Selecciona una prueba.\n\n' +
                        'Conviene probar primero cada formato por separado.',
                    footer: 'Baileys 7 • Native Flow',
                    mentions: [m.sender],
                    buttons: [
                        {
                            name: 'quick_reply',
                            params: {
                                display_text: '📋 Probar lista',
                                id: `${prefix}testlista`
                            }
                        },
                        {
                            name: 'quick_reply',
                            params: {
                                display_text: '🔗 Probar enlace',
                                id: `${prefix}testurl`
                            }
                        },
                        {
                            name: 'quick_reply',
                            params: {
                                display_text: '📄 Probar copiar',
                                id: `${prefix}testcopy`
                            }
                        }
                    ]
                })

            case 'testlista':
                return await sendPanel({
                    title: 'Prueba de lista',
                    subtitle: 'single_select',
                    text: 'Abre la lista y selecciona una fila.',
                    footer: 'Las filas envían su ID como comando',
                    buttons: [
                        {
                            name: 'single_select',
                            params: {
                                title: 'Abrir opciones',
                                sections: [
                                    {
                                        title: 'Comandos principales',
                                        rows: [
                                            {
                                                header: 'Información',
                                                title: 'Abrir menú',
                                                description: 'Ejecuta el comando de menú del bot',
                                                id: `${prefix}menu`
                                            },
                                            {
                                                header: 'Economía',
                                                title: 'Ver perfil',
                                                description: 'Ejecuta el comando de perfil',
                                                id: `${prefix}perfil`
                                            },
                                            {
                                                header: 'Economía',
                                                title: 'Consultar saldo',
                                                description: 'Ejecuta el comando de saldo',
                                                id: `${prefix}saldo`
                                            }
                                        ]
                                    },
                                    {
                                        title: 'Juegos',
                                        rows: [
                                            {
                                                header: 'Entretenimiento',
                                                title: 'Ver juegos',
                                                description: 'Muestra los juegos disponibles',
                                                id: `${prefix}games`
                                            },
                                            {
                                                header: 'Pruebas',
                                                title: 'Volver al panel',
                                                description: 'Regresa al laboratorio interactivo',
                                                id: `${prefix}testinteractivos`
                                            }
                                        ]
                                    }
                                ]
                            }
                        }
                    ]
                })

            case 'testurl':
                return await sendPanel({
                    title: 'Prueba de enlace',
                    subtitle: 'cta_url',
                    text: 'Pulsa el botón para abrir una página externa.',
                    footer: 'El enlace se abre fuera del chat',
                    buttons: [
                        {
                            name: 'cta_url',
                            params: {
                                display_text: '🌐 Abrir Baileys',
                                url: DEFAULT_URL,
                                merchant_url: DEFAULT_URL
                            }
                        },
                        {
                            name: 'quick_reply',
                            params: {
                                display_text: '⬅️ Volver',
                                id: `${prefix}testinteractivos`
                            }
                        }
                    ]
                })

            case 'testcopy':
                return await sendPanel({
                    title: 'Prueba de copiado',
                    subtitle: 'cta_copy',
                    text: 'Pulsa el botón para copiar el código de ejemplo.',
                    footer: 'Código: IKAI-NATIVE-FLOW-2026',
                    buttons: [
                        {
                            name: 'cta_copy',
                            params: {
                                display_text: '📄 Copiar código',
                                copy_code: 'IKAI-NATIVE-FLOW-2026'
                            }
                        },
                        {
                            name: 'quick_reply',
                            params: {
                                display_text: '⬅️ Volver',
                                id: `${prefix}testinteractivos`
                            }
                        }
                    ]
                })

            case 'testcall':
                return await sendPanel({
                    title: 'Prueba de llamada',
                    subtitle: 'cta_call',
                    text:
                        'Este botón intentará abrir el marcador.\n\n' +
                        'Cambia DEFAULT_PHONE en el plugin por el número real.',
                    footer: 'Formato internacional con +',
                    buttons: [
                        {
                            name: 'cta_call',
                            params: {
                                display_text: '📞 Abrir marcador',
                                phone_number: DEFAULT_PHONE
                            }
                        },
                        {
                            name: 'quick_reply',
                            params: {
                                display_text: '⬅️ Volver',
                                id: `${prefix}testinteractivos`
                            }
                        }
                    ]
                })

            case 'testmixto':
                return await sendPanel({
                    title: 'Panel mixto',
                    subtitle: 'Quick reply + URL + copiar + lista',
                    text:
                        'Esta prueba combina varios tipos.\n' +
                        'Úsala después de confirmar que funcionan por separado.',
                    footer: 'Algunos clientes limitan ciertas combinaciones',
                    buttons: [
                        {
                            name: 'quick_reply',
                            params: {
                                display_text: '📋 Menú',
                                id: `${prefix}menu`
                            }
                        },
                        {
                            name: 'cta_url',
                            params: {
                                display_text: '🌐 Abrir web',
                                url: DEFAULT_URL,
                                merchant_url: DEFAULT_URL
                            }
                        },
                        {
                            name: 'cta_copy',
                            params: {
                                display_text: '📄 Copiar',
                                copy_code: 'MIXTO-2026'
                            }
                        },
                        {
                            name: 'single_select',
                            params: {
                                title: 'Más opciones',
                                sections: [
                                    {
                                        title: 'Pruebas',
                                        rows: [
                                            {
                                                title: 'Probar llamada',
                                                description: 'Abre la prueba cta_call',
                                                id: `${prefix}testcall`
                                            },
                                            {
                                                title: 'Probar lista',
                                                description: 'Abre la prueba single_select',
                                                id: `${prefix}testlista`
                                            }
                                        ]
                                    }
                                ]
                            }
                        }
                    ]
                })

            case 'testimagen': {
                const imageUrl = String(text || '').trim()

                if (!/^https?:\/\//i.test(imageUrl)) {
                    return m.reply(
                        `Usa:\n${prefix}testimagen https://sitio.com/imagen.jpg`
                    )
                }

                return await sendPanel({
                    title: 'Prueba con imagen',
                    subtitle: 'Native Flow con encabezado multimedia',
                    text: 'El panel debe mostrar una imagen y un botón.',
                    footer: 'La URL debe apuntar directamente a una imagen',
                    image: { url: imageUrl },
                    buttons: [
                        {
                            name: 'quick_reply',
                            params: {
                                display_text: '✅ Confirmar',
                                id: `${prefix}testinteractivos`
                            }
                        }
                    ]
                })
            }

            default:
                return m.reply(
                    [
                        'Pruebas disponibles:',
                        `${prefix}testinteractivos`,
                        `${prefix}testlista`,
                        `${prefix}testurl`,
                        `${prefix}testcopy`,
                        `${prefix}testcall`,
                        `${prefix}testmixto`,
                        `${prefix}testimagen <URL>`
                    ].join('\n')
                )
        }
    } catch (error) {
        console.error('[test-interactivos] Error:', error)

        return m.reply(
            `No se pudo enviar la prueba *${command}*:\n` +
            `${error?.message || error}`
        )
    }
}

handler.help = [
    'testinteractivos',
    'testlista',
    'testurl',
    'testcopy',
    'testcall',
    'testmixto',
    'testimagen <url>'
]

handler.tags = ['owner']

handler.command = [
    'testinteractivos',
    'testpanel',
    'testlista',
    'testurl',
    'testcopy',
    'testcall',
    'testmixto',
    'testimagen'
]

handler.owner = true

export default handler
