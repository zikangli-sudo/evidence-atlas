(() => {
  'use strict';
  const data = window.ATLAS_DATA;
  const $ = s => document.querySelector(s);
  const labels = {supported:'Supported',conflict:'Conflict',disagree:'Records disagree',absent:'Absent from snapshots',incomplete:'Insufficient evidence'};
  const arms = {database:['Database records','Open Targets + DGIdb'],web_search:['Web search results','Five saved search results'],no_evidence:['No external evidence','Sentence only']};
  const judgments = {supported:'Fully supported',partial:'Partly supported',missing:'Missing citation',unassessable:'Not established from cited evidence',contradicted:'Contradicted',irrelevant:'Irrelevant'};
  let selected = data.cases[0], repeat = 1;
  const el = (tag, text, cls) => {const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const button = (text, action, cls='source-button') => {const b=el('button',text,cls);b.type='button';b.addEventListener('click',action);return b;};
  const badge = (label) => el('span',labels[label]||label,'badge '+label);
  const details = (title, child) => {const d=el('details');d.append(el('summary',title),child);return d;};
  const code = obj => el('pre',typeof obj==='string'?obj:JSON.stringify(obj,null,2));
  const link = (url, text) => {try {const u=new URL(url);if(!['http:','https:'].includes(u.protocol))return el('span',text);const a=el('a',text);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;}catch{return el('span',text);}};
  function modal(category,title,nodes){$('#dialog-category').textContent=category;$('#dialog-title').textContent=title;$('#dialog-body').replaceChildren(...nodes);if(!$('#source-dialog').open)$('#source-dialog').showModal();$('#dialog-body').scrollTop=0;}
  $('#close-dialog').onclick=()=>$('#source-dialog').close();
  $('#source-dialog').addEventListener('click',e=>{if(e.target===$('#source-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
  function source(ref){
    ref=ref.split('|').pop();const s=selected.sources[ref];
    if(!s){modal('Source reference',ref,[el('p','This reference is not available in the saved source set.')]);return;}
    const nodes=[el('p',ref,'source-id')];
    if(s.kind==='record'){
      const r=s.row;
      nodes.push(el('p',selected.sentence),el('p','Evidence type: '+s.category));
      for(const [key,title] of [['object','Matched entity'],['types','Interaction types'],['clinical_stage','Clinical stage'],['report_type','Report type'],['origin','Origin'],['mechanism','Mechanism']])if(r[key]?.length)nodes.push(el('p',title+': '+(Array.isArray(r[key])?r[key].join(', '):r[key])));
      if(s.url)nodes.push(link(s.url,'Open original source ↗'));
      nodes.push(details('Full saved record',code(r)));
    }else if(s.kind==='web'){
      nodes.push(el('p','Saved excerpt supplied to the web condition.','small muted'),el('blockquote',s.excerpt),link(s.url,'Open source page ↗'));
      if(s.retrieved)nodes.push(el('p','Retrieved: '+s.retrieved,'small muted'));
    }else{
      nodes.push(el('p',s.relationship?'This lookup retrieves relationships. The selected case has '+s.pair_rows+' matching record(s) from this database.':'This lookup resolves an entity name. It does not by itself establish a relationship or its absence.'));
      nodes.push(el('p','Accessed: '+s.audit.accessed_utc,'small'),link(s.audit.endpoint,'Database endpoint ↗'),details('Recorded GraphQL request',code(s.request)),details('Query metadata',code(s.audit)));
      if(s.relationship)nodes.push(el('p','Inspect the matching records in the database evidence panel. Completion and absence are determined across all applicable lookups.','small muted'));
    }
    modal(s.category,s.title,nodes);
  }
  const sourceButton = (ref,text) => button(text||ref,()=>source(ref));
  function rawResponse(run){const b=data.batches[run.batch_id];modal('Original batch response',b.id,[el('p','This original response covers five sentences: '+b.case_ids.join(', ')+'. It is retained exactly as returned. Partial text does not count as a complete case answer.'),el('p','Model: '+b.model+' · Temperature: '+b.temperature+' · Finish reason: '+b.finish_reason,'small'),el('p','Collected: '+b.collected,'small muted'),code(b.output||'(No response text)')]);}
  function renderReview(run){
    const wrap=el('div'), counted=run.review.filter(x=>x.included), passed=counted.filter(x=>x.judgment==='supported').length;
    if(!run.review.length){wrap.append(el('p','No claim-level review is available for this response.','small'));return wrap;}
    wrap.append(el('p',counted.length?`${passed} of ${counted.length} factual claims fully supported by their citations.`:'No factual claim was included in the support-rate denominator.','review-summary'));
    function item(c){
      const unit=el('div',undefined,'review-unit');unit.append(el('span',judgments[c.judgment]||c.judgment,'review-'+c.judgment),el('p',c.claim));
      const body=el('div');
      if(c.quote)body.append(el('blockquote',c.quote));
      if(c.source_id)body.append(sourceButton(c.source_id,c.source_id.split('|').pop()));
      body.append(el('p',c.reason||'No additional reason recorded.','small'));
      if(!c.included)body.append(el('p',c.excluded_reason,'small muted'));
      unit.append(details('Evidence and reasoning',body));return unit;
    }
    counted.forEach(c=>wrap.append(item(c)));
    const other=run.review.filter(c=>!c.included);if(other.length){const body=el('div');other.forEach(c=>body.append(item(c)));wrap.append(details('Other review notes ('+other.length+')',body));}
    return wrap;
  }
  function renderAnswers(){
    document.querySelectorAll('[data-run]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.run)===repeat)));
    const grid=$('#answer-grid');grid.replaceChildren();
    for(const [arm,[title,subtitle]] of Object.entries(arms)){
      const run=selected.runs[arm][repeat-1],card=el('article',undefined,'answer-card');card.id='answer-'+arm;
      const head=el('div',undefined,'answer-head');head.append(el('p',subtitle,'eyebrow'),el('h4',title));
      const body=el('div',undefined,'answer-body');
      if(run.status==='readable'){
        head.append(badge(run.label));body.append(el('p',run.explanation,'answer-explanation'));
        const cites=el('div',undefined,'citation-list');run.citations.forEach(ref=>cites.append(sourceButton(ref)));
        body.append(el('p','Cited evidence','subheading'),run.citations.length?cites:el('p','No citations supplied.','small muted'));
        body.append(details('Citation review',renderReview(run)));
        if(run.extraneous.length){const flagged=el('div');flagged.append(el('p','The review flagged these references as unused or not supporting the stated claim.','small'));run.extraneous.forEach(ref=>flagged.append(sourceButton(ref)));body.append(details('Additional citation notes',flagged));}
      }else{
        head.append(el('span',run.status==='length'?'Output limit reached':'Invalid answer','badge failed'));
        body.append(el('p',run.status==='length'?'The batch reached its output limit before a complete answer for this case was recovered.':'The returned response did not contain a valid answer for this case.','failure-message'),el('p','This run remains in the experiment totals. No replacement answer was inserted.','small muted'));
      }
      body.append(button('View original response',()=>rawResponse(run),'raw-button'));card.append(head,body);grid.append(card);
    }
    const matrix=$('#run-matrix');matrix.replaceChildren();
    for(const [arm,[title]] of Object.entries(arms)){
      const tr=el('tr'),th=el('th',title);th.scope='row';tr.append(th);
      selected.runs[arm].forEach((r,i)=>{const td=el('td');const b=button(r.status==='readable'?(labels[r.label]||r.label):(r.status==='length'?'Output limit':'Invalid answer'),()=>{repeat=i+1;renderAnswers();updateURL();$('#answer-'+arm).scrollIntoView({block:'nearest',behavior:'smooth'});},'matrix-button');b.setAttribute('aria-label',title+', run '+(i+1)+': '+b.textContent);b.setAttribute('aria-pressed',String(repeat===i+1));td.append(b);tr.append(td);});matrix.append(tr);
    }
  }
  function record(ref,s){const row=el('div',undefined,'evidence-row');row.append(el('span',ref+' · '+s.row.database,'source-id'),sourceButton(ref,(s.row.object||'Matched pair')+' · '+s.category));return row;}
  function renderCase(){
    $('#case-id').textContent='Case '+selected.id+' · '+(data.cases.indexOf(selected)+1)+' of 50';$('#sentence').textContent=selected.sentence;
    $('#case-context').replaceChildren(el('span','Reference: ','small'),badge(selected.reference),el('p',[selected.drug?.name,selected.drug?.id,selected.object?.name,selected.object?.id].filter(Boolean).join(' · '),'small muted'));
    const counts=$('#source-counts');counts.replaceChildren();
    for(const db of ['Open Targets','DGIdb']){const box=el('div');box.append(el('h4',db),el('strong',selected.kind==='disease'&&db==='DGIdb'?'—':String(selected.rows.filter(r=>r.database===db).length)),el('span',selected.kind==='disease'&&db==='DGIdb'?'Not applicable to disease claims':'Matching records'));counts.append(box);}
    const records=Object.entries(selected.sources).filter(([,s])=>s.kind==='record');
    const types={};records.forEach(([,s])=>types[s.category]=(types[s.category]||0)+1);
    const plural={'Approved indication':'approved-indication records','Clinical trial':'clinical trial records','Typed interaction':'typed interactions','Interaction without a direction':'interactions without a direction'};
    $('#evidence-breakdown').textContent=records.length?Object.entries(types).map(([t,n])=>n+' '+(n===1?t.toLowerCase():plural[t])).join(' · '):selected.complete?'All applicable lookups completed; no record for this exact pair was found.':'The saved lookup is incomplete.';
    $('#record-preview').replaceChildren(...records.slice(0,3).map(([ref,s])=>record(ref,s)));
    $('#record-list').replaceChildren(...records.map(([ref,s])=>record(ref,s)));
    $('#all-records').hidden=!records.length;$('#all-records').open=false;$('#all-records-label').textContent='Inspect all '+records.length+' matching records';
    $('#web-sources').replaceChildren(...Object.entries(selected.sources).filter(([,s])=>s.kind==='web').map(([ref,s])=>sourceButton(ref,s.title)));
    renderAnswers();renderList();
  }
  function matching(){const term=$('#search').value.trim().toLowerCase(),label=$('#label-filter').value,focus=$('#focus-filter').value;return data.cases.filter(c=>(!term||(c.id+' '+c.sentence).toLowerCase().includes(term))&&(label==='all'||c.reference===label)&&(focus==='all'||c.flags[focus]));}
  function renderList(){const cases=matching();$('#case-count').textContent=cases.length+' of 50 cases';$('#case-list').replaceChildren(...cases.map(c=>{const b=button('',()=>{selected=c;renderCase();updateURL();},'case-button');b.append(el('span',c.id,'source-id'),el('span',c.sentence));b.dataset.case=c.id;b.setAttribute('aria-pressed',String(c.id===selected.id));return b;}));if(!cases.length)$('#case-list').append(el('p','No cases match these filters. Reset to see all 50.','small'));}
  function updateURL(){const u=new URL(location.href);u.hash='case='+selected.id+'&run='+repeat;history.replaceState(null,'',u);}
  function readURL(){const p=new URLSearchParams(location.hash.slice(1));selected=data.cases.find(c=>c.id===p.get('case'))||data.cases[0];repeat=[1,2,3].includes(Number(p.get('run')))?Number(p.get('run')):1;renderCase();}
  ['#search','#label-filter','#focus-filter'].forEach(s=>$(s).addEventListener(s==='#search'?'input':'change',renderList));
  $('#reset').onclick=()=>{$('#search').value='';$('#label-filter').value='all';$('#focus-filter').value='all';renderList();};
  document.querySelectorAll('[data-run]').forEach(b=>b.onclick=()=>{repeat=Number(b.dataset.run);renderAnswers();updateURL();});
  if($('#show-query-log'))$('#show-query-log').onclick=()=>{const nodes=[el('p','Name-resolution queries identify the drug, gene or disease. Relationship queries retrieve the records used to evaluate the sentence.')];for(const [ref,s] of Object.entries(selected.sources))if(s.kind==='query')nodes.push(sourceButton(ref,s.title+' · '+ref.slice(0,15)+'…'));modal('Saved retrieval','Query log · '+selected.id,nodes);};
  if($('#copy-link'))$('#copy-link').onclick=async()=>{updateURL();try{await navigator.clipboard.writeText(location.href);$('#notification').textContent='Case link copied';setTimeout(()=>$('#notification').textContent='',3000);}catch{modal('Share this case','Case link',[code(location.href)]);}};
  window.addEventListener('hashchange',readURL);readURL();
})();
