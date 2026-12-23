import { createInterface } from 'node:readline';
import { callMailbox } from './mailbox-bridge.js';

const [address, token] = process.argv.slice(2);
const string = { type: 'string' };
const schema = (properties = {}, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false
});
const tools = [
  {
    name: 'list_members',
    description:
      'List all company members and whether they are assigned or active in this mission.',
    inputSchema: schema()
  },
  {
    name: 'send_message',
    description:
      'Send a note or question to any company member. A question requires a reply and is queued if the recipient is inactive.',
    inputSchema: schema(
      {
        to: { type: 'string', enum: ['COO', 'PM', 'FE', 'BE', 'QA', 'Reviewer'] },
        kind: { type: 'string', enum: ['note', 'question'] },
        text: string
      },
      ['to', 'kind', 'text']
    )
  },
  {
    name: 'read_inbox',
    description:
      'Read your mission conversation, including incoming questions and replies. Check at task checkpoints.',
    inputSchema: schema()
  },
  {
    name: 'reply',
    description:
      'Reply to a question addressed to you. Set needsChange only if your assigned implementation task still needs a code change.',
    inputSchema: schema(
      {
        questionId: string,
        text: string,
        needsChange: { type: 'boolean' }
      },
      ['questionId', 'text']
    )
  },
  {
    name: 'wait_for_reply',
    description:
      'Wait briefly for an answer to your own question. Returns immediately for incoming questions or inactive recipients. Pending questions are handled by the scheduler.',
    inputSchema: schema(
      {
        questionId: string,
        seconds: { type: 'number', minimum: 0, maximum: 20 }
      },
      ['questionId']
    )
  }
];

function send(message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
}

async function handle(request) {
  const { id, method, params } = request;
  if (id === undefined) return;
  if (method === 'initialize') {
    return send({
      id,
      result: {
        protocolVersion: params?.protocolVersion || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'agent-company-mailbox', version: '1.0.0' }
      }
    });
  }
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') return send({ id, result: { tools } });
  if (method !== 'tools/call')
    return send({ id, error: { code: -32601, message: 'Method not found' } });
  try {
    const result = await callMailbox(address, token, params?.name, params?.arguments);
    send({ id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } });
  } catch (error) {
    send({ id, result: { isError: true, content: [{ type: 'text', text: error.message }] } });
  }
}

createInterface({ input: process.stdin }).on('line', (line) => {
  try {
    const request = JSON.parse(line);
    if (!request || typeof request !== 'object' || request.jsonrpc !== '2.0') {
      return send({ id: null, error: { code: -32600, message: 'Invalid request' } });
    }
    void handle(request);
  } catch {
    send({ id: null, error: { code: -32700, message: 'Invalid JSON' } });
  }
});
