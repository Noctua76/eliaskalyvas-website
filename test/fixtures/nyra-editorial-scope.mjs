// SYNTHETIC source assertions and editorial verdicts, not actual news or proof
// of a model's live judgment. Reuse the existing evidence/preview machinery.
import {boundCase,sourceFor} from './nyra-claim-cases.mjs';
const make=({sector,reason,...claim})=>({...boundCase(claim),sector,why_significant:reason});
export const scopeExamples=[
 make({id:'international-privacy',sector:'technology',subject:'device privacy controls',change:'greater control over device data',audience:'desktop users',reason:'Η διεθνής εξέλιξη αφορά την ιδιωτικότητα όσων χρησιμοποιούν ψηφιακά εργαλεία, χωρίς να τεκμαίρεται εφαρμογή κάποιου ξένου κανόνα στην Ελλάδα.'}),
 make({id:'greek-digital-exclusion',sector:'society',subject:'digital service rule',change:'exclusion from counter access',audience:'offline residents',reason:'Το ελληνικό παράδειγμα εξετάζει πώς η ψηφιοποίηση αποκλείει πολίτες από υπηρεσίες: κοινωνική συνέπεια με συγκεκριμένη τεχνολογική σύνδεση.'}),
 make({id:'business-mentoring',sector:'entrepreneurship',subject:'leadership training',change:'access to mentoring',audience:'new managers',reason:'Η πρόσβαση σε καθοδήγηση βοηθά νέους προϊσταμένους στις αποφάσεις της δουλειάς τους· δεν απαιτείται τεχνολογικό πρόσχημα.'}),
 make({id:'international-ai-hiring',sector:'work',subject:'AI hiring rule',change:'automated screening',audience:'job candidates',reason:'Η χρήση AI στις προσλήψεις στο εξωτερικό επηρεάζει την αξιολόγηση υποψηφίων· δεν προεξοφλείται ίδια εφαρμογή στην Ελλάδα.'}),
 make({id:'conditional-skills',sector:'education',subject:'digital skills programme',change:'access to training',audience:'eligible workers',status:'conditional',condition:'If approval is granted',reason:'Η πιθανή πρόσβαση σε ψηφιακές δεξιότητες αφορά επαγγελματική ανάπτυξη και παραμένει υπό την έγκριση που εκκρεμεί.'}),
];
export const outsideScope=[
 make({id:'unlinked-transport',sector:'society',subject:'bus fare reduction',change:'lower transport costs',audience:'eligible passengers',reason:'Ένα έξοδο μετακίνησης, χωρίς τεκμηριωμένη σύνδεση με τεχνολογία, επιχειρήσεις ή επαγγελματική ανάπτυξη.'}),
 make({id:'unlinked-health',sector:'society',subject:'clinic subsidy',change:'lower treatment costs',audience:'eligible patients',reason:'Μια αλλαγή υγείας χωρίς σύνδεση με τη θεματολογία της NYRA.'}),
].map(t=>({...t,editorial_checks:{...t.editorial_checks,signals_fit:false}}));
export const scopeSources=topics=>topics.map(sourceFor);
export const scopeData=(topics,index=0)=>({topics, recommendation:{topic_index:topics.length?index:null,reason:topics.length?'Η συγκεκριμένη συνέπεια δίνει στον αναγνώστη τον ισχυρότερο πρακτικό λόγο να διαβάσει.':null},no_topics_reason:topics.length?null:'Δεν προέκυψε τεκμηριωμένο θέμα εντός θεματολογίας.'});
