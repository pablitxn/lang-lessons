import { DEFAULT_SETTINGS, type AppIcon } from '../contracts';
import { appIconUrl } from './app-icons';

/** The adjacent localized title already names the app or home link. */
export function BrandMark({ icon = DEFAULT_SETTINGS.appIcon }: { icon?: AppIcon }) {
  return <img className="brand-mark" src={appIconUrl(icon)} alt="" width="40" height="40" />;
}
