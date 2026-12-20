import { handleWebRequest } from '../src/server.mjs';

export default async function handler(req, res) {
  return handleWebRequest(req, res);
}
