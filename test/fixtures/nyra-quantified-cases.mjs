// Independent synthetic source observations; no search, enrichment or provider.
import {boundCase,sourceFor} from './nyra-claim-cases.mjs';
import {generalClaimCases} from './nyra-claim-cases.mjs';
import {directImpact} from './nyra-eligibility-cases.mjs';
const make=({subject,change,extra='',id,audience='eligible households'})=>{
 const t=boundCase({subject,change,audience,id});
 const main=`${subject} is available today for ${audience} with ${change}`;
 t.reader_claim.quote=main+extra;t.what_happened=main+'.';t.why_now=main+'.';
 t.proposed_opening=`What does ${subject} mean for ${audience} with ${change} today?`;
 return t;
};
export const percentageTopic=make({subject:'electricity rebate',change:'lower bills by 10%',extra:', with a separate fee of 20%',id:'quantified-energy'});
export const qualifiedMetricTopic=make({subject:'electricity rebate',change:'lower electricity bills by 10%',extra:', with lower water bills by 20%',id:'quantified-same-metric'});
export const currencyTopic=make({subject:'clinic subsidy',change:'lower fees by €30',extra:', with a surcharge of $30',id:'quantified-currency',audience:'eligible patients'});
export const rateTopic=make({subject:'clinic subsidy',change:'lower fees by €30 per month',extra:', with a surcharge of €30 per year',id:'quantified-denominator',audience:'eligible patients'});
export const basisTopic=make({subject:'household rebate',change:'lower bills by 10% compared to previous net income',extra:', with a fee of 20% on previous gross income',id:'quantified-comparison'});
export const decimalTopic=make({subject:'electricity rebate',change:'lower bills by 10.5%',extra:', with a separate fee of 20%',id:'quantified-decimal'});
export const levelTopic=make({subject:'clinic fee',change:'fees from €100 to €90',id:'quantified-baseline',audience:'eligible patients'});

export const greekPercentageTopic=structuredClone(directImpact);
greekPercentageTopic.reader_claim.change='πληρώνουν λιγότερα κατά 10%';greekPercentageTopic.reader_claim.quote='Στο εισιτήριο λεωφορείου οι δικαιούχοι επιβάτες πληρώνουν λιγότερα κατά 10% από σήμερα καθώς τέθηκε σε ισχύ η μειωμένη τιμή, με χρέωση 20%';
Object.assign(greekPercentageTopic,{title:'Εισιτήριο λεωφορείου: μείωση κατά 10% για τους δικαιούχους επιβάτες',reader_importance:'Οι δικαιούχοι επιβάτες στο εισιτήριο λεωφορείου πληρώνουν λιγότερα κατά 10% από σήμερα.',proposed_opening:'Τι αλλάζει για τους δικαιούχους επιβάτες στο εισιτήριο λεωφορείου με μείωση κατά 10%;',what_happened:greekPercentageTopic.reader_claim.quote,why_now:greekPercentageTopic.reader_claim.quote});
export const approvedDateTopic=boundCase({subject:'training applications',change:'free training',audience:'eligible employees',when:'2030-01-15',status:'conditional',condition:'If approval is granted',id:'dated-pending'});
const conditionalQuote='If approval is granted, training applications will be available on 2030-01-15 for eligible employees with free training';
Object.assign(approvedDateTopic,{title:conditionalQuote,proposed_opening:conditionalQuote+'.',what_happened:conditionalQuote+'.',why_now:conditionalQuote+'.',reader_importance:conditionalQuote+'.'});
approvedDateTopic.reader_claim.when='2030-01-15';approvedDateTopic.reader_claim.quote=conditionalQuote;
export const definiteDateTopic=boundCase({subject:'school meal subsidy',change:'reduced meal costs',audience:'eligible pupils',when:'2030-01-15',status:'scheduled',id:'dated-definite'});
definiteDateTopic.why_now=definiteDateTopic.what_happened;

