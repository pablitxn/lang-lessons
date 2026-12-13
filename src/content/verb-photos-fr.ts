import frenchPhotoLedger from '../../content/fr/asset-ledger.json' with { type: 'json' };

export const FRENCH_VERB_PHOTOS = frenchPhotoLedger.assets.map(asset => ({
  ...asset, verbId: asset.content_id as `fr-${string}`,
  alt: `${asset.nonvisual_cue_es} ${asset.context_es}`,
}));
