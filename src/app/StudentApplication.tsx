import { VerbLevelsProvider } from '../features/verbs/VerbLevels';
import { ProfileSettings } from '../features/accounts/ProfileSettings';
import type { CurrentUser } from '../contracts';
import { App } from './App';
import type { PersistedSessionServices } from './PersistedLesson';
import type { createApplicationClient } from '../platform/application-client';
import type { AccountSettingsApi } from '../platform/account-settings';

export function StudentApplication({ services, client, preferences, user, onSignOut, onProfileUpdated }: {
  preferences: AccountSettingsApi;
  user: CurrentUser; services: PersistedSessionServices; client: ReturnType<typeof createApplicationClient>;
  onSignOut: () => Promise<void>; onProfileUpdated: (user: CurrentUser) => void;
}) {
  return <VerbLevelsProvider accountId={user.id} json={client.json}>
    <App sessionServices={services} onSignOut={onSignOut} accountEmail={user.email}
      account={user} preferencesApi={preferences}
      profileSettings={language => <ProfileSettings language={language} user={user} onSave={client.profile.update} onUpdated={onProfileUpdated} />} />
  </VerbLevelsProvider>;
}
