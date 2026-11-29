import { useCallback, useEffect, useState } from 'react';
import { Authenticator, useAuthenticator } from '@aws-amplify/ui-react';
import { StorageImage } from '@aws-amplify/ui-react-storage';
import { fetchAuthSession } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import { get } from 'aws-amplify/api';
import { uploadData } from 'aws-amplify/storage';
import type { Schema } from '../amplify/data/resource';
import './App.css';

const client = generateClient<Schema>();
const REST_API = 'photovaultRestApi';

type Photo = Schema['Photo']['type'];

function Gallery() {
  const { user, signOut } = useAuthenticator((ctx) => [ctx.user]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [email, setEmail] = useState<string>('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [apiResult, setApiResult] = useState<string>('');

  const loadPhotos = useCallback(async () => {
    const { data } = await client.models.Photo.list();
    setPhotos([...data].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')));
  }, []);

  useEffect(() => {
    void (async () => {
      const session = await fetchAuthSession();
      const payload = session.tokens?.idToken?.payload ?? {};
      setGroups((payload['cognito:groups'] as string[] | undefined) ?? []);
      setEmail((payload.email as string | undefined) ?? '');
      await loadPhotos();
    })();
    const sub = client.models.Photo.onCreate().subscribe({ next: () => void loadPhotos() });
    return () => sub.unsubscribe();
  }, [loadPhotos]);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      const result = await uploadData({
        path: ({ identityId }) => `photos/${identityId}/${Date.now()}-${file.name}`,
        data: file,
        options: { contentType: file.type },
      }).result;
      await client.models.Photo.create({
        title: title || file.name,
        s3Key: result.path,
        uploaderEmail: email,
      });
      setTitle('');
      setFile(null);
      (e.target as HTMLFormElement).reset();
      await loadPhotos();
    } finally {
      setBusy(false);
    }
  }

  async function remove(photo: Photo) {
    await client.models.Photo.delete({ id: photo.id });
    await loadPhotos();
  }

  async function callRest(path: '/me' | '/admin' | '/health') {
    setApiResult('Calling ' + path + ' ...');
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString() ?? '';
      const op = get({
        apiName: REST_API,
        path,
        options: { headers: { Authorization: token } },
      });
      const res = await op.response;
      setApiResult(JSON.stringify(await res.body.json(), null, 2));
    } catch (err) {
      setApiResult('Error: ' + (err instanceof Error ? err.message : String(err)));
    }
  }

  const isAdmin = groups.includes('Admins');

  return (
    <main className="app">
      <header className="topbar">
        <h1>📸 PhotoVault</h1>
        <div className="who">
          <span>{email || user?.username}</span>
          {groups.map((g) => (
            <span key={g} className={'badge ' + (g === 'Admins' ? 'admin' : '')}>
              {g}
            </span>
          ))}
          <button onClick={signOut}>Sign out</button>
        </div>
      </header>

      <section className="card">
        <h2>Upload a picture</h2>
        <form onSubmit={upload} className="upload">
          <input
            placeholder="Title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            required
          />
          <button disabled={busy || !file}>{busy ? 'Uploading…' : 'Upload to S3'}</button>
        </form>
      </section>

      <section className="card">
        <h2>REST API (API Gateway + Lambda)</h2>
        <div className="row">
          <button onClick={() => callRest('/health')}>GET /health (public)</button>
          <button onClick={() => callRest('/me')}>GET /me (Cognito)</button>
          <button onClick={() => callRest('/admin')}>GET /admin (Admins group)</button>
        </div>
        {apiResult && <pre className="result">{apiResult}</pre>}
      </section>

      <section className="card">
        <h2>Gallery ({photos.length}) — via AppSync GraphQL</h2>
        {photos.length === 0 && <p className="muted">No pictures yet. Upload the first one!</p>}
        <div className="grid">
          {photos.map((p) => (
            <figure key={p.id} className="tile">
              <StorageImage path={p.s3Key} alt={p.title} />
              <figcaption>
                <strong>{p.title}</strong>
                <span className="muted">{p.uploaderEmail}</span>
                {(isAdmin || p.uploaderEmail === email) && (
                  <button className="link" onClick={() => remove(p)}>
                    Delete
                  </button>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </main>
  );
}

export default function App() {
  const { authStatus } = useAuthenticator((ctx) => [ctx.authStatus]);
  if (authStatus === 'authenticated') return <Gallery />;
  return (
    <div className="login">
      <h1>📸 PhotoVault</h1>
      <p className="muted">Serverless photo gallery on AWS Amplify</p>
      <Authenticator socialProviders={['google']} />
    </div>
  );
}
