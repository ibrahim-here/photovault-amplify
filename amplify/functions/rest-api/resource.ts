import { defineFunction } from '@aws-amplify/backend';

export const restApiFunction = defineFunction({
  name: 'rest-api-function',
  timeoutSeconds: 10,
});
