import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import outputs from '../amplify_outputs.json';
import './index.css';
import App from './App.tsx';

Amplify.configure(outputs);
const config = Amplify.getConfig();
const restApis = (
  outputs as { custom?: { API?: Record<string, { endpoint: string; region: string }> } }
).custom?.API;
Amplify.configure({
  ...config,
  API: { ...config.API, REST: restApis },
} as Parameters<typeof Amplify.configure>[0]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Authenticator.Provider>
      <App />
    </Authenticator.Provider>
  </StrictMode>,
);
