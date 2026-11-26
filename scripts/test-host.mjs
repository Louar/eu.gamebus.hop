import { createServer } from 'node:http';

// A real second origin preserves the browser's normal iframe permission policies.
createServer((_, res) => {
	res.writeHead(200, { 'Content-Type': 'text/html' });
	res.end('<!doctype html><title>GameBus fixture</title>');
}).listen(4280, '127.0.0.1');
