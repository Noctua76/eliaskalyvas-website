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

export function commonsFile(raw) {
  try {
    const u = new URL(publicImageLink(raw)), path = decodeURIComponent(u.pathname);
    if (u.origin !== 'https://commons.wikimedia.org' || u.search || !path.startsWith('/wiki/File:')) return null;
    const title = path.slice('/wiki/'.length).replace(/_/g, ' ');
    return title.length <= 250 && !/[\u0000-\u001f\u007f#<>|{}]/u.test(title) ? title : null;
  } catch { return null; }
}
const plain = value => label(typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ') : '');
async function boundedJSON(response) {
  const reader = response.body?.getReader(); if (!reader) throw Error('EMPTY_METADATA');
  const decoder = new TextDecoder(); let text = '', size = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > 100000) { await reader.cancel(); throw Error('METADATA_TOO_LARGE'); }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}
// Some web-search responses discover real Commons file pages without returning
// image_result objects. Resolve only file pages present in completed tool actions,
// never a URL invented in assistant prose. No arbitrary host or redirect is fetched.
export async function collectCommonsImages(packet, { fetcher = fetch, signal, now = Date.now } = {}) {
  const existing = packet.image_search || { requested: 3, returned: 0, candidates: [] };
  if (existing.returned >= 3) return existing;
  const discovered = new Map();
  for (const action of packet.research_actions || []) {
    if (action.status !== 'completed') continue;
    for (const url of [...(action.source_urls || []), ...(action.type === 'open_page' ? [action.url] : [])]) {
      const title = commonsFile(url);
      if (title && !discovered.has(title)) discovered.set(title, { title, search_call_id: action.id });
    }
  }
  const cited = (packet.cited_urls || []).map(commonsFile).filter(Boolean);
  const previousTitles = new Set((existing.candidates || []).map(c => commonsFile(c.source_url)).filter(Boolean));
  const selected = [...new Set(cited)].filter(title => discovered.has(title) && !previousTitles.has(title)).slice(0, 3 - (existing.candidates?.length || 0));
  const receipts = await Promise.all(selected.map(async title => {
    const base = { source_url: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_')), search_call_id: discovered.get(title).search_call_id, retrieved_at: new Date(now()).toISOString(), status: 'unavailable' };
    const api = new URL('https://commons.wikimedia.org/w/api.php');
    for (const [k,v] of Object.entries({ action: 'query', prop: 'imageinfo', iiprop: 'url|size|sha1|extmetadata', titles: title, format: 'json' })) api.searchParams.set(k,v);
    try {
      const response = await fetcher(api.href, { method: 'GET', redirect: 'error', credentials: 'omit', headers: { Accept: 'application/json', 'User-Agent': 'NYRA-Editorial-Lab/0.9 (https://eliaskalyvas.gr)' }, signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(6000)]) });
      if (!response.ok || !/application\/json/i.test(response.headers.get('content-type') || '')) { await response.body?.cancel(); return { ...base, limitation: 'metadata_http_or_content_type' }; }
      const raw = await boundedJSON(response), json = JSON.parse(raw);
      const pages = Object.values(json.query?.pages || {}), page = pages.length === 1 ? pages[0] : null, info = page?.imageinfo?.[0];
      const image_url = publicImageLink(info?.url);
      if (!page || page.ns !== 6 || page.title?.replace(/_/g, ' ') !== title || page.missing !== undefined || !info || !image_url || new URL(image_url).origin !== 'https://upload.wikimedia.org' || !new URL(image_url).pathname.startsWith('/wikipedia/commons/') || !/^[a-f0-9]{40}$/i.test(info.sha1 || '')) return { ...base, limitation: 'metadata_identity_mismatch' };
      const meta = info.extmetadata || {}, field = name => plain(meta[name]?.value);
      const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))), b => b.toString(16).padStart(2, '0')).join('');
      return { ...base, status: 'captured', api_url: api.href, sha256,
        candidate: { image_url, source_url: base.source_url, thumbnail_url: '', caption: field('ObjectName') || title, search_call_id: base.search_call_id, index_width: dimension(info.width), index_height: dimension(info.height), rights_status: 'UNVERIFIED', file_verified: false },
        declared_metadata: { creator: field('Artist'), license_name: field('LicenseShortName'), license_url: publicImageLink(meta.LicenseUrl?.value), attribution_required: field('AttributionRequired'), original_file_sha1: info.sha1.toLowerCase(), original_file_bytes: Number.isSafeInteger(info.size) && info.size > 0 ? info.size : null, warning: 'Source-declared metadata only. File bytes, visual suitability and final publication rights require separate verification.' } };
    } catch { return { ...base, limitation: 'metadata_unavailable' }; }
  }));
  const candidates = [...(existing.candidates || [])];
  for (const receipt of receipts) if (receipt.candidate && !candidates.some(c => c.image_url === receipt.candidate.image_url)) candidates.push(receipt.candidate);
  return { ...existing, candidates: candidates.slice(0,3), returned: Math.min(candidates.length,3), status: candidates.length >= 3 ? 'THREE_CANDIDATES_RETURNED' : candidates.length ? 'PARTIAL_RESULTS' : 'NO_VERIFIED_TOOL_RESULTS', metadata_receipts: receipts };
}
