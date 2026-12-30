import React, { useState } from 'react';
import { imageCandidates } from '../../supabase/functions/nyra-api/lib/image-search.mjs';

export default function NyraImageCandidates({ gr, search, selectedURL, onSelect, restoreImages }) {
 const [previews,setPreviews]=useState([]),[failed,setFailed]=useState([]);
 const [restored,setRestored]=useState(null),[restoring,setRestoring]=useState(false),[restoreFailed,setRestoreFailed]=useState(false);
 const original=imageCandidates(search),candidates=original.length ? original : imageCandidates(restored);
 const canRestore=restoreImages && original.length===0 && candidates.length<3;
 async function restore() {
  setRestoring(true);
  setRestoreFailed(false);
  try {
   const incoming=imageCandidates(await restoreImages());
   setRestored(previous=>{
    const candidates=[...(previous?.candidates||[])];
    const sources=new Set(candidates.map(candidate=>candidate.source_url));
    for (const candidate of incoming) {
     if (sources.has(candidate.source_url)) continue;
     candidates.push(candidate);
     sources.add(candidate.source_url);
    }
    return {candidates:imageCandidates({candidates})};
   });
  }
  catch { setRestoreFailed(true); }
  finally { setRestoring(false); }
 }
 return <section className="nyra-image-search" aria-label={gr?'Προτεινόμενες εικόνες εξωφύλλου':'Suggested cover images'}>
  <h4>{gr?'Επιλογή μίας εικόνας εξωφύλλου':'Choose one cover image'}</h4>
  <p>{gr?'Έλεγξε την άδεια χρήσης και το αρχείο κάθε εικόνας. Η εικόνα φορτώνεται από την εξωτερική πηγή όταν ανοίγεις την προεπισκόπηση.':'Review each image file and its usage rights. The image loads from its external source when you open the preview.'}</p>
  {candidates.length<3&&<p role="status">{(search||restored)?(gr?`Επιστράφηκαν ${candidates.length} από τις 3 ζητούμενες εικόνες.`:`${candidates.length} of 3 requested images returned.`):(gr?'Αυτή η παλαιότερη εργασία δεν περιλαμβάνει αποτελέσματα αναζήτησης εικόνων. Μπορείς να καταχωρίσεις εικόνα από δική σου πηγή παρακάτω.':'This older work has no image search results. You can enter an image from your own source below.')}</p>}
  {canRestore&&<button type="button" disabled={restoring} onClick={restore}>{restoring
    ? (gr?'Ανάκτηση εικόνων…':'Retrieving images…')
    : (gr?'Ανάκτηση εικόνων από την πρώτη έρευνα · χωρίς χρέωση AI':'Retrieve images from the initial research · no AI charge')}</button>}
  {restoreFailed&&<p role="alert">{gr?'Η ανάκτηση εικόνων δεν ολοκληρώθηκε. Μπορείς να δοκιμάσεις ξανά.':'Image retrieval failed. You can try again.'}</p>}
  <div className="nyra-image-grid">{candidates.map((c,i)=><article key={c.image_url}>
   <h5>{gr?`Εικόνα ${i+1}`:`Image ${i+1}`}</h5>
   <p>{c.caption||(gr?'Χωρίς περιγραφή από την πηγή.':'No description returned by the source.')}</p>
   <p><a href={c.source_url} target="_blank" rel="noopener noreferrer">{gr?'Πηγή και έλεγχος δικαιωμάτων':'Source and rights review'}</a></p>
   <p>{gr?'Δικαίωμα χρήσης: μη επαληθευμένο.':'Usage rights: unverified.'}</p>
   {c.index_width&&c.index_height&&<small>{c.index_width} × {c.index_height} · {gr?'ένδειξη ευρετηρίου, χωρίς έλεγχο αρχείου':'search-index dimensions; file not verified'}</small>}
   <div className="nyra-actions">
    <button type="button" onClick={()=>setPreviews(p=>p.includes(c.image_url)?p.filter(u=>u!==c.image_url):[...p,c.image_url])}>{gr?'Προεπισκόπηση εικόνας':'Preview image'}</button>
    <button type="button" aria-pressed={selectedURL===c.image_url} onClick={()=>onSelect(c)}>{selectedURL===c.image_url?(gr?'Επιλεγμένη εικόνα':'Selected image'):(gr?'Επιλογή ως εξώφυλλο':'Choose as cover')}</button>
   </div>
   {previews.includes(c.image_url)&&!failed.includes(c.image_url)&&<img src={c.thumbnail_url||c.image_url} alt={c.caption} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(p=>[...p,c.image_url])} />}
   {failed.includes(c.image_url)&&<p role="status">{gr?'Η εξωτερική προεπισκόπηση δεν είναι διαθέσιμη. Άνοιξε τη σελίδα πηγής.':'External preview unavailable. Open the source page.'}</p>}
  </article>)}</div>
 </section>;
}
