// Os prazos da sessão, sem dependência do servidor: o navegador também os usa (aviso antes do fim).
export const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;
// "Lembrar neste celular", só na conta da família: sem o limite de uso, até vencer.
export const SESSION_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 2 * 60 * 60 * 1000;
export const SESSION_TOUCH_MS = 5 * 60 * 1000;
export const SESSION_WARN_MS = 5 * 60 * 1000;
