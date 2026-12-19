import { defineConfig } from 'vite';

export default defineConfig(({ isSsrBuild }) => ({
  build: { copyPublicDir: !isSsrBuild },
  plugins: [{
    // Em desenvolvimento, a partida roda junto com a página, na mesma porta.
    name: 'sala',
    async configureServer(server) {
      if (process.env.VITEST || !server.httpServer) return;
      const { attach, fromEnv } = await server.ssrLoadModule('/server/attach.ts') as typeof import('./server/attach');
      const http = server.httpServer as import('node:http').Server, game = attach(http, { ...fromEnv(), dev: true }); http.on('close', () => game.close());
      server.middlewares.use('/estado', (_req, res) => { res.setHeader('content-type', 'application/json'); res.end(game.status()); });
    },
  }],
}));
