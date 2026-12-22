import type { FastifyReply } from 'fastify';

import type { Result } from './result.js';

// Sends a service result as the admin REST API does: the value with the
// given success status (204 sends no body), or the problem's status with
// { error, message }.
export function sendResult<T>(reply: FastifyReply, result: Result<T>, successStatus: 200 | 201 | 204 = 200) {
  if (!result.ok) {
    const { status, error, message } = result.problem;
    return reply.code(status).send({ error, message });
  }
  if (successStatus === 204) return reply.code(204).send();
  return reply.code(successStatus).send(result.value);
}
