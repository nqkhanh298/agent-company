const JSON_CONTENT_TYPE = 'application/json; charset=utf-8';
const MAX_BODY_LENGTH = 64_000;

export function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': JSON_CONTENT_TYPE });
  response.end(JSON.stringify(body));
}

export async function readJsonBody(request) {
  let body = '';

  for await (const chunk of request) {
    body += chunk;
    if (body.length > MAX_BODY_LENGTH) throw new Error('Request too large');
  }

  return JSON.parse(body);
}

export function isSameOrigin(request) {
  const origin = request.headers.origin;
  return !origin || origin === 'http://' + request.headers.host;
}

export function hasJsonContentType(request) {
  return request.headers['content-type']?.startsWith('application/json');
}
