/** O que o menu e o servidor dizem um ao outro sobre a conta. */
export interface Estatisticas { /** Derrubadas de gente. */ kills: number; /** Derrubadas de bot. */ bots: number; mortes: number; segundos: number }
/** Sem `google`, o servidor não tem login configurado e o menu não mostra nada. */
export interface RespostaConta { google: string | null; eu: Estatisticas | null }
export const CONTA = '/conta';
