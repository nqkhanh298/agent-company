import { resolve } from 'node:path';
import { createCompany } from './company.js';
import { createHttpServer } from './http/http-server.js';

const directory = resolve(process.env.AGENT_COMPANY_DATA || 'data');
const port = Number(process.env.PORT || 4173);
const company = createCompany(directory);

export const server = createHttpServer(company);
server.listen(port, '127.0.0.1', () => {
  console.log('Agent Company · http://127.0.0.1:' + server.address().port);
});
