import { defineStorage } from '@aws-amplify/backend';

// Amazon S3 bucket for pictures. Each user writes to their own folder;
// any signed-in user can view the shared gallery.
export const storage = defineStorage({
  name: 'photovaultPictures',
  access: (allow) => ({
    'photos/{entity_id}/*': [
      allow.entity('identity').to(['read', 'write', 'delete']),
      allow.authenticated.to(['read']),
    ],
  }),
});
