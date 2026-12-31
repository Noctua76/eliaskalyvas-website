// All events, sources and search snippets here are synthetic acceptance data.
import {readerTopics} from './nyra-reader-preview.mjs';
const source=(url,text)=>({url,title:'Synthetic source',reader_evidence:[{call_id:'synthetic-search',text}]});
export const meeting={...structuredClone(readerTopics[1]),event_key:'synthetic-discussion-only',
 title:'Εισιτήρια λεωφορείου: τι αλλάζει μετά τη συνεδρίαση;',
 what_happened:'Το συμβούλιο συζήτησε τις τιμές των εισιτηρίων χωρίς να λάβει απόφαση.',
 reader_importance:'Οι επιβάτες θα έχουν ευκολότερη πρόσβαση σε φθηνότερη μετακίνηση μετά τη συνεδρίαση.',
 source_urls:['https://example.invalid/fixtures/ticket-discussion']};
export const falseAvailability={...structuredClone(readerTopics[2]),event_key:'synthetic-false-availability',
 reader_importance:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις, οι ενδιαφερόμενοι μπορούν ήδη να υποβάλουν αίτηση ανεξάρτητα από την έγκριση.'};
export const directImpact=structuredClone(readerTopics[1]);
export const conditionalImpact=structuredClone(readerTopics[2]);
export const eligibilitySources=[
 source(meeting.source_urls[0],'Το συμβούλιο συζήτησε τις τιμές των εισιτηρίων. Δεν ελήφθη απόφαση ούτε τεκμηριώθηκε συνέπεια για τους επιβάτες.'),
 source(directImpact.source_urls[0],'Η νέα μειωμένη τιμή εισιτηρίου τέθηκε σε ισχύ σήμερα. Οι επιλέξιμοι επιβάτες πληρώνουν λιγότερα για τη μετακίνηση με λεωφορείο.'),
 source(conditionalImpact.source_urls[0],'Το πρόγραμμα κατάρτισης χρειάζεται πρώτα έγκριση και άνοιγμα αιτήσεων. Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις, οι επιλέξιμοι άνεργοι θα μπορούν να διεκδικήσουν δωρεάν επανακατάρτιση. Οι αιτήσεις δεν είναι ακόμη διαθέσιμες.'),
];
export const eligibilityData=(topics,index=0)=>({topics:structuredClone(topics),recommendation:{topic_index:index,reason:'Synthetic model recommendation deliberately includes the candidate under test.'},no_topics_reason:null});
export const searchResponse=d=>({status:'completed',usage:{input_tokens:100,output_tokens:100},output:[
 {type:'web_search_call',id:'synthetic-search',status:'completed',action:{type:'search',sources:eligibilitySources.map(({url,title})=>({url,title}))},results:eligibilitySources.flatMap(s=>s.reader_evidence.map(e=>({type:'text_result',url:s.url,snippet:e.text})))},
 {type:'message',content:[{type:'output_text',text:JSON.stringify(d),annotations:[]}]},
]});
