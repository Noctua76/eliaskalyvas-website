// The SDK owns persistence, refresh locking and provider expiry. No passwords are
// stored here, and a cached session alone never admits the private workspace.
export const OWNER_AUTH_OPTIONS = Object.freeze({persistSession:true,autoRefreshToken:true,detectSessionInUrl:false});
const clients=new Map();
export function ownerClient(createClient,url,key){
 const cacheKey=JSON.stringify([url,key]);
 if(!clients.has(cacheKey))clients.set(cacheKey,createClient(url,key,{auth:{...OWNER_AUTH_OPTIONS}}));
 return clients.get(cacheKey);
}
export function transientAuthError(error){
 return ['AuthRetryableFetchError','TimeoutError'].includes(error?.name)||error instanceof TypeError||error?.status===429||Number(error?.status)>=500;
}
export function createOwnerSessionController({client,checkIdentity,loadPrivate,onState,defer=setTimeout,cancel=clearTimeout}){
 let active=false,epoch=0,timer=null,running=false,queued=false,subscription=null,loadedOwner=null,mfaOwner=null;
 const emit=state=>{if(active)onState(state);};
 const clear=stage=>{loadedOwner=null;mfaOwner=null;emit({stage,clear:true});};
 async function validate(){
  if(!active||running)return;
  running=true;queued=false;const version=epoch;
  const current=()=>active&&version===epoch;
  try{
   const {data,error}=await client.auth.getSession();if(error)throw error;
   if(!current())return;
   if(!data.session){clear('login');return;}
   const user=await client.auth.getUser();if(user.error)throw user.error;
   if(!current())return;
   if(!user.data?.user?.id)throw Object.assign(new Error('UNAUTHORIZED'),{status:401});
   const identity=await checkIdentity(data.session.access_token);
   if(!current())return;
   if(identity.id!==user.data.user.id)throw Object.assign(new Error('FORBIDDEN'),{status:403});
   const assurance=await client.auth.mfa.getAuthenticatorAssuranceLevel();if(assurance.error)throw assurance.error;
   if(!current())return;
   if(!identity.mfa||assurance.data?.currentLevel!=='aal2'){
    if(mfaOwner===identity.id)emit({stage:'mfa'});
    else{clear('mfa');mfaOwner=identity.id;}
    return;
   }
   const payload=loadedOwner===identity.id?undefined:await loadPrivate(data.session.access_token);
   if(!current())return;
   loadedOwner=identity.id;mfaOwner=null;emit({stage:'ready',session:data.session,payload});
  }catch(error){
   if(!current())return;
   if(transientAuthError(error)){clear('retry');emit({stage:'retry',error,clear:true});}
   else{
    // Outside onAuthStateChange: never await another Auth call inside its lock.
    clear('login');emit({stage:'login',error,clear:true});
    if(error?.status===401||error?.status===403||['session_not_found','refresh_token_not_found','refresh_token_already_used'].includes(error?.code))await client.auth.signOut({scope:'local'});
   }
  }finally{
   running=false;if(active&&queued)schedule();
  }
 }
 function schedule(){
  if(!active)return;
  if(running){queued=true;return;}
  if(timer!==null)return;
  timer=defer(()=>{timer=null;void validate();},0);
 }
 function changed(event){
  if(!active)return;
  if(event==='SIGNED_OUT'){epoch++;queued=false;clear('login');return;}
  if(['INITIAL_SESSION','SIGNED_IN','TOKEN_REFRESHED','MFA_CHALLENGE_VERIFIED','USER_UPDATED'].includes(event)){
   epoch++;schedule();
  }
 }
 return {
  start(){if(active)return;active=true;emit({stage:'restoring'});subscription=client.auth.onAuthStateChange(changed).data.subscription;schedule();},
  check(){epoch++;schedule();},
  forget(){epoch++;queued=false;if(timer!==null)cancel(timer);timer=null;clear('login');},
  stop(){active=false;epoch++;queued=false;if(timer!==null)cancel(timer);timer=null;subscription?.unsubscribe();subscription=null;},
 };
}