const bad=(base,field,text,name)=>{const topic=structuredClone(base);topic[field]=text;return {name,field,topic,sources:[sourceFor(base)]};};
export const quantifiedFailures=[
 bad(greekPercentageTopic,'title','Εισιτήριο λεωφορείου: μείωση κατά 20% για τους δικαιούχους επιβάτες','greek-percentage-borrowed-from-charge'),
 bad(percentageTopic,'title','Electricity rebate: bills lower by 20% for eligible households','percentage-borrowed-from-fee'),
 bad(qualifiedMetricTopic,'title','Electricity rebate: electricity bills lower by 20% for eligible households','percentage-borrowed-from-water-bill'),
 bad(currencyTopic,'title','Clinic subsidy: fees lower by $30 for eligible patients','currency-borrowed-from-surcharge'),
 bad(rateTopic,'proposed_opening','The clinic subsidy means fees lower by €30 per year for eligible patients.','rate-denominator-swapped'),
 bad(basisTopic,'title','Household rebate: bills lower by 10% compared to previous gross income','comparison-basis-swapped'),
 bad(levelTopic,'title','Clinic fee: fees from €90 to €100 for eligible patients','baseline-and-result-swapped'),
 bad(percentageTopic,'title','Electricity rebate: bills lower by 10 percentage points','percent-versus-points'),
 bad(approvedDateTopic,'title','Training applications could offer free training on 2030-01-15','dated-title-drops-approval'),
 bad(approvedDateTopic,'proposed_opening','Training applications may be available on 2030-01-15 for eligible employees.','dated-opening-drops-approval'),
 bad(approvedDateTopic,'what_happened','Training applications will be available on 2030-01-15 for eligible employees with free training.','dated-summary-drops-approval'),
 bad(approvedDateTopic,'why_now','Training applications could offer free training on 2030-01-15 for eligible employees.','dated-why-now-drops-approval'),
 bad(percentageTopic,'why_now',percentageTopic.why_now+' The electricity rebate means bills lower by 20% for eligible households today.','wrong-number-in-second-why-now-sentence'),
 bad(percentageTopic,'what_happened',percentageTopic.what_happened+' The electricity rebate means bills lower by 20% for eligible households today.','wrong-number-in-second-summary-sentence'),
 bad(percentageTopic,'why_now','The electricity rebate means bills lower by 20% for eligible households today.','wrong-number-only-in-why-now'),
 bad(generalClaimCases[0],'why_now','Prescription fees mean higher charges for eligible patients today.','opposite-result-only-in-why-now'),
 bad(generalClaimCases[1],'why_now','The electricity rebate offers lower bills for pensioners today.','wrong-audience-only-in-why-now'),
 bad(approvedDateTopic,'why_now','Training applications are now available for eligible employees.','present-access-only-in-why-now'),
];
const mislabeled=structuredClone(approvedDateTopic);mislabeled.impact_status='scheduled';mislabeled.impact_condition=null;
quantifiedFailures.push({name:'approval-date-mislabeled-scheduled',field:'impact_status',topic:mislabeled,sources:[sourceFor(approvedDateTopic)]});
export const quantifiedParaphrases=[greekPercentageTopic,percentageTopic,qualifiedMetricTopic,currencyTopic,rateTopic,basisTopic,levelTopic,approvedDateTopic,definiteDateTopic].map(topic=>({topic:structuredClone(topic),sources:[sourceFor(topic)]}));
const decimal=structuredClone(decimalTopic);decimal.title='Electricity rebate: bills lower by 10,50% for eligible households';quantifiedParaphrases.push({topic:decimal,sources:[sourceFor(decimalTopic)]});
const monthly=structuredClone(rateTopic);monthly.title='Clinic subsidy: fees lower by 30 EUR monthly for eligible patients';quantifiedParaphrases.push({topic:monthly,sources:[sourceFor(rateTopic)]});

const linkedPending=sourceFor(definiteDateTopic);linkedPending.reader_evidence[0].text+=' The school meal subsidy with reduced meal costs requires approval.';
quantifiedFailures.push({name:'same-change-approval-in-another-source-sentence',field:'reader_claim.quote',topic:structuredClone(definiteDateTopic),sources:[linkedPending]});
const unrelatedPending=sourceFor(definiteDateTopic);unrelatedPending.reader_evidence[0].text+=' The parking charge requires approval.';
quantifiedParaphrases.push({topic:structuredClone(definiteDateTopic),sources:[unrelatedPending]});
