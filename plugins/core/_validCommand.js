function isValidPluginCommand(command, plugins) {
  for (const plugin of Object.values(plugins || {})) {
    if (!plugin || plugin.disabled || !plugin.command) continue;
    const rules = Array.isArray(plugin.command) ? plugin.command : [plugin.command];
    const matched = rules.some((rule) =>
      rule instanceof RegExp ? rule.test(command) : rule === command
    );
    if (matched) return true;
  }
  return false;
}

export async function before(m, { isAdmin, isOwner, isROwner, claimGroupAction } = {}) {
  if (!m?.text || !global.prefix?.test(m.text)) {
    return;
  }

  const execMatch = global.prefix.exec(m.text);
  const usedPrefix = execMatch?.[0] || '';
  if (!usedPrefix) return;

  const afterPrefix = m.text.slice(usedPrefix.length).trim();

  // 🔇 Ignorar silenciosamente si no hay un comando real tras el prefijo
  // Esto cubre casos como: "....", "##", "...   ", "### hola" sin comando válido
  if (!afterPrefix || !/[a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ]/.test(afterPrefix.split(' ')[0])) {
    return;
  }

  const command = afterPrefix.split(' ')[0].toLowerCase();
  const chat = global.db?.data?.chats?.[m.chat];
  const isGlobalBotOff = Boolean(global.db?.data?.settings?.['__global__']?.botOff);
  const isMutedForChat = Boolean(chat?.isBanned || (m.isGroup && isGlobalBotOff));

  // Si el bot está desactivado en este grupo o en todos los grupos:
  // silencio absoluto (no enviar aviso de "desactivado" ni reaccionar con ❓).
  if (isMutedForChat) {
    return;
  }

  if (["bot", "unbanchat", "banchat", "banchatall", "unbanchatall"].includes(command)) {
    return;
  }

  if (isValidPluginCommand(command, global.plugins)) {
    if (m.isGroup && claimGroupAction && !(await claimGroupAction({ scope: 'validcmd-count', waitForPrimary: false }))) {
      return;
    }
    const user = global.db?.data?.users?.[m.sender];
    if (user) {
      if (!user.commands) user.commands = 0;
      user.commands += 1;
    }
  } else if (!global.opts?.['self']) {
    if (m.isGroup && claimGroupAction && !(await claimGroupAction({ scope: 'validcmd-invalid' }))) {
      return;
    }
    // ❓ Reaccionar con signo de interrogación en vez de enviar mensaje de texto
    try {
      await m.react('❓');
    } catch (_) {}
  }
}
