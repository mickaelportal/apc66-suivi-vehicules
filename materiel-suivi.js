/* APC66 V6 — Gestion des écarts et de la réserve, module indépendant.
   Nécessite APC66_V6_etape4_suivi_materiel.sql. Ne modifie jamais les
   contrôles QR ou les quantités des inventaires officiels VPSP / sacs. */
(()=>{'use strict';
 const URL='https://deevoohyuvgwixniieje.supabase.co';
 const KEY='sb_publishable_Vl8ujkL0YpK4l7u-9hdFeQ_bQhWWX6f';
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=x=>x?new Date(x).toLocaleString('fr-FR'):'—';
 let client,issueList=[],reserveList=[],events=[],movements=[],loaded=false,section='dashboard',statusFilter='ouverts',searchText='',activeIssue=null,lastUpdated=null;
 const style=document.createElement('style');style.textContent=`
 #materialManagePanel{padding:20px;margin-bottom:18px}
 .mat-head{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:15px}
 .mat-head h2{margin:0;color:#12355b}.mat-head p{margin:4px 0 0;color:#61758b}
 .mat-tabbar{display:flex;gap:8px;flex-wrap:wrap;margin:15px 0}
 .mat-tab{background:#edf4fb;color:#12355b;border:1px solid #d5e4f2;border-radius:10px;padding:10px 13px;font-weight:800}
 .mat-tab[aria-pressed=true]{background:#123b67;color:#fff;border-color:#123b67}
 .mat-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0 20px}
 .mat-stat{border-radius:13px;border:1px solid #e2e8f0;background:#f8fafc;padding:13px}
 .mat-stat small{display:block;color:#60758d}.mat-stat b{font-size:25px;color:#143a61}
 .mat-toolbar{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px;align-items:center}
 .mat-toolbar label{font-size:12px;color:#64748b;font-weight:750}.mat-toolbar input,.mat-toolbar select{display:block;min-width:170px;padding:10px;border:1px solid #d6e0ea;border-radius:9px;color:#16324f;background:white}
 .mat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 .mat-card{padding:15px;border:1px solid #d9e3ed;border-radius:13px;background:#fff;box-shadow:0 6px 16px #132f4d0b}
 .mat-row{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap}
 .mat-title{font-size:16px;font-weight:800;color:#123b67}
 .mat-desc{font-size:13px;color:#62738a;margin-top:3px}
 .mat-badge{border-radius:99px;padding:5px 9px;font-weight:750;font-size:12px;background:#edf2f7;color:#31465a}
 .mat-badge.orange{background:#fff0d6;color:#885100}.mat-badge.red{background:#fce7e7;color:#a62620}.mat-badge.green{background:#e2f5e9;color:#176237}
 .mat-controls{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
 .mat-btn{background:#123b67;color:#fff;border:0;border-radius:9px;padding:10px 13px;font-weight:750;cursor:pointer}
 .mat-btn.secondary{background:#edf3fa;color:#123b67;border:1px solid #d5e1ed}
 .mat-btn:disabled{opacity:.55;cursor:not-allowed}
 .mat-msg{padding:12px;border-radius:10px;background:#edf5fc;border:1px solid #d3e2f1;color:#234667;margin-bottom:12px}
 .mat-msg.error{background:#fff0ef;border-color:#ebbbb7;color:#a02b26}
 .mat-editor{background:#f7fafd;border:1px solid #cbdceb;border-radius:14px;padding:17px;margin:15px 0}
 .mat-editor h3{margin:0 0 12px;color:#123b67}.mat-editor label{display:block;font-weight:700;font-size:13px;color:#354b65}
 .mat-editor input,.mat-editor select,.mat-editor textarea{width:100%;margin-top:5px;padding:11px;border:1px solid #cdd9e7;border-radius:8px;color:#172c46;background:#fff}
 .mat-editor textarea{min-height:75px;resize:vertical}
 .mat-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.mat-full{grid-column:1/-1}
 .mat-dash-intro{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin:15px 0}
 .mat-dash-intro h3{margin:0;color:#123b67}.mat-dash-intro p{margin:4px 0;color:#63788f;font-size:13px}
 .mat-dash-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin-top:12px}
 .mat-dash-box{border:1px solid #d9e3ed;border-radius:13px;background:#fff;padding:16px;min-width:0}
 .mat-dash-box h3{margin:0 0 12px;color:#123b67;font-size:16px}
 .mat-dash-box h3 small{font-weight:500;color:#677991}
 .mat-dash-line{border-bottom:1px solid #e8eef5;padding:11px 0;display:flex;align-items:center;justify-content:space-between;gap:12px}
 .mat-dash-line:last-child{border-bottom:0}
 .mat-dash-main{font-weight:750;color:#183852;overflow-wrap:anywhere}
 .mat-dash-sub{color:#60758d;font-size:12px;margin-top:4px;overflow-wrap:anywhere}
 .mat-dash-empty{color:#64748b;font-size:13px;margin:6px 0}
 .mat-dash-foot{margin:15px 0;color:#60758d;font-size:12px;line-height:1.55}
 .mat-dash-tag{white-space:nowrap;font-size:12px;font-weight:700;color:#315b7e}
 .mat-dash-go{padding:7px 10px;font-size:12px;white-space:nowrap}
 .mat-dash-box.wide{grid-column:1/-1}
 .mat-dash-counter{font-variant-numeric:tabular-nums}
 @media(max-width:700px){.mat-dash-grid{grid-template-columns:1fr}.mat-dash-box.wide{grid-column:auto}}
 .mat-tablewrap{overflow:auto;border:1px solid #d9e3ed;border-radius:12px}.mat-table{min-width:630px;border-collapse:collapse;width:100%}.mat-table th,.mat-table td{padding:11px;border-bottom:1px solid #e9eff4;text-align:left}.mat-table th{color:#51657a;background:#f6f9fc;font-size:12px}
 @media(max-width:750px){#materialManagePanel{padding:13px}.mat-grid,.mat-stats,.mat-form{grid-template-columns:1fr 1fr}.mat-stats b{font-size:22px}}
 @media(max-width:540px){.mat-grid,.mat-form{grid-template-columns:1fr}.mat-stats{gap:7px}.mat-stat{padding:9px}.mat-stat b{font-size:20px}.mat-stat small{font-size:11px}}
 `;document.head.appendChild(style);
 const kind=v=>v==='sac'?'Sac':'VPSP';
 const badge=(text,cls='')=>`<span class="mat-badge ${cls}">${esc(text)}</span>`;
 const opts=(arr,v)=>arr.map(x=>`<option value="${esc(x)}" ${x===v?'selected':''}>${esc(x)}</option>`).join('');
 const hasWrite=()=>Boolean(client);
 const msg=(str,error=false)=>{const zone=$('matMessage');if(!zone)return;zone.className='mat-msg'+(error?' error':'');zone.textContent=str;zone.hidden=!str};
 async function query(){
  const [a,b,c,d]=await Promise.all([
   client.from('apc_material_issues').select('*').is('archived_at',null).order('created_at',{ascending:false}).limit(1500),
   client.from('apc_material_reserve_items').select('*').order('category').order('name').limit(1000),
   client.from('apc_material_issue_events').select('*').order('happened_at',{ascending:false}).limit(1000),
   client.from('apc_material_reserve_movements').select('*').order('created_at',{ascending:false}).limit(150)
  ]);
  const err=[a,b,c,d].find(r=>r.error)?.error;
  if(err)throw Error(err.message+' — vérifiez que le SQL de l’étape 4 a bien été exécuté.');
  issueList=a.data||[];reserveList=b.data||[];events=c.data||[];movements=d.data||[];loaded=true;lastUpdated=new Date();
 }
 async function refresh(){msg('Chargement des anomalies et du stock…');try{await query();msg('');render()}catch(e){msg('Chargement impossible : '+e.message,true)}}
 function metrics(){const open=issueList.filter(x=>x.status!=='Résolue');return `<div class="mat-stats"><div class="mat-stat"><small>À traiter</small><b>${open.filter(x=>x.status==='À traiter').length}</b></div><div class="mat-stat"><small>En cours</small><b>${open.filter(x=>x.status==='En cours').length}</b></div><div class="mat-stat"><small>Urgentes ouvertes</small><b>${open.filter(x=>x.priority==='Urgente').length}</b></div><div class="mat-stat"><small>Seuils réserve atteints</small><b>${reserveList.filter(x=>x.quantity<=x.min_quantity).length}</b></div></div>`}
 function render(){
  const box=$('matContent');if(!box)return;
  const tabs=`<div class="mat-tabbar"><button class="mat-tab" data-mat-tab="dashboard" aria-pressed="${section==='dashboard'}">📊 Tableau de bord</button><button class="mat-tab" data-mat-tab="anomalies" aria-pressed="${section==='anomalies'}">⚠️ Anomalies</button><button class="mat-tab" data-mat-tab="reappro" aria-pressed="${section==='reappro'}">📦 Réapprovisionnement</button><button class="mat-tab" data-mat-tab="reserve" aria-pressed="${section==='reserve'}">🏠 Réserve du local</button></div>`;
  let content='';
  if(section==='dashboard')content=renderDashboard();
  if(section==='anomalies')content=renderIssues();
  if(section==='reappro')content=renderRestock();
  if(section==='reserve')content=renderReserve();
  box.innerHTML=metrics()+tabs+content;
  box.querySelectorAll('[data-mat-tab]').forEach(x=>x.addEventListener('click',()=>{section=x.dataset.matTab;activeIssue=null;render()}));
  box.querySelectorAll('[data-mat-edit]').forEach(x=>x.addEventListener('click',()=>{section='anomalies';statusFilter='tous';activeIssue=x.dataset.matEdit;render();$('matEditor')?.scrollIntoView({behavior:'smooth',block:'center'})}));
  box.querySelectorAll('[data-mat-close]').forEach(x=>x.addEventListener('click',()=>{activeIssue=null;render()}));
  box.querySelectorAll('[data-mat-history]').forEach(x=>x.addEventListener('click',()=>showHistory(x.dataset.matHistory)));
  box.querySelectorAll('[data-mat-move]').forEach(x=>x.addEventListener('click',()=>moveEditor(x.dataset.matMove)));
  box.querySelector('#matAddReserve')?.addEventListener('click',addReserveEditor);
  box.querySelector('#matIssueForm')?.addEventListener('submit',saveIssue);
  box.querySelector('#matReserveNewForm')?.addEventListener('submit',saveReserveNew);
  box.querySelector('#matReserveMoveForm')?.addEventListener('submit',saveReserveMove);
  const f=box.querySelector('#matStatusFilter');if(f)f.addEventListener('change',()=>{statusFilter=f.value;render()});
  const s=box.querySelector('#matSearch');if(s)s.addEventListener('change',()=>{searchText=s.value.trim().toLowerCase();render()});
  box.querySelector('#matCsv')?.addEventListener('click',exportCsv);
 }
 function renderDashboard(){
  const open=issueList.filter(x=>x.status!=='Résolue');
  const urgent=open.filter(x=>x.priority==='Urgente');
  const pending=open.filter(x=>!x.replenishment_confirmed);
  const confirmed=open.filter(x=>x.replenishment_confirmed&&Number(x.replenishment_qty)>0);
  const completed=issueList.filter(x=>x.status==='Résolue');
  const low=reserveList.filter(x=>Number(x.quantity)<=Number(x.min_quantity));
  const qty=confirmed.reduce((n,x)=>n+Number(x.replenishment_qty||0),0);
  const byType={vpsp:open.filter(x=>x.source_type==='vpsp').length,sac:open.filter(x=>x.source_type==='sac').length};
  const priorities=[...open].sort((a,b)=>Number(b.priority==='Urgente')-Number(a.priority==='Urgente')||String(a.created_at).localeCompare(String(b.created_at)));
  const reappro=[...confirmed].sort((a,b)=>Number(b.priority==='Urgente')-Number(a.priority==='Urgente'));
  const rowsPriority=priorities.slice(0,6).map(x=>`<div class="mat-dash-line"><div><div class="mat-dash-main">${esc(x.item_name)}</div><div class="mat-dash-sub">${kind(x.source_type)} · ${esc(x.vehicle_label)} · ${esc(x.status)}</div></div><div class="mat-controls" style="margin:0;align-items:center">${x.priority==='Urgente'?badge('Urgente','red'):''}<button class="mat-btn secondary mat-dash-go" data-mat-edit="${esc(x.id)}" type="button">Traiter</button></div></div>`).join('');
  const rowsReappro=reappro.slice(0,5).map(x=>`<div class="mat-dash-line"><div><div class="mat-dash-main">${esc(x.item_name)}</div><div class="mat-dash-sub">${esc(x.vehicle_label)} · ${esc(x.category||'Sans catégorie')}</div></div><span class="mat-dash-tag">${Number(x.replenishment_qty)} unité(s)</span></div>`).join('');
  const rowsLow=low.slice(0,6).map(x=>`<div class="mat-dash-line"><div><div class="mat-dash-main">${esc(x.name)}</div><div class="mat-dash-sub">${esc(x.category||'Sans catégorie')} · seuil : ${Number(x.min_quantity)}</div></div>${badge(Number(x.quantity)<Number(x.min_quantity)?x.quantity+' en stock · sous seuil':x.quantity+' en stock · seuil atteint',Number(x.quantity)<Number(x.min_quantity)?'red':'orange')}</div>`).join('');
  const recent=[...events.map(e=>({date:e.happened_at,type:'ticket',value:e})),...movements.map(m=>({date:m.created_at,type:'stock',value:m}))]
    .sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,6);
  const rowsRecent=recent.map(r=>{
    const e=r.value;
    if(r.type==='ticket'){
      const x=issueList.find(i=>i.id===e.issue_id);
      return `<div class="mat-dash-line"><div><div class="mat-dash-main">${esc(x?.item_name||'Ticket matériel')}</div><div class="mat-dash-sub">${fmt(r.date)} · ${esc(e.old_status||'—')} → ${esc(e.new_status||'—')}</div></div>${badge('Suivi','green')}</div>`;
    }
    const x=reserveList.find(i=>i.id===e.reserve_item_id);
    return `<div class="mat-dash-line"><div><div class="mat-dash-main">${esc(x?.name||'Mouvement de réserve')}</div><div class="mat-dash-sub">${fmt(r.date)} · ${esc(e.reason||'Mouvement')}</div></div><strong class="mat-dash-counter">${Number(e.quantity_change)>0?'+':''}${Number(e.quantity_change)}</strong></div>`;
  }).join('');
  const tooMany=issueList.length>=1500||reserveList.length>=1000||events.length>=1000||movements.length>=150;
  return `<div class="mat-dash-intro"><div><h3>Pilotage du matériel</h3><p>Situation au ${esc(fmt(lastUpdated))} · lecture des tickets et de la réserve existants.</p></div><button type="button" class="mat-btn secondary" data-mat-tab="anomalies">Consulter les tickets</button></div>
  <div class="mat-stats" aria-label="Indicateurs de suivi du matériel">
    <div class="mat-stat"><small>Anomalies ouvertes</small><b class="mat-dash-counter">${open.length}</b></div>
    <div class="mat-stat"><small>À confirmer</small><b class="mat-dash-counter">${pending.length}</b></div>
    <div class="mat-stat"><small>Unités confirmées à réapprovisionner</small><b class="mat-dash-counter">${qty}</b></div>
    <div class="mat-stat"><small>Tickets résolus</small><b class="mat-dash-counter">${completed.length}</b></div>
  </div>
  <div class="mat-dash-grid">
   <section class="mat-dash-box"><h3>⚠️ Anomalies prioritaires <small>(${urgent.length} urgente(s))</small></h3>${rowsPriority||'<p class="mat-dash-empty">Aucune anomalie ouverte.</p>'}${priorities.length>6?`<p class="mat-dash-sub">Et ${priorities.length-6} autre(s) ticket(s).</p>`:''}<div class="mat-controls"><button class="mat-btn secondary" data-mat-tab="anomalies">Voir toutes les anomalies</button></div></section>
   <section class="mat-dash-box"><h3>📦 Réapprovisionnement confirmé <small>(${confirmed.length} ticket(s))</small></h3>${rowsReappro||'<p class="mat-dash-empty">Aucune quantité confirmée pour les tickets ouverts.</p>'}${reappro.length>5?`<p class="mat-dash-sub">Et ${reappro.length-5} autre(s) référence(s).</p>`:''}<div class="mat-controls"><button class="mat-btn secondary" data-mat-tab="reappro">Préparer la liste</button></div></section>
   <section class="mat-dash-box"><h3>🏠 Réserve à surveiller <small>(${low.length} référence(s))</small></h3>${rowsLow||'<p class="mat-dash-empty">Aucun seuil minimum atteint.</p>'}${low.length>6?`<p class="mat-dash-sub">Et ${low.length-6} autre(s) référence(s).</p>`:''}<div class="mat-controls"><button class="mat-btn secondary" data-mat-tab="reserve">Consulter la réserve</button></div></section>
   <section class="mat-dash-box"><h3>🚑 Origine des tickets ouverts</h3><div class="mat-dash-line"><div><div class="mat-dash-main">VPSP</div><div class="mat-dash-sub">Tickets issus des contrôles véhicules</div></div><strong class="mat-dash-counter">${byType.vpsp}</strong></div><div class="mat-dash-line"><div><div class="mat-dash-main">Sacs</div><div class="mat-dash-sub">Tickets issus des contrôles de sacs</div></div><strong class="mat-dash-counter">${byType.sac}</strong></div><div class="mat-dash-line"><div><div class="mat-dash-main">Résolus depuis le début du suivi</div></div><strong class="mat-dash-counter">${completed.length}</strong></div></section>
   <section class="mat-dash-box wide"><h3>🕘 Dernières actions enregistrées</h3>${rowsRecent||'<p class="mat-dash-empty">Aucun changement ou mouvement enregistré.</p>'}</section>
  </div>
  <p class="mat-dash-foot">Les quantités confirmées sont des besoins identifiés, pas des commandes déjà passées. Les mouvements de réserve ne mettent pas à jour les inventaires VPSP/sacs. ${tooMany?'<strong>Attention : certaines listes ont atteint leur limite de chargement ; les indicateurs peuvent être partiels.</strong>':''}</p>`;
 }
 function renderIssues(){
  let filtered=issueList.filter(x=>(statusFilter==='tous'||(statusFilter==='ouverts'?x.status!=='Résolue':x.status===statusFilter)) &&
   (!searchText||[x.item_name,x.vehicle_label,x.category].some(t=>String(t||'').toLowerCase().includes(searchText))));
  const toolbar=`<div class="mat-toolbar"><label>Statut<select id="matStatusFilter">${opts(['ouverts','À traiter','En cours','Résolue','tous'],statusFilter)}</select></label><label>Rechercher<input id="matSearch" value="${esc(searchText)}" placeholder="Nom du matériel ou VPSP"></label><button class="mat-btn secondary" id="matCsv" type="button">Exporter CSV</button></div>`;
  const cards=filtered.map(x=>`<article class="mat-card"><div class="mat-row"><div><div class="mat-title">${esc(x.item_name)}</div><div class="mat-desc">${kind(x.source_type)} · ${esc(x.vehicle_label)} · ${esc(x.category||'Sans catégorie')}</div></div>${badge(x.status,x.status==='Résolue'?'green':x.priority==='Urgente'?'red':'orange')}</div><p class="mat-desc">${esc(x.observed_state)} · Attendu : <b>${x.expected_qty}</b> · Constaté : <b>${x.observed_qty}</b> · Signalé le ${fmt(x.created_at)}</p><p class="mat-desc">Réapprovisionnement : <b>${x.replenishment_confirmed?x.replenishment_qty+' unité(s) confirmée(s)':'à confirmer'}</b></p><div class="mat-controls"><button type="button" class="mat-btn" data-mat-edit="${esc(x.id)}">Traiter</button><button type="button" class="mat-btn secondary" data-mat-history="${esc(x.id)}">Historique</button></div></article>`).join('');
  const issue=issueList.find(x=>x.id===activeIssue);
  return `${toolbar}${issue?editorIssue(issue):''}<div class="mat-grid">${cards||'<p class="mat-msg">Aucune anomalie correspondant au filtre.</p>'}</div><p class="mat-desc" style="margin-top:13px">Les tickets sont créés à partir des contrôles non conformes. Ils ne modifient pas les stocks officiels.</p>`;
 }
 function editorIssue(x){
  return `<section id="matEditor" class="mat-editor"><div class="mat-row"><h3>Traitement — ${esc(x.item_name)}</h3><button type="button" class="mat-btn secondary" data-mat-close>Fermer</button></div><form id="matIssueForm" data-id="${esc(x.id)}"><div class="mat-form"><label>Statut<select name="status">${opts(['À traiter','En cours','Résolue'],x.status)}</select></label><label>Priorité<select name="priority">${opts(['Normale','Urgente'],x.priority)}</select></label><label>Quantité à réapprovisionner<input name="qty" type="number" min="0" max="100000" step="1" value="${x.replenishment_qty}" required></label><label>Quantité à commander confirmée<select name="confirmed"><option value="false" ${!x.replenishment_confirmed?'selected':''}>Non, à vérifier</option><option value="true" ${x.replenishment_confirmed?'selected':''}>Oui</option></select></label><label class="mat-full">Commentaire / action réalisée (obligatoire)<textarea name="note" maxlength="1000" minlength="8" required placeholder="Ex. Stock contrôlé, remplacement planifié…">${esc(x.notes||'')}</textarea></label></div><div class="mat-controls"><button class="mat-btn" type="submit">Enregistrer le suivi</button></div></form><p class="mat-desc">Résolution autorisée après passage « En cours », avec commentaire daté et auteur enregistré.</p></section>`;
 }
 function renderRestock(){
  const pending=issueList.filter(x=>x.status!=='Résolue'&&!x.replenishment_confirmed);
  const toBuy=issueList.filter(x=>x.status!=='Résolue'&&x.replenishment_confirmed&&x.replenishment_qty>0);
  const consolidated=new Map();for(const x of toBuy){const key=x.item_name.toLowerCase().trim()+'|'+x.category.toLowerCase().trim();const old=consolidated.get(key);if(old){old.qty+=x.replenishment_qty;old.sources.push(x.vehicle_label)}else consolidated.set(key,{name:x.item_name,category:x.category,qty:x.replenishment_qty,sources:[x.vehicle_label]})}
  const shortReserve=reserveList.filter(x=>x.quantity<=x.min_quantity);
  const content=`<div class="mat-toolbar"><button class="mat-btn secondary" id="matCsv">Exporter la liste CSV</button></div>
  <div class="mat-msg">${pending.length} ticket(s) à confirmer avant commande. Les quantités proposées ne sont pas automatiquement validées et les stocks VPSP/sacs restent inchangés.</div>
  <h3>Matériel à réapprovisionner (quantités confirmées)</h3><div class="mat-tablewrap"><table class="mat-table"><thead><tr><th>Catégorie</th><th>Matériel</th><th>Quantité</th><th>Signalé sur</th></tr></thead><tbody>${[...consolidated.values()].map(x=>`<tr><td>${esc(x.category||'—')}</td><td><b>${esc(x.name)}</b></td><td>${x.qty}</td><td>${esc([...new Set(x.sources)].join(', '))}</td></tr>`).join('')||'<tr><td colspan="4">Aucune commande confirmée.</td></tr>'}</tbody></table></div>
  <h3 style="margin-top:20px">Réserve du local — seuil atteint</h3>${shortReserve.map(x=>`<div class="mat-card" style="margin-bottom:8px"><b>${esc(x.name)}</b> · ${esc(x.category)} <span class="mat-badge orange">${x.quantity} en stock · minimum ${x.min_quantity}</span></div>`).join('')||'<p class="mat-desc">Aucun seuil atteint.</p>'}`;
  return content;
 }
 function renderReserve(){return `<div class="mat-toolbar"><button type="button" class="mat-btn" id="matAddReserve">+ Ajouter une référence à la réserve</button></div><div id="matReserveForm"></div><div class="mat-tablewrap"><table class="mat-table"><thead><tr><th>Matériel</th><th>Catégorie</th><th>Réserve</th><th>Minimum</th><th>Action</th></tr></thead><tbody>${reserveList.map(x=>`<tr><td><b>${esc(x.name)}</b><div class="mat-desc">${esc(x.unit)}</div></td><td>${esc(x.category||'—')}</td><td>${x.quantity}</td><td>${x.min_quantity}</td><td><button class="mat-btn secondary" data-mat-move="${esc(x.id)}">Entrée / sortie</button></td></tr>`).join('')||'<tr><td colspan="5">Aucune référence en réserve. Commencez par en ajouter une.</td></tr>'}</tbody></table></div><h3 style="margin-top:20px">Derniers mouvements</h3><div class="mat-tablewrap"><table class="mat-table"><thead><tr><th>Date</th><th>Matériel</th><th>Mouvement</th><th>Solde</th><th>Motif</th></tr></thead><tbody>${movements.slice(0,30).map(m=>{const x=reserveList.find(y=>y.id===m.reserve_item_id);return `<tr><td>${fmt(m.created_at)}</td><td>${esc(x?.name||'Référence')}</td><td>${m.quantity_change>0?'+':''}${m.quantity_change}</td><td>${m.quantity_after}</td><td>${esc(m.reason)}</td></tr>`}).join('')||'<tr><td colspan="5">Aucun mouvement enregistré.</td></tr>'}</tbody></table></div><p class="mat-desc" style="margin-top:12px">Le stock de la réserve est séparé des inventaires des véhicules et sacs. Chaque mouvement doit être justifié et confirmé.</p>`}
 function showHistory(id){
  const x=issueList.find(i=>i.id===id);if(!x)return;
  const logs=events.filter(e=>e.issue_id===id);
  const zone=$('matEditor')||$('matContent');if(!zone)return;
  const d=document.createElement('div');d.className='mat-msg';d.id='matHistory';d.innerHTML=`<b>Historique — ${esc(x.item_name)}</b><button type="button" class="mat-btn secondary" style="float:right" id="matHistoryClose">Fermer</button>${logs.map(e=>`<p>${fmt(e.happened_at)} : ${esc(e.old_status||'—')} → ${esc(e.new_status||'—')} · ${esc(e.details)}</p>`).join('')||'<p>Aucune modification enregistrée.</p>'}`;
  $('matHistory')?.remove();zone.prepend(d);d.querySelector('#matHistoryClose').onclick=()=>d.remove();d.scrollIntoView({behavior:'smooth',block:'center'});
 }
 async function saveIssue(ev){ev.preventDefault();if(!hasWrite())return;const f=ev.currentTarget,fd=new FormData(f),btn=f.querySelector('button[type=submit]');btn.disabled=true;
  try{const args={p_issue:f.dataset.id,p_status:String(fd.get('status')),p_priority:String(fd.get('priority')),p_replenishment_qty:Number(fd.get('qty')),p_confirmed:fd.get('confirmed')==='true',p_note:String(fd.get('note')).trim()};
   const {error}=await client.rpc('apc_material_update_issue',args);if(error)throw error;activeIssue=null;await refresh();msg('Suivi enregistré avec historique.');
  }catch(e){msg('Enregistrement impossible : '+e.message,true)}finally{btn.disabled=false}
 }
 function addReserveEditor(){const zone=$('matReserveForm');zone.innerHTML=`<div class="mat-editor"><h3>Nouvelle référence en réserve</h3><form id="matReserveNewForm"><div class="mat-form"><label>Matériel *<input name="name" minlength="2" maxlength="160" required></label><label>Catégorie<input name="category" maxlength="160"></label><label>Seuil minimum<input type="number" name="min" value="1" min="0" max="100000" required></label><label>Unité<input name="unit" value="unité" maxlength="40" required></label></div><div class="mat-controls"><button class="mat-btn" type="submit">Créer la référence</button><button class="mat-btn secondary" type="button" id="matCancel">Annuler</button></div></form></div>`;zone.querySelector('#matReserveNewForm').onsubmit=saveReserveNew;zone.querySelector('#matCancel').onclick=()=>zone.innerHTML='';zone.scrollIntoView({behavior:'smooth',block:'center'})}
 async function saveReserveNew(e){e.preventDefault();const f=e.currentTarget,fd=new FormData(f),btn=f.querySelector('button[type=submit]');btn.disabled=true;try{const {error}=await client.rpc('apc_material_add_reserve',{p_name:String(fd.get('name')),p_category:String(fd.get('category')),p_min_quantity:Number(fd.get('min')),p_unit:String(fd.get('unit'))});if(error)throw error;await refresh();msg('Référence créée, stock initial à 0.')}catch(err){msg('Création impossible : '+err.message,true)}finally{btn.disabled=false}}
 function moveEditor(id){const x=reserveList.find(y=>y.id===id),zone=$('matReserveForm');if(!x)return;zone.innerHTML=`<div class="mat-editor"><h3>Entrée / sortie — ${esc(x.name)}</h3><p class="mat-desc">Stock actuel : ${x.quantity} ${esc(x.unit)}</p><form id="matReserveMoveForm" data-id="${esc(id)}"><div class="mat-form"><label>Quantité signée *<input name="delta" type="number" step="1" min="-100000" max="100000" placeholder="+5 pour entrée, -2 pour sortie" required></label><label>Ticket lié (facultatif)<select name="issue"><option value="">Aucun</option>${issueList.filter(i=>i.status!=='Résolue').map(i=>`<option value="${esc(i.id)}">${esc(i.item_name+' · '+i.vehicle_label)}</option>`).join('')}</select></label><label class="mat-full">Motif précis *<textarea name="reason" minlength="5" maxlength="1000" required placeholder="Ex. Réception de commande / matériel remis au VPSP…"></textarea></label></div><div class="mat-controls"><button class="mat-btn" type="submit">Enregistrer le mouvement</button><button class="mat-btn secondary" type="button" id="matCancel">Annuler</button></div></form></div>`;zone.querySelector('#matReserveMoveForm').onsubmit=saveReserveMove;zone.querySelector('#matCancel').onclick=()=>zone.innerHTML='';zone.scrollIntoView({behavior:'smooth',block:'center'})}
 async function saveReserveMove(e){e.preventDefault();const f=e.currentTarget,fd=new FormData(f),btn=f.querySelector('button[type=submit]');btn.disabled=true;try{const delta=Number(fd.get('delta'));if(!Number.isSafeInteger(delta)||!delta)throw Error('Quantité entière non nulle obligatoire.');if(!confirm('Confirmer le mouvement de '+delta+' unité(s) dans la réserve ?'))return;const {error}=await client.rpc('apc_material_move_reserve',{p_item:f.dataset.id,p_delta:delta,p_reason:String(fd.get('reason')).trim(),p_issue:fd.get('issue')||null});if(error)throw error;await refresh();msg('Mouvement de réserve enregistré.')}catch(err){msg('Mouvement impossible : '+err.message,true)}finally{btn.disabled=false}}
 function csvCell(s){return '"'+String(s??'').replace(/"/g,'""')+'"'}
 function exportCsv(){const rows=[['Type','Véhicule / sac','Matériel','Catégorie','Qté','État du ticket','Urgence']];
  if(section==='reappro')issueList.filter(i=>i.status!=='Résolue'&&i.replenishment_confirmed&&i.replenishment_qty>0).forEach(i=>rows.push([kind(i.source_type),i.vehicle_label,i.item_name,i.category,i.replenishment_qty,i.status,i.priority]));
  else issueList.filter(i=>statusFilter==='tous'||(statusFilter==='ouverts'?i.status!=='Résolue':i.status===statusFilter)).forEach(i=>rows.push([kind(i.source_type),i.vehicle_label,i.item_name,i.category,i.replenishment_qty,i.status,i.priority]));
  const text='\ufeff'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n'),url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='APC66_'+(section==='reappro'?'reapprovisionnement':'anomalies')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 function hideTracker(){const panel=$('materialManagePanel');if(panel)panel.hidden=true;}
 function start(){
  const panel=$('materialManagePanel'),btn=$('v6MaterialTrack');if(!panel||!btn)return;
  client=window.supabase?.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true}});
  if(!client)return;
  btn.addEventListener('click',async()=>{const {data}=await client.auth.getSession();if(!data.session){alert('Connectez-vous à APC66.');return}$('v5fleetarea').hidden=true;$('v5workspace').hidden=true;panel.hidden=false;for(const x of document.querySelectorAll('#v5nav .v5navbuttons button'))x.classList.toggle('primary',x===btn);await refresh();panel.scrollIntoView({behavior:'smooth',block:'start'})});
  $('matRefresh')?.addEventListener('click',()=>void refresh());
  for(const id of ['v5fleet','v5vpsp','v5bags'])$(id)?.addEventListener('click',hideTracker);
  client.auth.onAuthStateChange((event,session)=>{if(!session)hideTracker()});
 }
 window.addEventListener('DOMContentLoaded',start);
})();
