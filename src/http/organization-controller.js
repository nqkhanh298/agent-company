import { sendJson } from './http-response.js';

export class OrganizationController {
  constructor(organization) {
    this.organization = organization;
  }

  list(response) {
    return sendJson(response, 200, this.organization.state());
  }

  action(response, pathname, input) {
    const action = pathname.slice('/api/organization/'.length);
    if (action === 'retire') return sendJson(response, 200, this.organization.retire(input.id));
    if (['departments', 'positions', 'employees'].includes(action))
      return sendJson(response, 200, this.organization.save(action, input));
    return sendJson(response, 404, { error: 'Not found' });
  }
}
