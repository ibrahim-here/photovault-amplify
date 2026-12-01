import { useCallback, useEffect, useState } from 'react';
import { Authenticator, useAuthenticator } from '@aws-amplify/ui-react';
import { StorageImage } from '@aws-amplify/ui-react-storage';
import { fetchAuthSession } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import { get } from 'aws-amplify/api';
import { remove as removeFile, uploadData } from 'aws-amplify/storage';
import type { Schema } from '../amplify/data/resource';
import './App.css';

const client = generateClient<Schema>();
const REST_API = 'photovaultRestApi';

type Photo = Schema['Photo']['type'];

// Shrink large photos in the browser before upload (max 1280px, JPEG 80%)
// so uploads stay small and fast on slow connections.
async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.8),
  );
  return blob && blob.size < file.size ? blob : file;
}

function Gallery() {
  const { user, signOut } = useAuthenticator((ctx) => [ctx.user]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [email, setEmail] = useState<string>('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [apiResult, setApiResult] = useState<string>('');
  const [uploadError, setUploadError] = useState<string>('');
  const [identityId, setIdentityId] = useState<string>('');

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
      setIdentityId(session.identityId ?? '');
      await loadPhotos();
    })();
    // Real-time: refresh the gallery whenever anyone adds or deletes a photo
    const created = client.models.Photo.onCreate().subscribe({ next: () => void loadPhotos() });
    const deleted = client.models.Photo.onDelete().subscribe({ next: () => void loadPhotos() });
    return () => {
      created.unsubscribe();
      deleted.unsubscribe();
    };
  }, [loadPhotos]);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setUploadError('');
    try {
      const body = await compressImage(file);
      const safeName = file.name.replace(/[^\w.-]+/g, '_');
      const result = await uploadData({
        path: ({ identityId }) => `photos/${identityId}/${Date.now()}-${safeName}`,
        data: body,
        options: { contentType: body.type || file.type },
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
    } catch (err) {
      console.error(err);
      setUploadError('Upload failed: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  }

  // Delete = remove the record from DynamoDB (via AppSync), then the file from S3.
  // The S3 policy only lets a user delete files in their own photos/{identityId}/
  // folder, so for an admin removing someone else's photo only the record goes.
  async function remove(photo: Photo) {
    await client.models.Photo.delete({ id: photo.id });
    if (identityId && photo.s3Key.startsWith(`photos/${identityId}/`)) {
      try {
        await removeFile({ path: photo.s3Key });
      } catch (err) {
        console.warn('S3 delete failed', err);
      }
    }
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
        {uploadError && <p className="error">{uploadError}</p>}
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
