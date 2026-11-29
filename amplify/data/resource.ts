import { a, defineData, type ClientSchema } from '@aws-amplify/backend';

// GraphQL API (AWS AppSync + DynamoDB). Every operation requires a
// Cognito User Pool token.
const schema = a.schema({
  Photo: a
    .model({
      title: a.string().required(),
      description: a.string(),
      s3Key: a.string().required(),
      uploaderEmail: a.string(),
    })
    .authorization((allow) => [
      allow.owner(), // owner can create/update/delete their photos
      allow.authenticated().to(['read']), // any signed-in user can view the gallery
      allow.group('Admins'), // admins can moderate everything
    ]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
