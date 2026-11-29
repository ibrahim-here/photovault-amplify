import { defineAuth, secret } from '@aws-amplify/backend';
import { postConfirmation } from './post-confirmation/resource';

// Amplify Hosting sets AWS_APP_ID and AWS_BRANCH during the build, so the
// production callback URL is derived automatically (no hard-coded app id).
const appId = process.env.AWS_APP_ID;
const branch = process.env.AWS_BRANCH ?? 'main';
const hostedUrl = appId ? `https://${branch}.${appId}.amplifyapp.com/` : undefined;

const callbackUrls = ['http://localhost:5173/', ...(hostedUrl ? [hostedUrl] : [])];

export const auth = defineAuth({
  loginWith: {
    email: true,
    externalProviders: {
      google: {
        clientId: secret('GOOGLE_CLIENT_ID'),
        clientSecret: secret('GOOGLE_CLIENT_SECRET'),
        scopes: ['openid', 'email', 'profile'],
        attributeMapping: {
          email: 'email',
          fullname: 'name',
        },
      },
      callbackUrls,
      logoutUrls: callbackUrls,
    },
  },
  groups: ['Admins', 'Users'],
  triggers: {
    postConfirmation,
  },
  access: (allow) => [allow.resource(postConfirmation).to(['addUserToGroup'])],
});
