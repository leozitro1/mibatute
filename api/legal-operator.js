import { LEGAL_OPERATOR } from '../server/legalOperator.js';

export default function legalOperator(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método no permitido.' });
  }
  return res.status(200).json(LEGAL_OPERATOR);
}
