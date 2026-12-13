import { ProfileSettings } from '../features/accounts/ProfileSettings';
import type { CurrentUser } from '../contracts';
import { App } from './App';
import type { PersistedSessionServices } from './PersistedLesson';
import type { createApplicationClient } from '../platform/application-client';

export function StudentApplication({ services, client, user, onSignOut, onProfileUpdated }: {
  user: CurrentUser; services: PersistedSessionServices; client: ReturnType<typeof createApplicationClient>;
  onSignOut: () => Promise<void>; onProfileUpdated: (user: CurrentUser) => void;
}) {
  return <App sessionServices={services} onSignOut={onSignOut} accountEmail={user.email}
    account={user} preferencesApi={client.preferences}
    profileSettings={language => <ProfileSettings language={language} user={user} onSave={client.profile.update} onUpdated={onProfileUpdated} />} />;
}
