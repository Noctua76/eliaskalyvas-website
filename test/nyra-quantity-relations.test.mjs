import test from 'node:test';
import assert from 'node:assert/strict';
import {quantitativeIssues} from '../supabase/functions/nyra-api/lib/claim-quantities.mjs';
const claim={subject:'electricity rebate',change:'lower bills'};
const verify=(shown,source,c=claim)=>quantitativeIssues(shown,source,c);
test('a percentage cannot migrate from another metric to the main reduction',()=>{
 const s='The electricity rebate offers lower bills by 10%, with a fee of 20%';
 assert.deepEqual(verify('Electricity rebate: bills lower by 10%',s),[]);
 assert(verify('Electricity rebate: bills lower by 20%',s).includes('QUANTITY_NOT_BOUND_TO_SOURCE_RELATION'));
});
test('same-category quantities keep their metric qualifier rather than exchanging electricity and water bills',()=>{
 const s='Lower electricity bills by 10%, with lower water bills by 20%',c={subject:'electricity rebate',change:'lower electricity bills'};
 assert.deepEqual(verify('Electricity bills lower by 10%',s,c),[]);
 assert(verify('Electricity bills lower by 20%',s,c).length);
});
test('currency, physical units, percentage points and rate denominators cannot be replaced',()=>{
 for(const [source,good,bad,c]of [
  ['Lower fees by €30, with a surcharge of $30','Fees lower by 30 EUR','Fees lower by $30',{subject:'clinic subsidy',change:'lower fees'}],
  ['Storage is available at 20 GB, with a fee of €20','Storage is available at 20 GB','Storage is available at 20 MB',{subject:'storage option',change:'storage'}],
  ['The rate is lower by 10 percentage points','The rate is lower by 10 percentage points','The rate is lower by 10%',{subject:'rate',change:'lower rate'}],
  ['The fee is €20 per month','The fee is 20 EUR monthly','The fee is €20 per year',{subject:'fee',change:'fee'}],
 ]){assert.deepEqual(verify(good,source,c),[],source);assert(verify(bad,source,c).length,bad);}
});
test('comparison bases, starting/ending values and upper bounds stay attached to the number',()=>{
 const s='Bills are lower by 10% compared to previous income',c={subject:'bill rebate',change:'lower bills'};
 assert.deepEqual(verify('Bills are lower by 10% relative to prior income',s,c),[]);
 assert(verify('Bills are lower by 10% compared to previous salary',s,c).length);
 const levels='The fee changes from €100 to €90',levelClaim={subject:'fee',change:'fee'};
 assert.deepEqual(verify('The fee changes from 100 EUR to 90 EUR',levels,levelClaim),[]);
 assert(verify('The fee changes from €90 to €100',levels,levelClaim).length);
 assert(verify('The fee is €20','The fee is up to €20',levelClaim).length);
});
test('decimal comma and trailing zero paraphrases retain exact value while ambiguous separators fail closed',()=>{
 assert.deepEqual(verify('Bills lower by 10,50%','Bills lower by 10.5%'),[]);
 assert(verify('Bills lower by 1,000%','Bills lower by 1.0%').length);
});
test('a numeric consequence needs its unit; an actual bound entity version remains an entity',()=>{
 assert(verify('Bills lower by 20','Bills lower by 10%, with a fee of 20%').includes('QUANTITY_UNIT_REQUIRED'));
 assert.deepEqual(verify('Synthetic topic 20: lower fees','Synthetic topic 20 has lower fees',{subject:'Synthetic topic 20',audience:'patients',change:'lower fees'}),[]);
});
