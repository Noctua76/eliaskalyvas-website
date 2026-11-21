import {hashJSON} from '../../lib/publication/contract.mjs';
import {verifyEvidence} from '../../lib/publication/runtime/acceptance-evidence.mjs';
import {signingKeySHA256} from '../../lib/publication/runtime/repository-policy.mjs';
const need=(v,c)=>{if(!v)throw Error(c)};
const MAIN='1111111111111111111111111111111111111111',TREE='2222222222222222222222222222222222222222';
export async function verifyCommittedInputs({context,state,operation,audit,owner,binding,now=Date.now()}){
 need(context.sourceSHA===MAIN&&context.treeSHA===TREE&&context.resourceId==='900000001'&&/^[a-f0-9]{64}$/.test(context.reviewSHA256),'G08_READBACK_CONTEXT');
 need(state.schema==='nyra.acceptance.db-renewal-state.v1'&&state.status==='complete'&&state.sessionId===context.sessionId&&state.repositoryTrustSHA256===context.repositoryTrustSHA256&&state.newLoginVerified===true&&state.oldLoginRejected===true,'G08_READBACK_COMMITTED_STATE');
 need(Array.isArray(state.usedSessionIds)&&state.usedSessionIds.filter(x=>x===context.sessionId).length===1,'G08_READBACK_SESSION_CONSUMPTION');
 need(Number.isFinite(Date.parse(state.completedAt))&&Date.parse(state.completedAt)<=now&&now<Date.parse(state.roleValidUntil),'G08_READBACK_COMMIT_CLOCK');
 need(operation.reviewSHA256===context.reviewSHA256&&operation.phase==='LEASE_READY'&&operation.ownerDecision?.decisionId===context.ownerDecisionId,'G08_READBACK_OPERATION');
 need(owner.keyId===context.ownerKey.id&&signingKeySHA256(owner.publicKey)===context.ownerKey.sha256&&!('d' in owner.publicKey),'G08_READBACK_SIGNER_PIN');
 const matches=audit.filter(x=>x.schema==='nyra.acceptance.db-renewal-audit.v1'&&x.status==='CREDENTIALS_VERIFIED'&&x.sessionId===state.sessionId&&x.approvalSHA256===state.approvalSHA256);
 need(matches.length===1,'G08_READBACK_UNAMBIGUOUS_AUDIT');const row=matches[0];
 need(row.providerResourceId==='900000001'&&row.targetSHA256===context.targetSHA256&&row.repositoryTrustSHA256===state.repositoryTrustSHA256&&hashJSON(row.ownerApproval)===state.approvalSHA256,'G08_READBACK_AUDIT_BINDING');
 const key=await crypto.subtle.importKey('jwk',owner.publicKey,'Ed25519',false,['verify']);
 const signed=await verifyEvidence(row.ownerApproval,{publicKey:key,keyId:owner.keyId});
 need(Object.keys(signed).sort().join(',')==='binding,expiresAt,governanceMode,issuedAt,ownerDecisionId,ownerId,repository,schema','G08_READBACK_SIGNED_FIELDS');
 need(signed.schema==='nyra.acceptance.db-renewal-approval.v1'&&signed.repository==='Noctua76/eliaskalyvas-website'&&signed.ownerId==='217035723'&&signed.governanceMode==='SINGLE_OWNER'&&signed.ownerDecisionId===context.ownerDecisionId&&hashJSON(signed.binding)===hashJSON(binding),'G08_READBACK_SIGNED_BINDING');
 need(binding.sessionId===state.sessionId&&binding.targetSHA256===context.targetSHA256&&binding.providerResourceId==='900000001'&&binding.startsAt===state.startsAt&&binding.endsAt===state.endsAt,'G08_READBACK_MACHINE_SESSION');
 need(Date.parse(signed.issuedAt)<=Date.parse(row.observedAt)&&Date.parse(row.observedAt)<=Date.parse(state.completedAt),'G08_READBACK_HISTORICAL_ORDER');
 return {marker:'NYRA_G08_COMMITTED_SIGNED_EVIDENCE_VERIFIED',sourceSHA:MAIN,treeSHA:TREE,reviewSHA256:context.reviewSHA256,sessionId:state.sessionId,ownerDecisionId:context.ownerDecisionId,
  committed:true,signedOwnerApprovalVerified:true,roleLoginsVerified:true,oldPasswordsRejected:true,
  approvalSHA256:state.approvalSHA256,repositoryTrustSHA256:state.repositoryTrustSHA256,completedAt:state.completedAt,
  historicalSignatureVerificationOnly:true,authorizationConferred:false,
  signedOwnerApproval:row.ownerApproval,committedState:state,auditRecord:row,hostWrites:0};
}
