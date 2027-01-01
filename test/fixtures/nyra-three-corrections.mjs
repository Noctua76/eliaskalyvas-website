// Exactly three synthetic source/card pairs. No actual news or provider calls.
import {boundCase,sourceFor} from './nyra-claim-cases.mjs';
const correct=(options,quote)=>{
 const t=boundCase(options);t.reader_claim.quote=quote;t.what_happened=quote;t.why_now=quote;return t;
};
const uk=correct({subject:'AI hiring rule',change:'access to appeal',audience:'job candidates',id:'three-uk-rule'},'The AI hiring rule is available today in the United Kingdom for job candidates with access to appeal');
uk.why_significant='Το παράδειγμα από το Ηνωμένο Βασίλειο ενδιαφέρει τους αναγνώστες στην Ελλάδα ως ζήτημα διαφάνειας στις προσλήψεις.';
const amounts=correct({subject:'digital tariff',change:'lower bills',audience:'households',id:'three-recipient-discount'},'The digital tariff is available today for households with lower bills by 10% for households, lower bills by 20% for businesses');
amounts.title='Digital tariff: lower bills by 10% for households';
const dates=correct({subject:'digital training benefit',change:'access to training',audience:'eligible workers',status:'scheduled',when:'2027-02-01',id:'three-application-date'},'The digital training benefit will be available on 2027-02-01 for eligible workers with access to training, applications for the digital training benefit open on 2027-01-10');
dates.title='Digital training benefit: access to training will be available on 2027-02-01 for eligible workers';
const wrong=(t,field,value)=>({...structuredClone(t),[field]:value});
export const threeCorrections=[
 {name:'UK rule does not establish Greek applicability in the visible rationale',field:'why_significant',code:'CARD_JURISDICTION_NOT_BOUND_TO_SOURCE',good:uk,bad:wrong(uk,'why_significant','Ο κανόνας προσλήψεων με AI ισχύει ήδη στην Ελλάδα για τους υποψηφίους.')},
 {name:'household reduction keeps its own 10%, not the business 20%',field:'title',code:'QUANTITY_NOT_BOUND_TO_SOURCE_RELATION',good:amounts,bad:wrong(amounts,'title','Digital tariff: lower bills by 20% for households')},
 {name:'application opening does not become the benefit start date',field:'title',code:'CARD_DATE_EVENT_NOT_BOUND_TO_SOURCE',good:dates,bad:wrong(dates,'title','Digital training benefit: access to training will be available on 2027-01-10 for eligible workers')},
].map(c=>({...c,sources:[sourceFor(c.good)]}));
