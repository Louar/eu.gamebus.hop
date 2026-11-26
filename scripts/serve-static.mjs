import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const root = resolve('build');
const mount = `${process.env.BASE_PATH ?? ''}/`;
const mime = {
	'.html': 'text/html',
	'.css': 'text/css',
	'.js': 'text/javascript',
	'.svg': 'image/svg+xml',
	'.jpg': 'image/jpeg',
	'.webp': 'image/webp',
	'.png': 'image/png',
	'.woff2': 'font/woff2',
	'.json': 'application/json'
};

createServer(async (req, res) => {
	try {
		if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
		const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
		if (!path.startsWith(mount)) return res.writeHead(404).end();
		const file = resolve(
			root,
			path.slice(mount.length),
			...(path.endsWith('/') ? ['index.html'] : [])
		);
		if (!file.startsWith(root + sep) || !(await stat(file)).isFile())
			return res.writeHead(404).end();
		res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
		if (req.method === 'HEAD') return res.end();
		createReadStream(file)
			.on('error', () => res.destroy())
			.pipe(res);
	} catch {
		res.writeHead(404).end();
	}
}).listen(Number(process.env.PORT ?? 4173), '127.0.0.1');
