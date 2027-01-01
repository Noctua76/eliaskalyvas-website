// Synthetic evidence atoms, deliberately independent of model-positive flags.
import {judged} from '../proposal-fixture.mjs';
import {directImpact,conditionalImpact} from './nyra-eligibility-cases.mjs';
export const sourceFor=t=>({url:t.reader_claim.source_url,title:'Synthetic claim source',reader_evidence:[{call_id:'synthetic-search',text:t.reader_claim.quote+'.'}]});
export function boundCase({subject='prescription fees',change='reduced charges',audience='eligible patients',when='today',status='current',id='health-current',condition='If approval is granted',gr=false}={}){
 const url='https://example.invalid/claim/'+id;
 const quote=status==='current'?`${subject} is available ${when} for ${audience} with ${change}`:status==='scheduled'?`${subject} will be available ${when} for ${audience} with ${change}`:`${condition}, ${audience} will then have ${subject} with ${change}`;
 const timing=status==='conditional'?condition:when;
 return judged({reader_claim:{subject,change,audience,when:timing,source_url:url,quote},title:status==='current'?`${subject}: ${change} for ${audience}`:`${subject}: when ${status==='conditional'?'could':'will'} ${audience} benefit?`,sector:'society',what_happened:quote,reader_importance:status==='conditional'?`${condition}, ${audience} will then have ${subject} with ${change}`:`${audience} ${status==='current'?'have':'will have'} ${subject} with ${change} ${when}`,proposed_opening:status==='current'?`What does ${subject} change for ${audience}?`:`When ${status==='conditional'?'could':'will'} ${subject} change ${change} for ${audience}?`,impact_status:status,impact_condition:status==='conditional'?condition:null,event_key:id,event_date:'2026-12-29',publication_date:'2026-12-29',discovery_window:'7_days',why_now:'A documented change for readers.',format:'signal',central_question:'What changes for readers?',provisional_thesis:'Practical consequences matter.',original_angle:'Reader impact.',counterargument:'Exceptions matter.',source_urls:[url]});
}
export const parkingBorrowed={...structuredClone(directImpact),event_key:'parking-borrowed',reader_claim:{...directImpact.reader_claim,quote:'Η χρέωση στάθμευσης τέθηκε σε ισχύ από σήμερα για οδηγούς με χαμηλότερη τιμή'}};
export const parkingMixedSource={...sourceFor(parkingBorrowed),reader_evidence:[{call_id:'synthetic-search',text:parkingBorrowed.reader_claim.quote+'. Το εισιτήριο λεωφορείου συζητήθηκε για τους δικαιούχους επιβάτες.'}]};
export const openedTraining={...structuredClone(conditionalImpact),event_key:'opened-training',title:'Άνοιξαν οι αιτήσεις κατάρτισης: τι πρέπει να γνωρίζεις;'};
export const generalClaimCases=[
 boundCase(),
 boundCase({subject:'electricity rebate',change:'lower bills',audience:'low-income households',id:'energy-current'}),
 boundCase({subject:'remote-work entitlement',change:'flexible hours',audience:'eligible employees',status:'conditional',condition:'If the agreement is ratified',id:'work-conditional'}),
 boundCase({subject:'school meal subsidy',change:'reduced meal costs',audience:'eligible pupils',when:'2030-01-15',status:'scheduled',id:'education-scheduled'}),
 boundCase({subject:'data export option',change:'direct access to records',audience:'registered users',id:'privacy-current'}),
];
