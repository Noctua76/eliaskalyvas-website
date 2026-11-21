import {hashJSON} from '../../lib/publication/contract.mjs';
import {verifyEvidence,evidenceSigner} from '../../lib/publication/runtime/acceptance-evidence.mjs';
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
 return {marker:'NYRA_G08_COMMITTED_OWNER_APPROVAL_VERIFIED',sourceSHA:MAIN,treeSHA:TREE,reviewSHA256:context.reviewSHA256,sessionId:state.sessionId,ownerDecisionId:context.ownerDecisionId,
  committed:true,signedOwnerApprovalVerified:true,roleLoginsVerified:true,oldPasswordsRejected:true,
  approvalSHA256:state.approvalSHA256,repositoryTrustSHA256:state.repositoryTrustSHA256,completedAt:state.completedAt,
  historicalSignatureVerificationOnly:true,authorizationConferred:false,
  signedOwnerApproval:row.ownerApproval,committedState:state,auditRecord:row,hostWrites:0};
}
export async function attestCommittedProof({proof,context,scope,scopeSHA256,brokerPublic,brokerPrivate,now=Date.now()}){
 need(scope.schema==='nyra.stage3g.g08-commit-attestation-scope.v1'&&scope.kind==='g08-commit-attestation'&&scope.approved===false&&scope.nonPublishing===true&&scope.signingOperations===1&&scope.hostWrites===0,'G08_ATTESTATION_SCOPE_LIMITS');
 for(const [a,b] of [['sourceSHA','sourceSHA'],['treeSHA','treeSHA'],['resourceId','resourceId'],['targetSHA256','targetSHA256'],['reviewSHA256','reviewSHA256'],['sessionId','sessionId'],['ownerDecisionId','ownerDecisionId']])need(scope[a]===context[b],'G08_ATTESTATION_SCOPE_CONTEXT');
 need(scope.maximumProtectedSeconds===900&&Date.parse(scope.notBefore)<=now&&now<Date.parse(scope.notAfter)&&Date.parse(scope.notAfter)-Date.parse(scope.notBefore)<=900000&&scope.notAfter===context.protectedDeadline,'G08_ATTESTATION_ORIGINAL_WINDOW');
 need(scope.renewalScopeSHA256===context.renewalScopeSHA256&&scopeSHA256===context.attestationScopeSHA256&&/^[a-f0-9]{64}$/.test(scopeSHA256),'G08_ATTESTATION_EXACT_OWNER_SCOPE');
 need(proof.committed===true&&proof.signedOwnerApprovalVerified===true&&proof.roleLoginsVerified===true&&proof.oldPasswordsRejected===true&&proof.sessionId===scope.sessionId&&/^[a-f0-9]{64}$/.test(proof.committedStateSHA256),'G08_ATTESTATION_COMMIT_REQUIRED');
 need(brokerPublic.keyId===scope.brokerKey.id&&brokerPrivate.keyId===scope.brokerKey.id&&!('d' in brokerPublic.publicKey)&&signingKeySHA256(brokerPublic.publicKey)===scope.brokerKey.sha256&&signingKeySHA256(brokerPrivate.publicKey)===scope.brokerKey.sha256,'G08_ATTESTATION_EXISTING_BROKER_PIN');
 const key=await crypto.subtle.importKey('jwk',brokerPrivate.privateKey,'Ed25519',false,['sign']);
 const record={schema:'nyra.stage3g.g08-commit-attestation.v1',sourceSHA:scope.sourceSHA,treeSHA:scope.treeSHA,resourceId:scope.resourceId,targetSHA256:scope.targetSHA256,reviewSHA256:scope.reviewSHA256,sessionId:scope.sessionId,ownerDecisionId:scope.ownerDecisionId,renewalScopeSHA256:scope.renewalScopeSHA256,attestationScopeSHA256:scopeSHA256,committedStateSHA256:proof.committedStateSHA256,approvalSHA256:proof.approvalSHA256,auditRecordSHA256:hashJSON(proof.auditRecord),completedAt:proof.completedAt,observedAt:new Date(now).toISOString(),nativeCommitVerified:true,newLoginVerified:true,oldLoginRejected:true,nonPublishing:true};
 const envelope=await evidenceSigner({privateKey:key,publicKeyId:brokerPublic.keyId})(record);
 const pub=await crypto.subtle.importKey('jwk',brokerPublic.publicKey,'Ed25519',false,['verify']);
 need(hashJSON(await verifyEvidence(envelope,{publicKey:pub,keyId:brokerPublic.keyId}))===hashJSON(record),'G08_ATTESTATION_SELF_READBACK');
 return {envelope,brokerPublicKey:brokerPublic.publicKey,brokerKeyId:brokerPublic.keyId,signedCommitAttestationVerified:true,signingOperations:1,newSignerCreated:false,authorizationConferred:false};
}
