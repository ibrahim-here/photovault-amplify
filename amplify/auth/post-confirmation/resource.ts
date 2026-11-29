import { defineFunction } from '@aws-amplify/backend';

// Cognito Post Confirmation trigger: puts every newly confirmed user
// (email sign-up or first Google sign-in) into the default "Users" group.
export const postConfirmation = defineFunction({
  name: 'post-confirmation',
  environment: {
    GROUP_NAME: 'Users',
  },
  resourceGroupName: 'auth',
});
