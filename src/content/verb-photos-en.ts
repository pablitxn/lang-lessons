import type { EnglishVerbId } from '../contracts';
import photoLedger from '../../content/en-wp-03/asset-ledger.json' with { type: 'json' };

/** Curated photo collections stay in content; the shared single-image contract is unchanged. */
export const VERB_PHOTOS = photoLedger.assets.map(asset => ({
  ...asset,
  verbId: asset.content_id.slice(5) as EnglishVerbId,
  alt: `${asset.nonvisual_cue_es} ${asset.context_es}`,
}));
