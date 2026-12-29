// Equivalence of the same HTTP resource only. Keep semantic query parameters,
// protocol, www, path case and trailing slash; never turn a new host into evidence.
const tracking=new Set(['fbclid','gclid','dclid','msclkid','mc_cid','mc_eid']);
export function sourceURLKey(value){
 try{
  if(typeof value!=='string'||value.length>4000)return null;
  const u=new URL(value);
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return null;
  if(!/^#[/!?]/.test(u.hash))u.hash='';
  const keep=u.search.slice(1).split('&').filter(pair=>{
   let key;try{key=decodeURIComponent(pair.split('=')[0].replaceAll('+',' '));}catch{return true;}
   return !/^utm_/i.test(key)&&!tracking.has(key.toLowerCase());
  }).join('&');
  u.search=keep?'?'+keep:'';
  return u.href;
 }catch{return null;}
}
export function sourceIndex(sources=[]){
 const index=new Map();
 for(const source of sources){const key=sourceURLKey(source?.url);if(key&&!index.has(key))index.set(key,source);}
 return index;
}
