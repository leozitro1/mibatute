import { PUBLIC_OPERATOR } from '../src/legal/publicOperator.js';

export const LEGAL_OPERATOR = {
  name: PUBLIC_OPERATOR.name,
  address: PUBLIC_OPERATOR.address,
  phone: PUBLIC_OPERATOR.phone,
  email: PUBLIC_OPERATOR.email,
  entityType: 'natural',
  nit: '79571562-4',
  dataEmail: PUBLIC_OPERATOR.email,
  emailVerified: true,
  identityOnRequest: true,
};

export const LEGAL_OPERATOR_COMPLETE = LEGAL_OPERATOR.emailVerified && !LEGAL_OPERATOR.identityOnRequest
  && ['name', 'entityType', 'nit', 'address', 'phone', 'email', 'dataEmail'].every(key => Boolean(LEGAL_OPERATOR[key]));
