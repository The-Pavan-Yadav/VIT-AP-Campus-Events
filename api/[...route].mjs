import { handleApiRequest } from '../server/superAdminServer.mjs';

export const config = {
  maxDuration: 30,
};

export default async function handler(req, res) {
  return handleApiRequest(req, res);
}
