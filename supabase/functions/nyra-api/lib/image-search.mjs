import { imageUrl } from './presentation.mjs';

// Only tool-returned results are candidates. Assistant prose is never image provenance.
export function publicImageLink(value) {
  if (typeof value !== 'string' || value.length > 2000) return '';
  try {
    const url = new URL(imageUrl(value));
    if ([...url.searchParams.keys()].some(k => /token|secret|signature|credential|api[-_]?key|authorization/i.test(k))) return '';
    url.hash = '';
    return url.href;
  } catch { return ''; }
}
const label = value => typeof value === 'string' ? value.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 1000) : '';
const dimension = value => Number.isSafeInteger(value) && value > 0 && value <= 100000 ? value : null;

export function extractImageSearch(response) {
  const candidates = [], seen = new Set();
  for (const call of Array.isArray(response?.output) ? response.output : []) {
    if (call?.type !== 'web_search_call' || call.status !== 'completed' || typeof call.id !== 'string' || !call.id || call.id.length > 200) continue;
    for (const result of Array.isArray(call.results) ? call.results : []) {
      if (result?.type !== 'image_result') continue;
      const image_url = publicImageLink(result.image_url), source_url = publicImageLink(result.source_website_url);
      if (!image_url || !source_url || seen.has(image_url)) continue;
      seen.add(image_url);
      candidates.push({ image_url, source_url, thumbnail_url: publicImageLink(result.thumbnail_url), caption: label(result.caption), search_call_id: call.id,
        index_width: dimension(result.image_width), index_height: dimension(result.image_height),
        rights_status: 'UNVERIFIED', file_verified: false });
      if (candidates.length === 3) break;
    }
    if (candidates.length === 3) break;
  }
  return { requested: 3, returned: candidates.length, status: candidates.length === 3 ? 'THREE_CANDIDATES_RETURNED' : candidates.length ? 'PARTIAL_RESULTS' : 'NO_VERIFIED_TOOL_RESULTS', candidates };
}

// Also validate stored results at the UI boundary; old/imported records are untrusted.
export function imageCandidates(search) {
  return extractImageSearch({ output: (Array.isArray(search?.candidates) ? search.candidates : []).slice(0, 60).map(c => ({
    type: 'web_search_call', status: 'completed', id: c?.search_call_id,
    results: [{ type: 'image_result', image_url: c?.image_url, source_website_url: c?.source_url, thumbnail_url: c?.thumbnail_url, caption: c?.caption, image_width: c?.index_width, image_height: c?.index_height }],
  })) }).candidates;
}

export function stageImageCover(candidate) {
  const [verified] = imageCandidates({ candidates: [candidate] });
  if (!verified) throw Error('INVALID_IMAGE_CANDIDATE');
  return { image_url: verified.image_url, source_url: verified.source_url, creator: '', license_name: '', license_url: '', alt: '', caption: '', rights_basis: null, rights_confirmed: false };
}
