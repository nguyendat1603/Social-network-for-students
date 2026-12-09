// Optional, disposable loopback SMTP catcher for synthetic acceptance addresses.
// It never relays mail, accepts no real mailbox recipients, and stores nothing on disk.
import { createServer as smtpServer } from 'node:net';
import { createServer as httpServer } from 'node:http';

const smtpPort = 1025;
const inboxPort = 8025;
const maxSize = 32_768;
const inbox = [];
let clients = 0;
const acceptedRecipient = address => /^m1-(?:auto|manual)-[a-z0-9][a-z0-9-]{0,47}@sis\.hust\.edu\.vn$/i.test(address);

const smtp = smtpServer(socket => {
  if (clients >= 10) { socket.end('421 Local test inbox busy\r\n'); return; }
  clients++;
  socket.once('close', () => { clients--; });
  socket.on('error', () => socket.destroy());
  socket.setTimeout(15_000, () => socket.destroy());
  socket.setEncoding('utf8');
  let pending = '', recipient = null, sender = false, content = null;
  socket.write('220 Campus M1 local test SMTP\r\n');
  socket.on('data', chunk => {
    pending += chunk;
    if (Buffer.byteLength(pending) + (content ? Buffer.byteLength(content) : 0) > maxSize) {
      socket.end('552 Message too large for the local inbox\r\n'); return;
    }
    for (let i; (i = pending.indexOf('\r\n')) !== -1;) {
      const line = pending.slice(0, i);
      pending = pending.slice(i + 2);
      if (content !== null) {
        if (line === '.') {
          inbox.unshift({ recipient, content, at: new Date().toISOString() });
          if (inbox.length > 30) inbox.pop();
          sender = false; recipient = null; content = null;
          socket.write('250 Captured locally; not relayed\r\n');
        } else content += `${line.startsWith('..') ? line.slice(1) : line}\r\n`;
        continue;
      }
      if (/^(EHLO|HELO) /i.test(line)) socket.write('250 M1 local inbox\r\n');
      else if (/^MAIL FROM:\s*<[^>]*>/i.test(line)) {
        sender = true; recipient = null; socket.write('250 OK\r\n');
      } else if (/^RCPT TO:/i.test(line)) {
        const match = /^RCPT TO:\s*<([^>]+)>$/i.exec(line);
        if (!sender || recipient || !match || !acceptedRecipient(match[1])) {
          socket.write('550 Only one synthetic M1 test recipient is allowed\r\n');
        } else { recipient = match[1]; socket.write('250 OK\r\n'); }
      } else if (/^DATA$/i.test(line) && recipient) {
        content = ''; socket.write('354 End with CRLF dot CRLF\r\n');
      } else if (/^RSET$/i.test(line)) {
        sender = false; recipient = null; content = null; socket.write('250 OK\r\n');
      } else if (/^QUIT$/i.test(line)) { socket.end('221 Bye\r\n'); return; }
      else socket.write('503 Unsupported command or bad sequence\r\n');
    }
  });
});

const escape = text => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
function readableBody(raw) {
  const boundary = raw.indexOf('\r\n\r\n');
  if (boundary === -1) return raw;
  const header = raw.slice(0, boundary), body = raw.slice(boundary + 4);
  if (!/^Content-Transfer-Encoding:\s*quoted-printable/im.test(header)) return body;
  const decoded = body.replace(/=\r\n/g, '').replace(/=([A-F0-9]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  return Buffer.from(decoded, 'latin1').toString('utf8');
}

const web = httpServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const host = req.headers.host?.toLowerCase();
  if ((host !== `127.0.0.1:${inboxPort}` && host !== `localhost:${inboxPort}`) ||
      !['GET', 'HEAD'].includes(req.method) || req.url !== '/') {
    res.writeHead(404).end(); return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><html lang="vi"><title>Campus Social — Inbox M1</title><meta charset="utf-8">
    <h1>Hộp thư thử nghiệm M1</h1>
    <p>Chỉ giữ thư trong bộ nhớ ở máy này. Không chuyển đến HUST. <a href="/">Tải lại</a>.</p>
    <p>Số thư: ${inbox.length}</p>
    ${inbox.map(m => `<article><h2>${escape(m.recipient)}</h2><time>${m.at}</time><pre>${escape(readableBody(m.content))}</pre></article>`).join('')}`);
});

for (const server of [smtp, web]) server.on('error', err => {
  console.error(`M1 local inbox unavailable (${err.code || err.name}).`);
  process.exit(1);
});
smtp.listen(smtpPort, '127.0.0.1', () => console.log(`M1 local SMTP: 127.0.0.1:${smtpPort}`));
web.listen(inboxPort, '127.0.0.1', () => console.log(`M1 local inbox: http://127.0.0.1:${inboxPort}/`));
