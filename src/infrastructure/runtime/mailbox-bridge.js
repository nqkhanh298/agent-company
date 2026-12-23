import { createServer, createConnection } from 'node:net';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const bridgeScript = fileURLToPath(new URL('./mailbox-mcp.js', import.meta.url));
const MAX_REQUEST_BYTES = 32_768;

export async function openMailboxBridge(communication) {
  const id = randomUUID();
  const token = randomUUID();
  const address =
    process.platform === 'win32'
      ? '\\\\.\\pipe\\agent-company-' + id
      : join(tmpdir(), 'ac-' + id + '.sock');
  const sockets = new Set();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.setEncoding('utf8');
    socket.on('error', () => {});
    socket.on('close', () => sockets.delete(socket));
    let data = '';
    let received = false;
    socket.on('data', async (chunk) => {
      if (received) return;
      data += chunk;
      if (Buffer.byteLength(data) > MAX_REQUEST_BYTES) return socket.destroy();
      if (!data.includes('\n')) return;
      received = true;
      try {
        const request = JSON.parse(data.slice(0, data.indexOf('\n')));
        if (request.token !== token) throw new Error('Unauthorized mailbox request');
        const result = await communication.call(request.name, request.args);
        if (!socket.destroyed) socket.end(JSON.stringify({ result }) + '\n');
      } catch (error) {
        if (!socket.destroyed) socket.end(JSON.stringify({ error: error.message }) + '\n');
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(address, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  // The capability stays on the subprocess command line, outside model prompts.
  return {
    command: process.execPath,
    args: [bridgeScript, address, token],
    close() {
      for (const socket of sockets) socket.destroy();
      server.close();
    }
  };
}

export function callMailbox(address, token, name, args = {}) {
  return new Promise((resolve, reject) => {
    const socket = createConnection(address);
    let data = '';
    socket.setEncoding('utf8');
    socket.setTimeout(30_000, () => socket.destroy(new Error('Mailbox request timed out')));
    socket.once('connect', () => socket.write(JSON.stringify({ token, name, args }) + '\n'));
    socket.once('error', reject);
    socket.on('data', (chunk) => {
      data += chunk;
      if (!data.includes('\n')) return;
      try {
        const response = JSON.parse(data.slice(0, data.indexOf('\n')));
        if (response.error) reject(new Error(response.error));
        else resolve(response.result);
      } catch (error) {
        reject(error);
      } finally {
        socket.destroy();
      }
    });
    socket.once('close', () => reject(new Error('Mailbox connection closed')));
  });
}
