import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config';
import { createGameServer } from './gameServer';
import { staticHandler } from './static';

const here = dirname(fileURLToPath(import.meta.url));
// Works from both src/ (tsx) and dist/ (built): client/dist sits two levels up.
const clientDist = process.env.CLIENT_DIST ?? resolve(here, '../../client/dist');

const http = createServer(staticHandler(clientDist));
createGameServer(http, { corsOrigin: config.corsOrigin });

http.listen(config.port, () => {
  console.log(`[server] listening on http://localhost:${config.port}`);
});
