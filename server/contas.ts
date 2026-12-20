import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Estatisticas } from '../src/net/conta';

/** O que a sala avisa. Ela não sabe que existe banco. */
export interface Placar { nome(conta: number, nome: string): void; kill(conta: number, bot: boolean): void; morte(conta: number): void; tempo(conta: number, segundos: number): void; saiu(): void }

const zero = (): Estatisticas => ({ kills: 0, bots: 0, mortes: 0, segundos: 0 });
const resumo = (chave: string) => createHash('sha256').update(chave).digest('hex');
/** Quanto tempo a pessoa continua reconhecida sem entrar de novo. */
export const DIAS = 180;

/**
 * Contas e estatísticas, num arquivo só. A partida soma na memória e grava de tempos em tempos.
 * Do Google fica guardado só o número da conta: nem email, nem nome, nem foto.
 */
export class Contas implements Placar {
  private db: DatabaseSync; private novas = new Map<number, Estatisticas>(); private relogios: NodeJS.Timeout[] = [];
  constructor(private arquivo: string) {
    const memoria = arquivo === ':memory:'; if (!memoria) mkdirSync(dirname(arquivo), { recursive: true });
    this.db = new DatabaseSync(arquivo);
    // Num deploy, o servidor velho e o novo podem abrir o arquivo juntos por um instante: espera em vez de falhar.
    this.db.exec(`PRAGMA busy_timeout = 4000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS conta (id INTEGER PRIMARY KEY AUTOINCREMENT, google TEXT NOT NULL UNIQUE, nome TEXT NOT NULL DEFAULT '', criada INTEGER NOT NULL,
        kills INTEGER NOT NULL DEFAULT 0, bots INTEGER NOT NULL DEFAULT 0, mortes INTEGER NOT NULL DEFAULT 0, segundos REAL NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS sessao (chave TEXT PRIMARY KEY, conta INTEGER NOT NULL REFERENCES conta(id) ON DELETE CASCADE, ate INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessao_conta ON sessao (conta);`);
    this.db.prepare('DELETE FROM sessao WHERE ate < ?').run(Date.now());
    this.db.exec('PRAGMA busy_timeout = 50'); // com a partida rodando, melhor tentar de novo depois do que travar todo mundo
    if (!memoria) { this.copia(); this.relogios = [setInterval(() => this.grava(), 15e3), setInterval(() => this.copia(), 24 * 3600e3)]; for (const r of this.relogios) r.unref(); }
  }

  /** Entra com o número da conta Google e devolve a chave que fica no navegador. O banco só guarda o resumo dela. */
  entra(google: string) {
    this.db.prepare('INSERT INTO conta (google, criada) VALUES (?, ?) ON CONFLICT (google) DO NOTHING').run(google, Date.now());
    const conta = (this.db.prepare('SELECT id FROM conta WHERE google = ?').get(google) as { id: number }).id, chave = randomBytes(32).toString('hex');
    this.db.prepare('INSERT INTO sessao VALUES (?, ?, ?)').run(resumo(chave), conta, Date.now() + DIAS * 864e5); return { conta, chave };
  }
  quem(chave: string): number {
    if (!chave) return 0; try { return (this.db.prepare('SELECT conta FROM sessao WHERE chave = ? AND ate > ?').get(resumo(chave), Date.now()) as { conta: number } | undefined)?.conta ?? 0; } catch (e) { this.falha(e); return 0; }
  }
  sai(chave: string) { this.db.prepare('DELETE FROM sessao WHERE chave = ?').run(resumo(chave)); }
  apaga(conta: number) { this.novas.delete(conta); this.db.prepare('DELETE FROM conta WHERE id = ?').run(conta); }
  estatisticas(conta: number): Estatisticas {
    const s = { ...zero(), ...this.db.prepare('SELECT kills, bots, mortes, segundos FROM conta WHERE id = ?').get(conta) as object }, n = this.novas.get(conta) ?? zero();
    return { kills: s.kills + n.kills, bots: s.bots + n.bots, mortes: s.mortes + n.mortes, segundos: Math.floor(s.segundos + n.segundos) };
  }

  private de(conta: number) { let n = this.novas.get(conta); if (!n) this.novas.set(conta, (n = zero())); return n; }
  kill(conta: number, bot: boolean) { this.de(conta)[bot ? 'bots' : 'kills']++; }
  morte(conta: number) { this.de(conta).mortes++; }
  tempo(conta: number, segundos: number) { this.de(conta).segundos += segundos; }
  nome(conta: number, nome: string) { try { this.db.prepare('UPDATE conta SET nome = ? WHERE id = ?').run(nome, conta); } catch (e) { this.falha(e); } }
  saiu() { this.grava(); }

  /** Soma no banco o que a partida juntou. Se falhar, fica na memória para a próxima. Nunca derruba o jogo. */
  grava() {
    if (!this.novas.size) return;
    try {
      this.db.exec('BEGIN IMMEDIATE'); const soma = this.db.prepare('UPDATE conta SET kills = kills + ?, bots = bots + ?, mortes = mortes + ?, segundos = segundos + ? WHERE id = ?');
      for (const [id, n] of this.novas) soma.run(n.kills, n.bots, n.mortes, n.segundos, id); this.db.exec('COMMIT'); this.novas.clear();
    } catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* não chegou a começar */ } this.falha(e); }
  }
  /** Cópia inteira e segura do banco, ao lado dele. Copiar o arquivo em uso direto pode sair corrompido. */
  copia() {
    const nova = `${this.arquivo}.nova`;
    try { this.grava(); rmSync(nova, { force: true }); this.db.prepare('VACUUM INTO ?').run(nova); renameSync(nova, `${this.arquivo}.copia`); } catch (e) { this.falha(e); }
  }
  private falha(e: unknown) { console.error('Banco das estatísticas:', e instanceof Error ? e.message : e); }
  fecha() { for (const r of this.relogios) clearInterval(r); this.db.exec('PRAGMA busy_timeout = 1000'); this.grava(); this.db.close(); }
}
