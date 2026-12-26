import React, { useEffect, useState } from 'react';
import { imageCandidates } from '../../supabase/functions/nyra-api/lib/image-search.mjs';

export default function NyraImageCandidates({ gr, search, identity, selectedURL, onSelect }) {
 const [previews,setPreviews]=useState([]),[failed,setFailed]=useState([]);
 useEffect(()=>{setPreviews([]);setFailed([]);},[identity]);
 const candidates=imageCandidates(search);
 return <section className="nyra-image-search" aria-label={gr?'Προτεινόμενες εικόνες εξωφύλλου':'Suggested cover images'}>
  <h4>{gr?'Επιλογή μίας εικόνας εξωφύλλου':'Choose one cover image'}</h4>
  <p>{gr?'Οι εικόνες προέρχονται από αποτελέσματα αναζήτησης. Η άδεια χρήσης και το αρχείο κάθε εικόνας χρειάζονται έλεγχο. Η προεπισκόπηση φορτώνει εικόνα από εξωτερικό ιστότοπο μόνο όταν την επιλέξεις.':'Images come from search results. Each image’s usage rights and file need verification. Preview loads an image from an external website only when requested.'}</p>
  {candidates.length<3&&<p role="status">{search?(gr?`Επιστράφηκαν ${candidates.length} από τις 3 ζητούμενες εικόνες.`:`${candidates.length} of 3 requested images returned.`):(gr?'Αυτή η παλαιότερη εργασία δεν περιλαμβάνει αποτελέσματα αναζήτησης εικόνων. Μπορείς να καταχωρίσεις εικόνα από δική σου πηγή παρακάτω.':'This older work has no image search results. You can enter an image from your own source below.')}</p>}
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
