// Real generated rosters, official initial budget forecast and annual constructor.
import { createServer } from 'vite';
import { writeFile } from 'node:fs/promises';
const out = process.argv[2]; if (!out) throw Error('fixture output path required');
const server = await createServer({configFile:false,cacheDir:'/tmp/phase1e-vite-cache',server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try {
  const { initialWorld } = await server.ssrLoadModule('/scripts/annual-played/path.js');
  const world = { ...initialWorld(20261129), myId: 1 };
  await writeFile(out, JSON.stringify(world));
} finally { await server.close(); }
