// Local test surface only; excluded from the production build entrypoints.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {TopicProposalResults} from '../../src/operations/NyraLab.jsx';
import {readerProposals} from './nyra-reader-preview.mjs';
import '../../src/operations/operations.css';
globalThis.fetch=async()=>{throw new Error('FIXTURE_NETWORK_FORBIDDEN');};
createRoot(document.getElementById('root')).render(<main className="ops-shell nyra-lab" style={{maxWidth:1320,margin:'2rem auto',padding:'1rem'}}>
  <header><p className="ops-eyebrow">NYRA LAB · LOCAL FIXTURE</p><h1>Πριν από την επιλογή θέματος</h1>
    <p role="note">Συνθετικά δεδομένα δοκιμής — δεν είναι πραγματικά αποτελέσματα αναζήτησης. Χωρίς API, χρέωση, αποθήκευση ή συγγραφή.</p></header>
  <TopicProposalResults proposals={readerProposals} gr={true} busy={false} images={[]} onSelect={()=>{document.getElementById('fixture-result').textContent='Συνθετική επιλογή μόνο — δεν ξεκίνησε εργασία ή χρέωση.';}} />
  <p id="fixture-result" role="status">Καμία επιλογή θέματος. Καμία έναρξη συγγραφής.</p>
</main>);
