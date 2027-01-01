// Synthetic field mutations. The source observations and correct reader sentence
// are held fixed: only the headline, opening or summary changes.
import {generalClaimCases,sourceFor} from './nyra-claim-cases.mjs';
import {directImpact,conditionalImpact} from './nyra-eligibility-cases.mjs';
const copy=structuredClone;
export const fieldFailures=[
 [directImpact,'title','Το εισιτήριο λεωφορείου αυξάνεται για τους δικαιούχους επιβάτες.','opposite-fare-effect'],
 [generalClaimCases[0],'title','Prescription fees: higher charges for eligible patients.','opposite-health-effect'],
 [generalClaimCases[0],'title','Prescription fees: more charges for eligible patients.','opposite-effect-with-more'],
 [generalClaimCases[1],'proposed_opening','The electricity rebate offers lower bills for pensioners today.','wrong-energy-audience'],
 [generalClaimCases[0],'proposed_opening','Prescription fees mean lower charges for eligible employees today.','wrong-health-audience'],
 [generalClaimCases[2],'what_happened','The remote-work entitlement will provide flexible hours for eligible employees.','pending-work-as-certain'],
 [conditionalImpact,'what_happened','Οι αιτήσεις κατάρτισης θα παρέχουν σίγουρα δωρεάν επανακατάρτιση στους επιλέξιμους ανέργους.','pending-training-as-certain'],
 [conditionalImpact,'what_happened','Οι αιτήσεις κατάρτισης είναι διαθέσιμες για τους επιλέξιμους ανέργους.','pending-training-as-current'],
 [generalClaimCases[4],'proposed_opening','The data export option blocks direct access to records for registered users.','opposite-privacy-effect'],
 [generalClaimCases[0],'title','Prescription fees: reduced charges for eligible patients tomorrow.','wrong-effective-time'],
 [generalClaimCases[2],'what_happened','The remote-work entitlement will provide flexible hours before the agreement is ratified.','reversed-prerequisite'],
 [generalClaimCases[0],'title','Prescription fees do not mean reduced charges for eligible patients.','negated-supported-effect'],
 [generalClaimCases[2],'what_happened','If the agreement is ratified, the remote-work entitlement could offer flexible hours. Eligible employees can already get flexible hours through the remote-work entitlement.','condition-cannot-cover-next-sentence'],
].map(([base,field,text,name])=>{const topic=copy(base);topic[field]=text;return {name,field,topic,sources:[sourceFor(base)]};});

export const fieldParaphrases=[
 [generalClaimCases[0],{
  title:'Prescription charges: lower costs for qualifying patients',
  proposed_opening:'Eligible patients pay less for prescription fees today.',
  what_happened:'Prescription fees now mean smaller costs for qualifying patients.',
 }],
 [generalClaimCases[1],{
  title:'Electricity rebate: cheaper bills for low-income households',
  proposed_opening:'Low-income households pay less with the electricity rebate today.',
  what_happened:'The electricity rebate now means reduced costs for low-income households.',
 }],
 [generalClaimCases[2],{
  title:'Remote-work entitlement: could eligible staff get flexible hours?',
  proposed_opening:'If the agreement is ratified, eligible workers could get flexible hours through the remote-work entitlement.',
  what_happened:'The remote-work entitlement may offer flexible hours for qualifying employees, subject to ratification of the agreement.',
 }],
 [directImpact,{
  title:'Το εισιτήριο λεωφορείου γίνεται φθηνότερο για τους δικαιούχους επιβάτες',
  proposed_opening:'Για τους δικαιούχους επιβάτες, το εισιτήριο λεωφορείου κοστίζει πλέον λιγότερο.',
  what_happened:'Το εισιτήριο λεωφορείου έχει χαμηλότερη τιμή για τους δικαιούχους επιβάτες από σήμερα.',
 }],
 [conditionalImpact,{
  title:'Αιτήσεις κατάρτισης: ποιοι θα μπορούσαν να έχουν δωρεάν επανακατάρτιση;',
  proposed_opening:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις, οι επιλέξιμοι άνεργοι θα μπορούσαν να υποβάλουν αιτήσεις κατάρτισης για δωρεάν επανακατάρτιση.',
  what_happened:'Οι αιτήσεις κατάρτισης ενδέχεται να δώσουν στους επιλέξιμους ανέργους δωρεάν επανακατάρτιση, εφόσον εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις.',
 }],
].map(([base,fields])=>({topic:{...copy(base),...fields},sources:[sourceFor(base)]}));
