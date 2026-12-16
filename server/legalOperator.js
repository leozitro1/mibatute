import { PUBLIC_OPERATOR } from '../src/legal/publicOperator.js';

export const LEGAL_OPERATOR = {
  ...PUBLIC_OPERATOR,
  dataEmail: PUBLIC_OPERATOR.email,
  identityOnRequest: false,
};

export const LEGAL_OPERATOR_COMPLETE = ['name', 'entityType', 'nit', 'domicile', 'email', 'dataEmail']
  .every(key => Boolean(LEGAL_OPERATOR[key]));
