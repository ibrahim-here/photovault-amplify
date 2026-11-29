import type { APIGatewayProxyHandler } from 'aws-lambda';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
};

// REST API behind Amazon API Gateway.
//   GET /health  -> public liveness check
//   GET /me      -> protected by the Cognito User Pool authorizer
//   GET /admin   -> protected + only for members of the "Admins" group
export const handler: APIGatewayProxyHandler = async (event) => {
  const claims = (event.requestContext.authorizer?.claims ?? {}) as Record<string, string>;
  const groupsClaim = claims['cognito:groups'] ?? '';
  const groups = groupsClaim ? groupsClaim.replace(/[[\]]/g, '').split(/[ ,]+/) : [];

  console.log(
    JSON.stringify({
      msg: 'rest request',
      path: event.path,
      method: event.httpMethod,
      user: claims.email ?? 'anonymous',
      groups,
    }),
  );

  if (event.resource === '/health') {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ status: 'ok', time: new Date().toISOString() }),
    };
  }

  if (event.resource === '/admin' && !groups.includes('Admins')) {
    return {
      statusCode: 403,
      headers,
      body: JSON.stringify({ message: 'Admins only', groups }),
    };
  }

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({
      message:
        event.resource === '/admin'
          ? 'Welcome, admin. You can moderate all photos.'
          : 'Hello from API Gateway + Lambda (Cognito-protected)',
      email: claims.email,
      username: claims['cognito:username'],
      groups,
      time: new Date().toISOString(),
    }),
  };
};
