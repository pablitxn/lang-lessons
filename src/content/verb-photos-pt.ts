import ledger from '../../content/pt/asset-ledger.json' with { type: 'json' };
import { VERB_PHOTOS } from './verb-photos-en';

// Resolve the canonical local photograph and its complete Pexels record only in picture mode.
const originals = new Map(VERB_PHOTOS.map(photo => [photo.asset_id, photo]));
export const PORTUGUESE_VERB_PHOTOS = Object.entries(ledger.mappings).flatMap(([id, mapping]) =>
  mapping.assets.map(asset => {
    const photo = originals.get(asset);
    if (!photo) throw new Error(`Unknown photo ${asset} for ${id}`);
    return {
      ...photo, verbId: id as `pt-${string}`, content_id: id, asset_id: id + '-' + asset,
      source_asset_id: asset, source_ledger: ledger.source, mapping_reviewed_on: ledger.mappedOn,
      ambiguous: true, context_es: mapping.context_es, tooltip_pt: mapping.tooltip_pt,
      alt: `${photo.nonvisual_cue_es} ${mapping.context_es}`,
    };
  }));
