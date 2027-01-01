// SYNTHETIC editorial fixtures, including the Owner's illustrative Claude angle.
// These are not verified news reports, live search results or licence assertions.
import {judged,supportedSources} from '../proposal-fixture.mjs';
const base={event_date:'2026-12-29',publication_date:'2026-12-29',discovery_window:'7_days',format:'signal',central_question:'Τι αλλάζει πρακτικά για τον αναγνώστη;',provisional_thesis:'Η σημασία μιας εξέλιξης κρίνεται από τις συνέπειές της για τον άνθρωπο.',original_angle:'Από την ανακοίνωση στην καθημερινή εμπειρία.',counterargument:'Χρειάζεται προσοχή στους περιορισμούς και στις εξαιρέσεις.'};
export const readerTopics=[
 judged({...base,reader_claim:null,sector:'ai',event_key:'synthetic-claude-device-check',
  title:'Τι μπορεί να μάθει μια εφαρμογή AI για τον υπολογιστή σου; Η περίπτωση του Claude',
  reader_importance:'Αν χρησιμοποιείς εφαρμογές AI στον υπολογιστή σου, η δοκιμή του Claude Desktop δείχνει ποια στοιχεία συσκευής μπορεί να συλλέξει μια εφαρμογή σε έναν έλεγχο για απάτη.',
  proposed_opening:'Αν μια εφαρμογή ελέγχει τη συσκευή σου για να αποτρέψει απάτες, πώς μαθαίνεις ποια στοιχεία συλλέγει;',
  what_happened:'Συνθετικό παράδειγμα: έλεγχος στοιχείων συσκευής σε εφαρμογή AI, για δοκιμή της συντακτικής προσέγγισης. Δεν παρουσιάζεται ως επαληθευμένη είδηση για το Claude.',
  why_now:'Το παράδειγμα εξετάζει την ενημέρωση του χρήστη όταν γίνεται έλεγχος της συσκευής.',
  who_affected:'Χρήστες εφαρμογών AI σε προσωπικό υπολογιστή.',why_significant:'Η πρόσβαση σε στοιχεία συσκευής αφορά την ιδιωτικότητα του χρήστη.',
  headline_rationale:'Ξεκινά από μια κατανοητή απορία του χρήστη, με συγκεκριμένο παράδειγμα.',
  source_urls:['https://example.invalid/fixtures/claude-device-check']}),
 judged({...base,reader_claim:null,sector:'society',event_key:'synthetic-bus-ticket-reduction',
  title:'Φθηνότερο εισιτήριο λεωφορείου: ποιοι πληρώνουν λιγότερα από σήμερα;',
  reader_importance:'Οι δικαιούχοι της νέας μειωμένης τιμής πληρώνουν από σήμερα λιγότερα για την καθημερινή τους μετακίνηση με το λεωφορείο.',
  proposed_opening:'Πόσο αλλάζει το μηνιαίο κόστος μετακίνησης όταν μειώνεται το εισιτήριο; Το πρώτο που χρειάζεται να δεις είναι αν δικαιούσαι τη νέα τιμή.',
  what_happened:'Συνθετικό μη τεχνολογικό παράδειγμα: τέθηκε σε ισχύ μειωμένη τιμή εισιτηρίου για συγκεκριμένη κατηγορία επιβατών.',
  why_now:'Η αλλαγή ισχύει ήδη, οπότε ο επιβάτης μπορεί να ελέγξει άμεσα αν τον αφορά.',
  who_affected:'Επιβάτες που ανήκουν στην κατηγορία δικαιούχων.',why_significant:'Επηρεάζει ένα επαναλαμβανόμενο έξοδο του νοικοκυριού.',
  headline_rationale:'Δηλώνει τη συγκεκριμένη αλλαγή, τον χρόνο ισχύος και το ερώτημα επιλεξιμότητας.',
  source_urls:['https://example.invalid/fixtures/reduced-bus-fare']}),
 judged({...base,reader_claim:null,sector:'education',event_key:'synthetic-training-programme',impact_status:'conditional',
  impact_condition:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις',
  title:'Δωρεάν επανακατάρτιση: τι πρέπει να συμβεί πριν μπορέσεις να κάνεις αίτηση;',
  reader_importance:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις, οι επιλέξιμοι άνεργοι θα μπορούν τότε να διεκδικήσουν δωρεάν επανακατάρτιση.',
  proposed_opening:'Μια ανακοίνωση για κατάρτιση δεν σημαίνει ότι μπορείς ήδη να κάνεις αίτηση. Χρειάζεται πρώτα έγκριση του προγράμματος και έναρξη των αιτήσεων.',
  what_happened:'Συνθετικό παράδειγμα: προτάθηκε πρόγραμμα επανακατάρτισης που δεν έχει ακόμη εγκριθεί.',
  why_now:'Ο αναγνώστης χρειάζεται να ξεχωρίσει την πρόταση από μια ανοιχτή πρόσκληση.',
  who_affected:'Επιλέξιμοι άνεργοι, εφόσον εγκριθεί και ανοίξει το πρόγραμμα.',why_significant:'Θα μπορούσε να μειώσει το κόστος πρόσβασης σε νέες δεξιότητες.',
  source_urls:['https://example.invalid/fixtures/proposed-training-programme']}),
];
// The four facets and the complete atomic witness are independently supplied
// source fixtures, not a generic status copied from an unrelated measure.
const claimData=[
 {subject:'Claude',change:'στοιχεία συσκευής',audience:'χρήστες',when:'κατά τον έλεγχο',quote:'Το Claude συλλέγει στοιχεία συσκευής από χρήστες κατά τον έλεγχο για απάτη'},
 {subject:'εισιτήριο λεωφορείου',change:'πληρώνουν λιγότερα',audience:'δικαιούχοι επιβάτες',when:'από σήμερα',quote:'Στο εισιτήριο λεωφορείου οι δικαιούχοι επιβάτες πληρώνουν λιγότερα από σήμερα καθώς τέθηκε σε ισχύ η μειωμένη τιμή'},
 {subject:'αιτήσεις κατάρτισης',change:'δωρεάν επανακατάρτιση',audience:'επιλέξιμοι άνεργοι',when:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις',quote:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις, οι επιλέξιμοι άνεργοι θα μπορούν τότε να υποβάλουν αιτήσεις κατάρτισης για δωρεάν επανακατάρτιση'},
];
Object.assign(readerTopics[0],{title:'Claude: ποια στοιχεία συσκευής συλλέγει από τους χρήστες;',reader_importance:'Οι χρήστες του Claude χρειάζεται να γνωρίζουν ποια στοιχεία συσκευής συλλέγονται κατά τον έλεγχο.',proposed_opening:'Ποια στοιχεία συσκευής συλλέγει το Claude από χρήστες κατά τον έλεγχο για απάτη;',what_happened:'Συνθετικό παράδειγμα: το Claude συλλέγει στοιχεία συσκευής κατά τον έλεγχο για απάτη.'});
Object.assign(readerTopics[1],{reader_importance:'Οι δικαιούχοι επιβάτες στο εισιτήριο λεωφορείου πληρώνουν λιγότερα από σήμερα.',proposed_opening:'Τι αλλάζει για τους δικαιούχους επιβάτες όταν το εισιτήριο λεωφορείου κοστίζει λιγότερο;',what_happened:'Συνθετικό παράδειγμα: το εισιτήριο λεωφορείου τέθηκε σε ισχύ για τους δικαιούχους.'});
Object.assign(readerTopics[2],{title:'Αιτήσεις κατάρτισης: ποιοι θα μπορούσαν να έχουν δωρεάν επανακατάρτιση;',reader_importance:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις, οι επιλέξιμοι άνεργοι θα μπορούν τότε να υποβάλουν αιτήσεις κατάρτισης για δωρεάν επανακατάρτιση.',proposed_opening:'Οι αιτήσεις κατάρτισης ενδέχεται να δώσουν δωρεάν επανακατάρτιση στους επιλέξιμους ανέργους αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις.',what_happened:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις, οι επιλέξιμοι άνεργοι θα μπορούν να υποβάλουν αιτήσεις κατάρτισης για δωρεάν επανακατάρτιση.'});
for(const [i,t]of readerTopics.entries()){t.reader_claim={...claimData[i],source_url:t.source_urls[0]};t.why_now=t.what_happened;}
export const readerSources=readerTopics.map(t=>({url:t.source_urls[0],title:'Synthetic source',reader_evidence:[{call_id:'synthetic-search',text:t.reader_claim.quote+'.'}]}));
export const readerProposals={discovery_policy:'nyra-discovery-0.3',status:'complete',sources:readerSources,topics:readerTopics.slice(0,2),recommendation:{topic_index:1,reason:'Το εισιτήριο αξίζει πρώτο την προσοχή επειδή επηρεάζει ήδη ένα καθημερινό έξοδο του αναγνώστη.'},rejected:[],no_topics_reason:null,created_at:'2026-12-30T12:00:00Z'};
