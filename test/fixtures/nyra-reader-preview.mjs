// SYNTHETIC editorial fixtures, including the Owner's illustrative Claude angle.
// These are not verified news reports, live search results or licence assertions.
import {judged,supportedSources} from '../proposal-fixture.mjs';
const base={event_date:'2026-12-29',publication_date:'2026-12-29',discovery_window:'7_days',format:'signal',central_question:'Τι αλλάζει πρακτικά για τον αναγνώστη;',provisional_thesis:'Η σημασία μιας εξέλιξης κρίνεται από τις συνέπειές της για τον άνθρωπο.',original_angle:'Από την ανακοίνωση στην καθημερινή εμπειρία.',counterargument:'Χρειάζεται προσοχή στους περιορισμούς και στις εξαιρέσεις.'};
export const readerTopics=[
 judged({...base,sector:'ai',event_key:'synthetic-claude-device-check',
  title:'Τι μπορεί να μάθει μια εφαρμογή AI για τον υπολογιστή σου; Η περίπτωση του Claude',
  reader_importance:'Αν χρησιμοποιείς εφαρμογές AI στον υπολογιστή σου, η δοκιμή του Claude Desktop δείχνει ποια στοιχεία συσκευής μπορεί να συλλέξει μια εφαρμογή σε έναν έλεγχο για απάτη.',
  proposed_opening:'Αν μια εφαρμογή ελέγχει τη συσκευή σου για να αποτρέψει απάτες, πώς μαθαίνεις ποια στοιχεία συλλέγει;',
  what_happened:'Συνθετικό παράδειγμα: έλεγχος στοιχείων συσκευής σε εφαρμογή AI, για δοκιμή της συντακτικής προσέγγισης. Δεν παρουσιάζεται ως επαληθευμένη είδηση για το Claude.',
  why_now:'Το παράδειγμα εξετάζει την ενημέρωση του χρήστη όταν γίνεται έλεγχος της συσκευής.',
  who_affected:'Χρήστες εφαρμογών AI σε προσωπικό υπολογιστή.',why_significant:'Η πρόσβαση σε στοιχεία συσκευής αφορά την ιδιωτικότητα του χρήστη.',
  headline_rationale:'Ξεκινά από μια κατανοητή απορία του χρήστη, με συγκεκριμένο παράδειγμα.',
  source_urls:['https://example.invalid/fixtures/claude-device-check']}),
 judged({...base,sector:'society',event_key:'synthetic-bus-ticket-reduction',
  title:'Φθηνότερο εισιτήριο λεωφορείου: ποιοι πληρώνουν λιγότερα από σήμερα;',
  reader_importance:'Οι δικαιούχοι της νέας μειωμένης τιμής πληρώνουν από σήμερα λιγότερα για την καθημερινή τους μετακίνηση με το λεωφορείο.',
  proposed_opening:'Πόσο αλλάζει το μηνιαίο κόστος μετακίνησης όταν μειώνεται το εισιτήριο; Το πρώτο που χρειάζεται να δεις είναι αν δικαιούσαι τη νέα τιμή.',
  what_happened:'Συνθετικό μη τεχνολογικό παράδειγμα: τέθηκε σε ισχύ μειωμένη τιμή εισιτηρίου για συγκεκριμένη κατηγορία επιβατών.',
  why_now:'Η αλλαγή ισχύει ήδη, οπότε ο επιβάτης μπορεί να ελέγξει άμεσα αν τον αφορά.',
  who_affected:'Επιβάτες που ανήκουν στην κατηγορία δικαιούχων.',why_significant:'Επηρεάζει ένα επαναλαμβανόμενο έξοδο του νοικοκυριού.',
  headline_rationale:'Δηλώνει τη συγκεκριμένη αλλαγή, τον χρόνο ισχύος και το ερώτημα επιλεξιμότητας.',
  source_urls:['https://example.invalid/fixtures/reduced-bus-fare']}),
 judged({...base,sector:'education',event_key:'synthetic-training-programme',impact_status:'conditional',
  impact_condition:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις',
  title:'Δωρεάν επανακατάρτιση: τι πρέπει να συμβεί πριν μπορέσεις να κάνεις αίτηση;',
  reader_importance:'Αν εγκριθεί το πρόγραμμα και ανοίξουν οι αιτήσεις, οι επιλέξιμοι άνεργοι θα μπορούν τότε να διεκδικήσουν δωρεάν επανακατάρτιση.',
  proposed_opening:'Μια ανακοίνωση για κατάρτιση δεν σημαίνει ότι μπορείς ήδη να κάνεις αίτηση. Χρειάζεται πρώτα έγκριση του προγράμματος και έναρξη των αιτήσεων.',
  what_happened:'Συνθετικό παράδειγμα: προτάθηκε πρόγραμμα επανακατάρτισης που δεν έχει ακόμη εγκριθεί.',
  why_now:'Ο αναγνώστης χρειάζεται να ξεχωρίσει την πρόταση από μια ανοιχτή πρόσκληση.',
  who_affected:'Επιλέξιμοι άνεργοι, εφόσον εγκριθεί και ανοίξει το πρόγραμμα.',why_significant:'Θα μπορούσε να μειώσει το κόστος πρόσβασης σε νέες δεξιότητες.',
  source_urls:['https://example.invalid/fixtures/proposed-training-programme']}),
];
export const readerSources=supportedSources(readerTopics.map(t=>({url:t.source_urls[0],title:'Synthetic source'})));
readerSources[2].reader_evidence=[{call_id:'synthetic-search',text:'The programme requires approval and applications are not yet open. If approved, eligible people will be able to apply.'}];
export const readerProposals={discovery_policy:'nyra-discovery-0.3',status:'complete',sources:readerSources,topics:readerTopics.slice(0,2),recommendation:{topic_index:1,reason:'Το εισιτήριο αξίζει πρώτο την προσοχή επειδή επηρεάζει ήδη ένα καθημερινό έξοδο του αναγνώστη.'},rejected:[],no_topics_reason:null,created_at:'2026-12-30T12:00:00Z'};
