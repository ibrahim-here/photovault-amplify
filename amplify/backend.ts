import { defineBackend } from '@aws-amplify/backend';
import { Duration, Stack } from 'aws-cdk-lib';
import {
  AuthorizationType,
  CognitoUserPoolsAuthorizer,
  Cors,
  LambdaIntegration,
  RestApi,
} from 'aws-cdk-lib/aws-apigateway';
import {
  Alarm,
  ComparisonOperator,
  Dashboard,
  GraphWidget,
  TreatMissingData,
} from 'aws-cdk-lib/aws-cloudwatch';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { storage } from './storage/resource';
import { restApiFunction } from './functions/rest-api/resource';

const backend = defineBackend({
  auth,
  data,
  storage,
  restApiFunction,
});

// Cognito groups (Admins/Users) are used for authorization through the JWT
// (AppSync group rules + API Gateway /admin check). For AWS credentials
// (S3 uploads) every signed-in user should assume the standard
// authenticated IAM role, which holds the per-user S3 permissions, instead
// of the group's IAM role. Removing the token-based role mapping does that.
backend.auth.resources.cfnResources.cfnIdentityPoolRoleAttachment.addPropertyDeletionOverride(
  'RoleMappings',
);

// ---------------------------------------------------------------------------
// REST API: Amazon API Gateway -> AWS Lambda, protected by Cognito
// ---------------------------------------------------------------------------
const apiStack = backend.createStack('rest-api-stack');

const restApi = new RestApi(apiStack, 'PhotoVaultRestApi', {
  restApiName: 'photovaultRestApi',
  deploy: true,
  deployOptions: { stageName: 'dev' },
  defaultCorsPreflightOptions: {
    allowOrigins: Cors.ALL_ORIGINS,
    allowMethods: Cors.ALL_METHODS,
    allowHeaders: Cors.DEFAULT_HEADERS,
  },
});

const lambdaIntegration = new LambdaIntegration(backend.restApiFunction.resources.lambda);

const cognitoAuthorizer = new CognitoUserPoolsAuthorizer(apiStack, 'CognitoAuthorizer', {
  cognitoUserPools: [backend.auth.resources.userPool],
});

const protectedMethod = {
  authorizationType: AuthorizationType.COGNITO,
  authorizer: cognitoAuthorizer,
};

restApi.root.addResource('health').addMethod('GET', lambdaIntegration);
restApi.root.addResource('me').addMethod('GET', lambdaIntegration, protectedMethod);
restApi.root.addResource('admin').addMethod('GET', lambdaIntegration, protectedMethod);

// ---------------------------------------------------------------------------
// Monitoring: Amazon CloudWatch dashboard + alarm
// ---------------------------------------------------------------------------
const restFn = backend.restApiFunction.resources.lambda;

const dashboard = new Dashboard(apiStack, 'PhotoVaultDashboard', {
  dashboardName: 'PhotoVault-Monitoring',
});

dashboard.addWidgets(
  new GraphWidget({
    title: 'REST Lambda - Invocations & Errors',
    left: [restFn.metricInvocations({ period: Duration.minutes(1) })],
    right: [restFn.metricErrors({ period: Duration.minutes(1) })],
  }),
  new GraphWidget({
    title: 'REST Lambda - Duration (ms)',
    left: [restFn.metricDuration({ period: Duration.minutes(1) })],
  }),
  new GraphWidget({
    title: 'API Gateway - Requests / 4XX / 5XX',
    left: [restApi.metricCount({ period: Duration.minutes(1) })],
    right: [
      restApi.metricClientError({ period: Duration.minutes(1) }),
      restApi.metricServerError({ period: Duration.minutes(1) }),
    ],
  }),
  new GraphWidget({
    title: 'API Gateway - Latency (ms)',
    left: [restApi.metricLatency({ period: Duration.minutes(1) })],
  }),
);

new Alarm(apiStack, 'RestLambdaErrorsAlarm', {
  alarmName: 'PhotoVault-RestLambda-Errors',
  alarmDescription: 'Fires when the REST API Lambda reports any error in 5 minutes',
  metric: restFn.metricErrors({ period: Duration.minutes(5) }),
  threshold: 1,
  evaluationPeriods: 1,
  comparisonOperator: ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
  treatMissingData: TreatMissingData.NOT_BREACHING,
});

new Alarm(apiStack, 'RestApi4xxAlarm', {
  alarmName: 'PhotoVault-ApiGateway-4XX',
  alarmDescription: 'Fires when API Gateway returns 5+ client errors (e.g. 401/403) in 5 minutes',
  metric: restApi.metricClientError({ period: Duration.minutes(5), statistic: 'Sum' }),
  threshold: 5,
  evaluationPeriods: 1,
  comparisonOperator: ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
  treatMissingData: TreatMissingData.NOT_BREACHING,
});

// Expose the REST endpoint to the frontend through amplify_outputs.json
backend.addOutput({
  custom: {
    API: {
      [restApi.restApiName]: {
        endpoint: restApi.url,
        region: Stack.of(restApi).region,
        apiName: restApi.restApiName,
      },
    },
  },
});
