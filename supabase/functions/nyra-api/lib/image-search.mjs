import { imageUrl } from './presentation.mjs';
import { sourceURLKey } from './source-url.mjs';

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
const provenanceId = value => typeof value === 'string' && value.length > 0 && value.length <= 200;

export function extractImageSearch(response) {
  const candidates = [], seen = new Set();
  for (const call of Array.isArray(response?.output) ? response.output : []) {
    if (call?.type !== 'web_search_call' || call.status !== 'completed' || !provenanceId(call.id)) continue;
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
  const candidates = [], seen = new Set();
  for (const candidate of (Array.isArray(search?.candidates) ? search.candidates : []).slice(0, 60)) {
    const image_url = publicImageLink(candidate?.image_url), source_url = publicImageLink(candidate?.source_url);
    if (!image_url || !source_url || seen.has(image_url)) continue;
    const provenance = provenanceId(candidate.search_call_id) ? { search_call_id: candidate.search_call_id }
      : provenanceId(candidate.citation_research_id) && commonsFile(source_url) && commonsImage(image_url)
        ? { citation_research_id: candidate.citation_research_id } : null;
    if (!provenance) continue;
    seen.add(image_url);
    candidates.push({ image_url, source_url, thumbnail_url: publicImageLink(candidate.thumbnail_url), caption: label(candidate.caption),
      ...provenance, index_width: dimension(candidate.index_width), index_height: dimension(candidate.index_height),
      rights_status: 'UNVERIFIED', file_verified: false });
    if (candidates.length === 3) break;
  }
  return candidates;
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
function commonsImage(url) {
  if (!url) return false;
  const image = new URL(url);
  return image.origin === 'https://upload.wikimedia.org' && image.pathname.startsWith('/wikipedia/commons/');
}
function commonsThumbnail(url) {
  if (!url) return false;
  const image = new URL(url);
  return commonsImage(url) || (image.origin === 'https://thumb.wikimedia.org' && image.pathname.startsWith('/wikipedia/commons/thumb/'));
}

export function topicPreviewImage(value) {
  const src = publicImageLink(value?.src), source_url = publicImageLink(value?.source_url);
  if (!commonsThumbnail(src) || !commonsFile(source_url)) return null;
  return { src, source_url, alt: label(value.alt) };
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
  const selected = [...new Set(cited)].filter(title => discovered.has(title) && !previousTitles.has(title))
    .slice(0, 3 - (existing.candidates?.length || 0)).map(title => discovered.get(title));
  return resolveCommonsImages(existing, selected, { fetcher, signal, now });
}

// v0.8 retained structured citations but did not always retain matching tool results.
// Use only citations also recorded as sources for that research, never links from its prose.
export function initialCommonsCitations(research) {
  if (research?.prompt_version !== 'nyra-core-0.8' || !provenanceId(research.research_id)) return [];
  const savedSources = Array.isArray(research.sources) ? research.sources : [];
  const savedCitations = Array.isArray(research.annotations) ? research.annotations : [];
  const sources = new Set(savedSources.filter(s => ['cited_by_research', 'opened_page'].includes(s?.access))
    .map(s => commonsFile(s.url)).filter(Boolean));
  const titles = savedCitations.map(a => commonsFile(a?.url)).filter(title => sources.has(title));
  return [...new Set(titles)].slice(0, 3).map(title => ({ title, citation_research_id: research.research_id }));
}

export function restoreCommonsImages(citations, options) {
  return resolveCommonsImages({ requested: 3, returned: 0, candidates: [] }, citations, options);
}

// Editorial illustrations are tied to the exact public story they illustrate,
// so another story from the same publisher cannot inherit the image.
const topicIllustrations = new Map([
  ['https://support.claude.com/en/articles/19289096-removing-a-fraud-prevention-test-from-claude', 'File:Claude AI logo.png'],
  ['https://apnews.com/article/ai-congress-hearing-amodei-zuckerberg-altman-musk-democrats-b4fd384c4003a33f806ebacef25f53f0', 'File:United States Capitol - west front edit.jpg'],
]);

export async function resolveTopicPreviewImages(proposals, options) {
  const topics = Array.isArray(proposals?.topics) ? proposals.topics.slice(0, 3) : [];
  const selections = topics.flatMap((topic, topic_index) => {
    const sources = Array.isArray(topic?.source_urls) ? topic.source_urls : [];
    const title = sources.map(url => topicIllustrations.get(sourceURLKey(url))).find(Boolean)
      || sources.map(commonsFile).find(Boolean);
    return title ? [{ title, topic_index }] : [];
  });
  const result = await resolveCommonsImages({ candidates: [] }, selections, { ...options, thumbnailWidth: 640 });
  const images = topics.map(() => null);
  for (const receipt of result.metadata_receipts) {
    const candidate = receipt.candidate;
    if (!candidate) continue;
    images[receipt.topic_index] = topicPreviewImage({
      src: candidate.thumbnail_url || candidate.image_url,
      source_url: candidate.source_url,
      alt: candidate.caption,
    });
  }
  return images;
}

async function resolveCommonsImages(existing, selected, { fetcher, signal, now, thumbnailWidth }) {
  const receipts = await Promise.all(selected.map(async ({ title, ...provenance }) => {
    const base = { source_url: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_')), ...provenance, retrieved_at: new Date(now()).toISOString(), status: 'unavailable' };
    const api = new URL('https://commons.wikimedia.org/w/api.php');
    for (const [k,v] of Object.entries({ action: 'query', prop: 'imageinfo', iiprop: 'url|size|sha1|extmetadata', titles: title, format: 'json' })) api.searchParams.set(k,v);
    if (thumbnailWidth) api.searchParams.set('iiurlwidth', thumbnailWidth);
    try {
      const response = await fetcher(api.href, { method: 'GET', redirect: 'error', credentials: 'omit', headers: { Accept: 'application/json', 'User-Agent': 'NYRA-Editorial-Lab/0.9 (https://eliaskalyvas.gr)' }, signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(6000)]) });
      if (!response.ok || !/application\/json/i.test(response.headers.get('content-type') || '')) { await response.body?.cancel(); return { ...base, limitation: 'metadata_http_or_content_type' }; }
      const raw = await boundedJSON(response), json = JSON.parse(raw);
      const pages = Object.values(json.query?.pages || {}), page = pages.length === 1 ? pages[0] : null, info = page?.imageinfo?.[0];
      const image_url = publicImageLink(info?.url);
      if (!page || page.ns !== 6 || page.title?.replace(/_/g, ' ') !== title || page.missing !== undefined || !commonsImage(image_url) || !/^[a-f0-9]{40}$/i.test(info?.sha1 || '')) return { ...base, limitation: 'metadata_identity_mismatch' };
      const thumbnail = thumbnailWidth ? publicImageLink(info.thumburl) : '';
      const meta = info.extmetadata || {}, field = name => plain(meta[name]?.value);
      const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))), b => b.toString(16).padStart(2, '0')).join('');
      return { ...base, status: 'captured', api_url: api.href, sha256,
        candidate: { image_url, source_url: base.source_url, thumbnail_url: commonsThumbnail(thumbnail) ? thumbnail : '', caption: field('ObjectName') || title, ...provenance, index_width: dimension(info.width), index_height: dimension(info.height), rights_status: 'UNVERIFIED', file_verified: false },
        declared_metadata: { creator: field('Artist'), license_name: field('LicenseShortName'), license_url: publicImageLink(meta.LicenseUrl?.value), attribution_required: field('AttributionRequired'), original_file_sha1: info.sha1.toLowerCase(), original_file_bytes: Number.isSafeInteger(info.size) && info.size > 0 ? info.size : null, warning: 'Source-declared metadata only. File bytes, visual suitability and final publication rights require separate verification.' } };
    } catch { return { ...base, limitation: 'metadata_unavailable' }; }
  }));
  const candidates = [...(existing.candidates || [])];
  for (const receipt of receipts) if (receipt.candidate && !candidates.some(c => c.image_url === receipt.candidate.image_url)) candidates.push(receipt.candidate);
  return { ...existing, candidates: candidates.slice(0,3), returned: Math.min(candidates.length,3), status: candidates.length >= 3 ? 'THREE_CANDIDATES_RETURNED' : candidates.length ? 'PARTIAL_RESULTS' : 'NO_VERIFIED_TOOL_RESULTS', metadata_receipts: receipts };
}
