import type { PostConfirmationTriggerHandler } from 'aws-lambda';
import {
  AdminAddUserToGroupCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { env } from '$amplify/env/post-confirmation';

const client = new CognitoIdentityProviderClient();

export const handler: PostConfirmationTriggerHandler = async (event) => {
  const command = new AdminAddUserToGroupCommand({
    GroupName: env.GROUP_NAME,
    Username: event.userName,
    UserPoolId: event.userPoolId,
  });
  await client.send(command);

  // Structured log line -> visible in CloudWatch Logs
  console.log(
    JSON.stringify({
      msg: 'user added to default group',
      group: env.GROUP_NAME,
      username: event.userName,
      triggerSource: event.triggerSource,
    }),
  );

  return event;
};
