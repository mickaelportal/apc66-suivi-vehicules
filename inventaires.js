/* APC66 V5 — Inventaires, module séparé du parc existant. */
(()=>{'use strict';
const $=id=>document.getElementById(id), E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const URL_SUPA='https://deevoohyuvgwixniieje.supabase.co';
const KEY='sb_publishable_Vl8ujkL0YpK4l7u-9hdFeQ_bQhWWX6f';
const EDGE=URL_SUPA+'/functions/v1/apc66-sac-public';
const VPSP_EDGE=URL_SUPA+'/functions/v1/apc66-vpsp-public';
let client, user, isAdmin=false, area='fleet', vehicles=[], bags=[], bagItems=[], vpspItems=[], checks=[], assignments=[], vpspChecks=[], vpspChecksWarning='', selectedBag='', selectedVpsp='';
// Sélection et filtres de l'inventaire : ne concernent que l'affichage.
let vpspViewFilter='all', vpspSearchTerm='';
const vpspOnly=rows=>rows.filter(v=>/^VPSP(?:$|[\s\-_])/i.test(String(v.name||'').trim())).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'fr',{numeric:true}));
function expiryFlag(value){
 const s=String(value||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return 'none';
 const t=new Date(s+'T12:00:00');if(Number.isNaN(t.getTime())||t.toISOString().slice(0,10)!==s)return 'none';
 const now=new Date();now.setHours(12,0,0,0);
 const days=Math.round((t-now)/86400000);
 return days<0?'expired':days<=30?'soon':'ok';
}
const hasShortage=x=>Number(x.actual_qty||0)<Number(x.expected_qty||0);
const hasIssue=x=>hasShortage(x)||expiryFlag(x.expiry)==='expired';
const hasWatch=x=>['soon','expired'].includes(expiryFlag(x.expiry));
const dateFR=s=>s?new Date(s).toLocaleDateString('fr-FR'):'—';
const POUCHES=[['SOIN','🟣 Pochette violette — SOIN','#7952b3'],['BILAN','🔵 Pochette bleue — BILAN','#2474c7'],['EPI','🟡 Pochette jaune — EPI','#b58b00'],['TRAUMA','🟢 Pochette verte — TRAUMA','#218558'],['HÉMORRAGIE','🔴 Pochette rouge — HÉMORRAGIE','#c13c3c'],['GRANDE POCHE','Grande poche','#38536d'],['POCHE DU HAUT','Poche du haut','#38536d'],['POCHE DE DROITE','Poche de droite','#38536d'],['POCHE DE GAUCHE','Poche de gauche','#38536d'],['POCHE FRONTALE','Poche frontale — Plaquette administrative','#38536d']];
const pouchName=k=>POUCHES.find(p=>p[0]===k)?.[1]||'Sans catégorie';
function groupedItems(items,renderer){const groups=POUCHES.map(([key,label,color])=>({key,label,color,items:items.filter(x=>x.pouch===key)}));const unknown=items.filter(x=>!POUCHES.some(p=>p[0]===x.pouch));if(unknown.length)groups.push({key:'',label:'Sans catégorie / à classer',color:'#6b7280',items:unknown});return groups.filter(g=>g.items.length).map(g=>`<section class="apc-pouch" style="border:1px solid #dce4ec;border-left:5px solid ${g.color};border-radius:12px;margin:15px 0;overflow:hidden;background:#fff"><h3 style="margin:0;padding:12px 14px;background:#f5f8fc;font-size:16px">${E(g.label)} <small style="color:#61758b">(${g.items.length})</small></h3>${renderer(g.items)}</section>`).join('')||'<p class="v5notice">Aucun matériel enregistré.</p>'}

// Compatibilité avec les anciennes réponses de la fonction Edge qui omettent « pouch ».
// Le classement enregistré dans Supabase reste prioritaire.
const PUBLIC_POUCH_BY_NAME={"Ciseau Jesco":"SOIN","Sachet épingles à nourrisse":"SOIN","Sparadrap":"SOIN","Savon désinfectant":"SOIN","Unidoses Sérum Physiologique":"SOIN","Compresses stériles":"SOIN","Pansements":"SOIN","Tensiomètre":"BILAN","Saturomètre":"BILAN","Glucomètre (bandelettes, autopiqueurs, sucre)":"BILAN","Thermomètre frontal":"BILAN","Thermomètre auxiliaire":"BILAN","Lampe à pupilles":"BILAN","Masques FFP2":"EPI","Masques chirurgicaux":"EPI","Lunettes de protection":"EPI","Kits EPI (blouses, charlottes, sur-chaussures)":"EPI","Écharpes":"TRAUMA","Poches de froid":"TRAUMA","Bandes":"TRAUMA","Garrot Tourniquet":"HÉMORRAGIE","Pansements israéliens":"HÉMORRAGIE","Compresses hémostatiques":"HÉMORRAGIE","Collier cervical réglable adulte":"GRANDE POCHE","Collier cervical réglable enfant":"GRANDE POCHE","Bouteilles d'eau":"POCHE DU HAUT","Champs stériles":"POCHE DE DROITE","Gants stériles":"POCHE DE DROITE","Vomix":"POCHE DE DROITE","Couvertures de survie":"POCHE DE DROITE","Gel hydroalcoolique":"POCHE DE GAUCHE","Kit nettoyage":"POCHE DE GAUCHE","Boîte OPCT":"POCHE DE GAUCHE","Sachet de gants":"POCHE DE GAUCHE","Fiches bilan":"POCHE FRONTALE","Mains courantes":"POCHE FRONTALE","Carnet de refus de soins":"POCHE FRONTALE","Fiches d'utilisation de matériel":"POCHE FRONTALE","Bloc de fiches bilan simplifiées":"POCHE FRONTALE","Plaquette dure":"POCHE FRONTALE","Déclarations AES":"POCHE FRONTALE","Fiches d'utilisation DSA":"POCHE FRONTALE"};
const normalizeMaterialName=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/gi,' ').trim().replace(/\s+/g,' ').toLowerCase();
const PUBLIC_POUCH_NORMALIZED=Object.fromEntries(Object.entries(PUBLIC_POUCH_BY_NAME).map(([name,pouch])=>[normalizeMaterialName(name),pouch]));
function resolvePublicPouch(item){
 const explicit=String(item.pouch||'').trim().toUpperCase();
 if(POUCHES.some(([key])=>key===explicit))return explicit;
 return PUBLIC_POUCH_NORMALIZED[normalizeMaterialName(item.name)]||'';
}
const btn=(label,action,id='',cls='')=>`<button type="button" class="btn ${cls}" data-v5="${action}" data-id="${E(id)}">${E(label)}</button>`;
const archiveButtonCSS=document.createElement('style');archiveButtonCSS.textContent='#v5workspace .btn.danger{color:#a12727;border-color:#e8c1c1;background:#fff6f6}#v5workspace .btn.danger:hover{background:#ffebeb}';document.head.appendChild(archiveButtonCSS);
const formField=(label,name,value='',type='text',extra='')=>`<label>${E(label)}<input name="${name}" type="${type}" value="${E(value)}" ${extra}></label>`;
const itemRow=(it,kind)=>`<tr><td>${E(it.name)}</td><td>${E(it.pouch?pouchName(it.pouch):(it.location||'—'))}</td><td>${E(it.expected_qty)}</td><td>${E(it.actual_qty)}</td><td>${E(it.expiry||'—')}</td><td>${btn('Modifier','editItem',it.id)} ${btn('Supprimer','deleteItem',it.id)}</td></tr>`;
const vpspSort=(a,b)=>Number(a.category_order||0)-Number(b.category_order||0)||String(a.category||'').localeCompare(String(b.category||''),'fr')||Number(a.sort_order||0)-Number(b.sort_order||0)||String(a.name||'').localeCompare(String(b.name||''),'fr');
function vpspGroups(items){const groups=new Map();for(const item of [...items].sort(vpspSort)){const category=String(item.category||'').trim()||'Sans catégorie';if(!groups.has(category))groups.set(category,[]);groups.get(category).push(item)}return [...groups.entries()].map(([category,rows])=>({category,rows}));}
function vpspCategoryList(items){
 const groups=vpspGroups(items);
 return groups.map(({category,rows},groupIndex)=>{
  const issues=rows.filter(hasIssue).length;
  return `<details class="apc-vpsp-group" open>
   <summary><span class="apc-vpsp-group-name">${E(category)}</span><span class="apc-vpsp-group-meta">${rows.length} référence${rows.length>1?'s':''}${issues?' · '+issues+' à vérifier':''}</span></summary>
   <div class="apc-vpsp-order"><span>Organisation de la catégorie</span><button type="button" class="btn" title="Monter cette catégorie" aria-label="Monter la catégorie ${E(category)}" data-v5="vpspCategoryUp" data-id="${E(category)}" ${groupIndex===0?'disabled':''}>↑</button><button type="button" class="btn" title="Descendre cette catégorie" aria-label="Descendre la catégorie ${E(category)}" data-v5="vpspCategoryDown" data-id="${E(category)}" ${groupIndex===groups.length-1?'disabled':''}>↓</button></div>
   <div class="v5table"><table><thead><tr><th>Référence</th><th>Emplacement</th><th>Quantité</th><th>Péremption</th><th>État du stock</th><th>Actions</th></tr></thead><tbody>${rows.map((it,itemIndex)=>{
    const shortage=hasShortage(it),exp=expiryFlag(it.expiry),issue=hasIssue(it),watch=hasWatch(it);
    const statuses=[...(shortage?['<span class="apc-vpsp-status danger">Stock insuffisant</span>']:[]),...(exp==='expired'?['<span class="apc-vpsp-status danger">Périmé</span>']:exp==='soon'?['<span class="apc-vpsp-status warning">À surveiller</span>']:[])];
    const statusHTML=statuses.join(' ')||'<span class="apc-vpsp-status ok">Sans écart connu</span>';
    return `<tr data-vpsp-issue="${issue?'1':'0'}" data-vpsp-watch="${watch?'1':'0'}">
      <td data-label="Matériel"><strong class="apc-vpsp-material-name">${E(it.name)}</strong></td>
      <td data-label="Emplacement">${E(it.location||'—')}</td>
      <td data-label="Quantité"><strong>${E(it.actual_qty)} / ${E(it.expected_qty)}</strong><small>Présent / attendu</small></td>
      <td data-label="Péremption">${it.expiry?E(dateFR(it.expiry)):'—'}</td>
      <td data-label="État">${statusHTML}</td>
      <td data-label="Actions"><div class="apc-vpsp-row-actions"><button type="button" class="btn" title="Monter le matériel" aria-label="Monter ${E(it.name)}" data-v5="vpspItemUp" data-id="${E(it.id)}" ${itemIndex===0?'disabled':''}>↑</button><button type="button" class="btn" title="Descendre le matériel" aria-label="Descendre ${E(it.name)}" data-v5="vpspItemDown" data-id="${E(it.id)}" ${itemIndex===rows.length-1?'disabled':''}>↓</button>${btn('Modifier','editItem',it.id)} ${btn('Supprimer','deleteItem',it.id)}</div></td>
    </tr>`;
   }).join('')}</tbody></table></div>
  </details>`;
 }).join('')||'<p class="apc-vpsp-empty">Aucune référence enregistrée pour ce VPSP. Utilisez « Ajouter du matériel » ou « Importer CSV » pour commencer.</p>';
}
function filterVpspRows(){
 const view=$('v5workspace');if(!view)return;
 const input=$('vpspSearch');const q=String(input?.value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 let count=0;
 view.querySelectorAll('.apc-vpsp-group').forEach(group=>{
  let visible=0;
  group.querySelectorAll('tbody tr').forEach(row=>{
   const text=String(row.textContent||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   const fitsText=!q||text.includes(q);
   const fitsState=vpspViewFilter==='all'||(vpspViewFilter==='issues'&&row.dataset.vpspIssue==='1')||(vpspViewFilter==='watch'&&row.dataset.vpspWatch==='1');
   row.hidden=!(fitsText&&fitsState);if(!row.hidden){visible++;count++;}
  });
  group.hidden=visible===0;
  if((q||vpspViewFilter!=='all')&&visible)group.open=true;
 });
 const feedback=$('vpspFilterFeedback');if(feedback)feedback.textContent=count?`${count} référence${count>1?'s':''} affichée${count>1?'s':''}`:'Aucun matériel ne correspond à la recherche.';
 view.querySelectorAll('[data-vpsp-filter]').forEach(b=>{const active=b.dataset.vpspFilter===vpspViewFilter;b.classList.toggle('is-active',active);b.setAttribute('aria-pressed',String(active));});
}
async function reorderVpsp(action,id){
 const groups=vpspGroups(vpspItems.filter(x=>x.vehicle_id===selectedVpsp));
 if(action==='vpspCategoryUp'||action==='vpspCategoryDown'){
  const i=groups.findIndex(x=>x.category===id),j=i+(action.endsWith('Up')?-1:1);
  if(i<0||j<0||j>=groups.length)return;
  [groups[i],groups[j]]=[groups[j],groups[i]];
 }else{
  const group=groups.find(g=>g.rows.some(x=>x.id===id));if(!group)return;
  const i=group.rows.findIndex(x=>x.id===id),j=i+(action.endsWith('Up')?-1:1);
  if(j<0||j>=group.rows.length)return;
  [group.rows[i],group.rows[j]]=[group.rows[j],group.rows[i]];
 }
 const rows=groups.flatMap((g,i)=>g.rows.map((it,j)=>({id:it.id,category:g.category==='Sans catégorie'?'':g.category,category_order:i,sort_order:j})));
 const res=await client.rpc('apc_vpsp_reorder',{p_vehicle:selectedVpsp,p_rows:rows});
 if(res.error)throw Error(res.error.message+' — vérifiez le SQL de l’étape 3.');
 await reload();
}
function vpspCheckList(vid){
 const records=vpspChecks.filter(c=>c.vehicle_id===vid);
 const last=records[0];
 const banner=last?`<div class="v5notice"><b>Dernier contrôle :</b> ${E(new Date(last.checked_at).toLocaleString('fr-FR'))} · ${E(last.rescuer_name)} · ${Number(last.nonconforming_count)?`<b style="color:#a43417">${Number(last.nonconforming_count)} anomalie(s) / écart(s)</b>`:'<b style="color:#15803d">Aucun écart constaté</b>'}. <small>Ce relevé ne modifie pas le stock officiel.</small></div>`:'<div class="v5notice">Aucun contrôle QR enregistré pour ce VPSP. Le stock officiel reste indépendant des contrôles terrain.</div>';
 const list=records.slice(0,12).map(c=>`<div class="record" style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><div><b>${E(c.check_type==='avant'?'Avant DPS':c.check_type==='apres'?'Après DPS':'Contrôle périodique')}</b> · ${E(new Date(c.checked_at).toLocaleString('fr-FR'))}<div class="v5small">${E(c.rescuer_name)}${c.dps_name?' · '+E(c.dps_name):''} · ${Number(c.nonconforming_count)} écart(s)</div></div><div style="display:flex;gap:7px;flex-wrap:wrap">${btn('Voir le détail','showVpspCheck',c.id)}${isAdmin?btn('Supprimer','archiveVpspCheck',c.id,'danger'):''}</div></div>`).join('');
 return `<section style="margin-top:24px"><h3>Historique des contrôles QR du VPSP</h3>${vpspChecksWarning?`<p class="v5notice" role="alert">${E(vpspChecksWarning)}</p>`:''}${banner}${list||''}</section>`;
}
async function showVpspCheckDetails(id){
 const {data,error}=await client.from('apc_vpsp_inventory_checks').select('*').eq('id',id).single();
 if(error)throw Error(error.message);
 const rows=Array.isArray(data.results)?data.results:[];
 const w=$('v5workspace');const old=w.querySelector('#v5editor');old?.remove();
 const box=document.createElement('section');box.id='v5editor';box.className='record';
 box.innerHTML=`<h3>Contrôle du ${E(new Date(data.checked_at).toLocaleString('fr-FR'))}</h3><p>${E(data.check_type==='avant'?'Avant DPS':data.check_type==='apres'?'Après DPS':'Périodique')} · ${E(data.rescuer_name)} ${data.dps_name?'· DPS : '+E(data.dps_name):''}</p><p><strong>${E(data.total_items)} matériels contrôlés · ${E(data.nonconforming_count)} écart(s)</strong></p><p>${E(data.observations||'Aucune observation.')}</p><div class="v5table"><table><thead><tr><th>Matériel</th><th>Catégorie</th><th>Attendu</th><th>Constaté</th><th>État</th><th>Écart</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${E(r.name)}</td><td>${E(r.category)}</td><td>${E(r.expected_qty)}</td><td>${E(r.actual_qty)}</td><td>${E(r.state)}</td><td>${r.anomaly?'<b style="color:#a43417">À vérifier</b>':'Conforme'}</td></tr>`).join('')}</tbody></table></div><button type="button" class="btn" id="vpspCheckClose">Fermer le détail</button>`;
 w.prepend(box);box.querySelector('#vpspCheckClose').onclick=()=>box.remove();box.scrollIntoView({behavior:'smooth',block:'start'});
}

function setArea(next){area=next;$('v5fleetarea').hidden=next!=='fleet';$('v5workspace').hidden=next==='fleet';for(const [id,key] of [['v5fleet','fleet'],['v5vpsp','vpsp'],['v5bags','bags']])$(id).classList.toggle('primary',key===next);if(next!=='fleet')render();}
function msg(t){const x=$('v5message');if(x)x.textContent=t;else alert(t)}
async function init(){
 if(!window.supabase){return}
 client=window.supabase.createClient(URL_SUPA,KEY,{auth:{persistSession:true,autoRefreshToken:true}});
 for(const [id,key] of [['v5fleet','fleet'],['v5vpsp','vpsp'],['v5bags','bags']])$(id).onclick=()=>setArea(key);
 const hash=location.hash.match(/^#sac=([0-9a-f-]{36})$/i);
 if(hash){await showPublic(hash[1]);return}
 const vpspHash=location.hash.match(/^#vpsp=([0-9a-f-]{36})$/i);
 if(vpspHash){await showPublicVpsp(vpspHash[1]);return}
 client.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;if(user&&area!=='fleet')reload().catch(err=>msg(err.message));});
 const {data}=await client.auth.getSession();user=data.session?.user||null;
 if(user)await reload();
}
async function reload(){
 if(!user)return;
 const role=await client.from('profiles').select('role').eq('id',user.id).maybeSingle();
 isAdmin=!role.error&&role.data?.role==='admin';
 const tables=['vehicles','apc_vpsp_items','apc_bags','apc_bag_items','apc_bag_checks','apc_bag_assignments'];
 const res=await Promise.all(tables.map(t=>t==='apc_bag_checks'?client.from(t).select('*').is('archived_at',null):client.from(t).select('*')));
 const err=res.find(x=>x.error);if(err)throw Error(err.error.message+' — exécutez le script 01_inventaires.sql si nécessaire.');
 [vehicles,vpspItems,bags,bagItems,checks,assignments]=res.map(x=>x.data||[]);
 // La gestion d'inventaire reste accessible même si la migration V6 n'a pas été appliquée.
 const cr=await client.from('apc_vpsp_inventory_checks')
   .select('id,vehicle_id,checked_at,check_type,rescuer_name,dps_name,total_items,nonconforming_count')
   .is('archived_at',null).order('checked_at',{ascending:false}).limit(200);
 vpspChecks=cr.error?[]:(cr.data||[]);
 vpspChecksWarning=cr.error?'Historique V6 indisponible : exécutez le SQL étape 3.':'';
 render();
}
async function mutate(table,action,payload){
 let q=client.from(table);
 const r=action==='delete'?await q.delete().eq('id',payload):action==='insert'?await q.insert(payload):await q.update(payload.values).eq('id',payload.id);
 if(r.error)throw Error(r.error.message);await reload();
}
function render(){if(area==='fleet')return;
 const w=$('v5workspace');if(!w)return;
 let html='';
 if(area==='vpsp'){
  const fleet=vpspOnly(vehicles);
  selectedVpsp=fleet.some(v=>v.id===selectedVpsp)?selectedVpsp:(fleet[0]?.id||'');
  const v=fleet.find(x=>x.id===selectedVpsp);
  const records=vpspItems.filter(x=>x.vehicle_id===selectedVpsp);
  const alerts=records.filter(hasIssue).length;
  const shortages=records.filter(hasShortage).length;
  const watch=records.filter(hasWatch).length;
  const last=vpspChecks.find(c=>c.vehicle_id===selectedVpsp);
  const numAlert=last?Number(last.nonconforming_count||0):0;
  html+=`<div class="apc-vpsp-hero"><div><div class="apc-vpsp-eyebrow">APC66 · LOGISTIQUE OPÉRATIONNELLE</div><h2>Inventaire VPSP</h2><p>Un accès rapide aux dotations, écarts de stock, dates de péremption et contrôles terrain.</p></div><div class="apc-vpsp-hero-count"><strong>${fleet.length}</strong><span>VPSP référencé${fleet.length>1?'s':''}</span></div></div><p id="v5message" class="apc-vpsp-info" role="status">Les données de stock proviennent de Supabase. Les contrôles QR sont tracés séparément et ne modifient pas les quantités officielles.</p>`;
  if(!fleet.length){
   html+='<div class="apc-vpsp-empty">Aucun véhicule dont le nom commence par « VPSP » n’est enregistré dans le parc. Les autres véhicules restent visibles dans Parc automobile.</div>';
  }else{
   html+=`<div class="apc-vpsp-unit-top"><div><span class="apc-vpsp-section-eyebrow">01 / SÉLECTION</span><h3>Choisir un VPSP</h3></div><label class="apc-vpsp-mobile-select">Véhicule<select id="v5vehicle">${fleet.map(x=>`<option value="${E(x.id)}" ${selectedVpsp===x.id?'selected':''}>${E(x.name)} · ${E(x.plate||'Sans immatriculation')}</option>`).join('')}</select></label></div>`;
   html+='<div class="apc-vpsp-fleet" role="group" aria-label="Sélection des véhicules VPSP">'+fleet.map(x=>{
    const its=vpspItems.filter(it=>it.vehicle_id===x.id);
    const errors=its.filter(hasIssue).length;
    const check=vpspChecks.find(c=>c.vehicle_id===x.id);
    const qrErrors=Number(check?.nonconforming_count||0);
    const cardState=errors?`${errors} à vérifier`:qrErrors?`${qrErrors} écart(s) QR`:its.length?'Sans écart stock':'À renseigner';
    const cardClass=(errors||qrErrors)?'needs-attention':its.length?'ok':'neutral';
    const active=x.id===selectedVpsp;
    return `<button type="button" class="apc-vpsp-unit ${active?'is-selected':''}" data-vpsp-select="${E(x.id)}" aria-pressed="${active}"><span class="apc-vpsp-unit-head"><span class="apc-vpsp-unit-icon" aria-hidden="true">✚</span><span class="apc-vpsp-unit-state ${cardClass}">${E(cardState)}</span></span><strong>${E(x.name)}</strong><small>${E(x.plate||'Immatriculation non renseignée')}</small><span class="apc-vpsp-unit-foot">${its.length} références <span aria-hidden="true">·</span> ${check?'Contrôlé le '+dateFR(check.checked_at):'Aucun contrôle QR'}</span></button>`;
   }).join('')+'</div>';
   html+=`<div class="apc-vpsp-section-head"><div><span class="apc-vpsp-section-eyebrow">02 / VUE D’ENSEMBLE</span><h3>${E(v.name)} <span class="apc-vpsp-plate">${E(v.plate||'')}</span></h3></div><div class="apc-vpsp-selected-state">Inventaire officiel · consultation & gestion</div></div>`;
   html+=`<div class="apc-vpsp-kpis">
    <div class="apc-vpsp-kpi"><span>Références suivies</span><strong>${records.length}</strong><small>${vpspGroups(records).length} catégories</small></div>
    <button type="button" class="apc-vpsp-kpi is-action ${alerts?'alert':''}" data-vpsp-kpi="issues"><span>Écarts de stock / péremptions</span><strong>${alerts}</strong><small>${shortages} référence${shortages>1?'s':''} sous la quantité attendue · voir</small></button>
    <button type="button" class="apc-vpsp-kpi is-action ${watch?'watch':''}" data-vpsp-kpi="watch"><span>Dates à surveiller (30 j)</span><strong>${watch}</strong><small>Périmées ou proches d'échéance · voir</small></button>
    <div class="apc-vpsp-kpi"><span>Dernier contrôle QR</span><strong class="apc-vpsp-kpi-date">${last?E(dateFR(last.checked_at)):'—'}</strong><small>${last?(numAlert?numAlert+' écart(s) constaté(s)':'Aucun écart constaté'):'Aucun contrôle enregistré'}</small></div>
   </div>`;
   html+=`<div class="apc-vpsp-workbar"><div><span class="apc-vpsp-section-eyebrow">03 / INVENTAIRE</span><h3>Matériel embarqué</h3><p>${records.length} référence${records.length>1?'s':''} dans ${E(v.name)}. Cliquez sur une catégorie pour l'ouvrir ou la fermer.</p></div><div class="apc-vpsp-actions">${btn('＋ Ajouter du matériel','addVpsp','', 'primary')}${btn('Importer CSV','importVpsp')}${btn('Exporter CSV','exportVpsp')}${btn('QR code inventaire','qrVpsp')}</div></div>`;
   html+=`<div class="apc-vpsp-filters"><label class="apc-vpsp-search-label" for="vpspSearch">Rechercher un matériel<input id="vpspSearch" type="search" placeholder="Nom, catégorie, emplacement…" value="${E(vpspSearchTerm)}" autocomplete="off"></label><div class="apc-vpsp-filter-controls" role="group" aria-label="Filtrer les références"><button type="button" data-vpsp-filter="all" class="apc-vpsp-filter">Tous</button><button type="button" data-vpsp-filter="issues" class="apc-vpsp-filter">Écarts</button><button type="button" data-vpsp-filter="watch" class="apc-vpsp-filter">Péremptions</button></div><span id="vpspFilterFeedback" class="apc-vpsp-result-count" role="status"></span></div>`;
   html+='<div class="apc-vpsp-categories">'+vpspCategoryList(records)+'</div>';
   html+='<div class="apc-vpsp-history">'+vpspCheckList(selectedVpsp)+'</div>';
  }
 }else{
  html='<h2>Inventaire des sacs</h2><p id="v5message" class="v5small">Les données sont enregistrées dans Supabase. Les QR codes permettent les contrôles terrain des sacs.</p>';
  html+='<div class="v5row">'+btn('Créer un sac','addBag')+'<label>Sac : <select id="v5bag">'+bags.map(b=>`<option value="${E(b.id)}" ${selectedBag===b.id?'selected':''}>${E(b.name)} — ${E(b.vehicle_id?(vehicles.find(v=>v.id===b.vehicle_id)?.name||'VPSP'):(b.location||'Local'))}</option>`).join('')+'</select></label></div>';
  const bag=bags.find(b=>b.id===(selectedBag||bags[0]?.id));if(bag){selectedBag=bag.id;
   html+='<div class="v5row">'+btn('Modifier / affecter le sac','editBag',bag.id)+btn('Ajouter du matériel','addBagItem')+btn('Importer CSV','importBag')+btn('Exporter CSV','exportBag')+btn('QR code du sac','qrBag',bag.id)+'</div>';
   html+=groupedItems(bagItems.filter(x=>x.bag_id===bag.id),listItems);
   html+='<h3>Derniers contrôles</h3>'+(checks.filter(x=>x.bag_id===bag.id).sort((a,b)=>b.checked_at.localeCompare(a.checked_at)).slice(0,12).map(x=>`<div class="record"><b>${x.check_type==='avant'?'Avant DPS':'Après DPS'}</b> — ${E(x.dps_name)} — ${E(x.rescuer_name)} <span class="v5small">${new Date(x.checked_at).toLocaleString('fr-FR')}</span><div>${E(x.observations||'')}</div>${isAdmin?'<div style="margin-top:7px">'+btn('Supprimer','archiveBagCheck',x.id,'danger')+'</div>':''}</div>`).join('')||'<p>Aucun contrôle.</p>');
   html+='<h3>Historique des affectations</h3>'+(assignments.filter(x=>x.bag_id===bag.id).sort((a,b)=>b.changed_at.localeCompare(a.changed_at)).slice(0,10).map(x=>`<div class="record">${new Date(x.changed_at).toLocaleString('fr-FR')} — ${E(x.old_location||'VPSP')} → ${E(x.new_location||'VPSP')}</div>`).join('')||'<p>Aucun transfert.</p>');
  }else html+='<p>Crée un premier sac pour commencer.</p>';
 }
 w.innerHTML=html;
 $('v5vehicle')?.addEventListener('change',e=>{selectedVpsp=e.target.value;vpspViewFilter='all';vpspSearchTerm='';render()});
 w.querySelectorAll('[data-vpsp-select]').forEach(b=>b.addEventListener('click',()=>{selectedVpsp=b.dataset.vpspSelect;vpspViewFilter='all';vpspSearchTerm='';render()}));
 w.querySelectorAll('[data-vpsp-filter]').forEach(b=>b.addEventListener('click',()=>{vpspViewFilter=b.dataset.vpspFilter;filterVpspRows()}));
 w.querySelectorAll('[data-vpsp-kpi]').forEach(b=>b.addEventListener('click',()=>{vpspViewFilter=b.dataset.vpspKpi;filterVpspRows();$('vpspSearch')?.scrollIntoView({behavior:'smooth',block:'center'})}));
 $('vpspSearch')?.addEventListener('input',e=>{vpspSearchTerm=e.target.value;filterVpspRows()});
 if(area==='vpsp'&&selectedVpsp)filterVpspRows();
 $('v5bag')?.addEventListener('change',e=>{selectedBag=e.target.value;render()});
 w.querySelectorAll('[data-v5]').forEach(b=>b.onclick=()=>handle(b.dataset.v5,b.dataset.id));
}
function listItems(items){return '<div class="v5table"><table><thead><tr><th>Matériel</th><th>Emplacement</th><th>Attendu</th><th>Présent</th><th>Péremption</th><th>Actions</th></tr></thead><tbody>'+items.map(x=>itemRow(x)).join('')+'</tbody></table></div>'+(items.length?'':'<p class="v5notice">Aucun matériel enregistré. Ajoutez une ligne ou importez un CSV.</p>')}
function promptForm(title,fields,cb){
 const w=$('v5workspace');const old=w.querySelector('#v5editor');old?.remove();
 const box=document.createElement('div');box.id='v5editor';box.className='record';box.innerHTML=`<h3>${E(title)}</h3><form id="v5form"><div class="v5form">${fields}</div><div class="v5row"><button class="btn primary" type="submit">Enregistrer</button><button class="btn" type="button" id="v5cancel">Annuler</button></div></form>`;
 w.prepend(box);box.querySelector('#v5cancel').onclick=()=>box.remove();box.querySelector('form').onsubmit=async e=>{e.preventDefault();const o=Object.fromEntries(new FormData(e.target).entries());try{await cb(o);box.remove()}catch(err){alert(err.message)}};box.scrollIntoView({behavior:'smooth',block:'start'});
}
const int=n=>Math.max(0,Math.floor(Number(n)||0));
function itemFields(x={},isVpsp=false){return formField('Matériel *','name',x.name||'','text','required maxlength="160"')+(isVpsp?formField('Catégorie','category',x.category||'')+formField('Emplacement (facultatif)','location',x.location||''):'<label>Catégorie<select name="pouch" required>'+POUCHES.map(p=>`<option value="${E(p[0])}" ${x.pouch===p[0]?'selected':''}>${E(p[1])}</option>`).join('')+'</select></label>')+formField('Quantité attendue','expected_qty',x.expected_qty??1,'number','min="0" required')+formField('Quantité présente','actual_qty',x.actual_qty??1,'number','min="0" required')+formField('Péremption','expiry',x.expiry||'','date')+formField('Observations','notes',x.notes||'');}
function bagFields(b={}){return formField('Nom du sac *','name',b.name||'','text','required maxlength="160"')+formField('Type','bag_type',b.bag_type||'')+'<label>Affectation<select name="vehicle_id"><option value="">Local APC66</option>'+vehicles.map(v=>`<option value="${E(v.id)}" ${b.vehicle_id===v.id?'selected':''}>${E(v.name)}</option>`).join('')+'</select></label>'+formField('Emplacement au local','location',b.location||'Local APC66');}
async function handle(action,id){try{
 const bag=bags.find(b=>b.id===selectedBag);
 if(action.startsWith('vpspItem')||action.startsWith('vpspCategory')){
   if(area!=='vpsp')return;
   await reorderVpsp(action,id);return;
 }
 if(action==='showVpspCheck'){await showVpspCheckDetails(id);return}
 if(action==='archiveVpspCheck'||action==='archiveBagCheck'){
  if(!isAdmin)throw Error('Action réservée aux administrateurs APC66.');
  const kind=action==='archiveVpspCheck'?'vpsp':'sac';
  const label=kind==='vpsp'?'ce contrôle VPSP':'ce contrôle du sac';
  if(!confirm('Supprimer '+label+' des historiques courants ?\n\nLes données restent conservées en archive de sécurité. Les anomalies déjà prises en charge ne peuvent pas être supprimées.'))return;
  const reason=prompt('Motif de la suppression (8 caractères minimum) :','Contrôle saisi par erreur');
  if(reason===null)return;
  if(reason.trim().length<8||reason.trim().length>500)throw Error('Motif obligatoire : 8 à 500 caractères.');
  const result=await client.rpc('apc66_admin_archive_history',{p_kind:kind,p_id:id,p_reason:reason.trim()});
  if(result.error)throw Error(result.error.message);
  await reload();
  msg('Contrôle retiré de l’historique actif. Archive conservée.');return;
 }

 if(action==='addVpsp'||action==='addBagItem'||action==='editItem'){
  const vpsp=area==='vpsp',table=vpsp?'apc_vpsp_items':'apc_bag_items',items=vpsp?vpspItems:bagItems;
  const x=items.find(i=>i.id===id)||{};
  promptForm(x.id?'Modifier le matériel':'Ajouter du matériel',itemFields(x,vpsp),async o=>{
   const data={name:o.name.trim(),expected_qty:int(o.expected_qty),actual_qty:int(o.actual_qty),expiry:o.expiry||null,notes:o.notes||''};
   if(vpsp){data.location=o.location||'';data.category=(o.category||'').trim()}else data.pouch=o.pouch;
   if(x.id)await mutate(table,'update',{id:x.id,values:data});else await mutate(table,'insert',{...data,...(vpsp?{vehicle_id:selectedVpsp}:{bag_id:selectedBag})});
  });return;
 }
 if(action==='deleteItem'){
  if(!confirm('Supprimer cette ligne de matériel ?'))return;
  await mutate(area==='vpsp'?'apc_vpsp_items':'apc_bag_items','delete',id);return;
 }
 if(action==='addBag'||action==='editBag'){
  const b=bags.find(x=>x.id===id)||{};
  promptForm(b.id?'Modifier le sac':'Créer un sac',bagFields(b),async o=>{
   const data={name:o.name.trim(),bag_type:o.bag_type||'',vehicle_id:o.vehicle_id||null,location:o.vehicle_id?'':(o.location||'Local APC66')};
   if(b.id){await mutate('apc_bags','update',{id:b.id,values:data});if(b.vehicle_id!==data.vehicle_id||b.location!==data.location)await mutate('apc_bag_assignments','insert',{bag_id:b.id,old_vehicle_id:b.vehicle_id,new_vehicle_id:data.vehicle_id,old_location:b.vehicle_id?'VPSP':b.location,new_location:data.vehicle_id?'VPSP':data.location,actor_id:user.id})}
   else await mutate('apc_bags','insert',data);
  });return;
 }
 if(action==='qrVpsp'){
  const v=vehicles.find(x=>x.id===selectedVpsp);
  if(!v)throw Error('Sélectionnez un VPSP.');
  if(!/^[0-9a-f-]{36}$/i.test(v.vpsp_inventory_token||''))throw Error('Jeton inventaire absent. Exécutez le SQL QR inventaire VPSP dans Supabase, puis actualisez APC66.');
  const url=new URL(location.href);url.hash='vpsp='+v.vpsp_inventory_token;
  promptForm('QR code — Inventaire '+v.name,`<div style="grid-column:1/-1"><div id="v5qr" style="background:#fff;padding:12px;width:max-content;border:1px solid #dce5ef;border-radius:12px"></div><p class="v5small">Chaque VPSP possède son QR. Le scan donne accès à l'inventaire en lecture seule, sans connexion. Ne partagez ce lien qu'avec les personnes concernées.</p><input readonly value="${E(url.href)}" style="width:100%;margin-bottom:10px"><button type="button" class="btn" id="vpspDownloadQR">Télécharger le QR en PNG</button></div>`,async()=>{});
  const f=$('v5editor');f.querySelector('form').onsubmit=e=>{e.preventDefault();navigator.clipboard?.writeText(url.href).then(()=>alert('Lien copié')).catch(()=>prompt('Copier le lien',url.href))};f.querySelector('button[type=submit]').textContent='Copier le lien';
  if(window.QRCode){new QRCode(f.querySelector('#v5qr'),{text:url.href,width:240,height:240,colorDark:'#0c3568',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});}else f.querySelector('#v5qr').textContent='Bibliothèque QR indisponible';
  f.querySelector('#vpspDownloadQR').onclick=()=>{
   const canvas=f.querySelector('#v5qr canvas'),img=f.querySelector('#v5qr img');
   const download=(src)=>{const a=document.createElement('a');a.href=src;a.download='QR-inventaire-'+String(v.name||'VPSP').replace(/[^a-z0-9-]/gi,'-')+'.png';document.body.appendChild(a);a.click();a.remove()};
   if(canvas)download(canvas.toDataURL('image/png'));else if(img)download(img.src);else alert('QR indisponible.');
  };return;
 }
 if(action==='qrBag'){
  const b=bags.find(x=>x.id===id);const url=new URL(location.href);url.hash='sac='+b.public_token;
  promptForm('QR code du sac',`<div style="grid-column:1/-1"><div id="v5qr" style="background:#fff;padding:12px;width:max-content"></div><p class="v5small">Ce lien permet un contrôle sans mot de passe. Ne diffusez le QR code qu'aux personnes concernées.</p><input readonly value="${E(url.href)}" style="width:100%"></div>`,async()=>{});
  const f=$('v5editor');f.querySelector('form').onsubmit=e=>{e.preventDefault();navigator.clipboard?.writeText(url.href).then(()=>alert('Lien copié')).catch(()=>prompt('Copier le lien',url.href))};f.querySelector('button[type=submit]').textContent='Copier le lien';
  if(window.QRCode)new QRCode(f.querySelector('#v5qr'),{text:url.href,width:220,height:220});else f.querySelector('#v5qr').textContent='Bibliothèque QR indisponible';return;
 }
 if(action.startsWith('import')){importCSV(action==='importVpsp'?'apc_vpsp_items':'apc_bag_items');return}
 if(action.startsWith('export')){exportCSV(action==='exportVpsp'?vpspItems.filter(x=>x.vehicle_id===selectedVpsp):bagItems.filter(x=>x.bag_id===selectedBag));return}
 }catch(err){alert('Action impossible : '+err.message)}}
function parseCSV(t){const first=t.replace(/^\uFEFF/,'').split(/\r?\n/).filter(Boolean);if(first.length<2)throw Error('CSV vide');const sep=(first[0].match(/;/g)||[]).length>=(first[0].match(/,/g)||[]).length?';':',';
 function split(line){const a=[];let v='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(q&&line[i+1]==='"'){v+='"';i++}else q=!q}else if(c===sep&&!q){a.push(v);v=''}else v+=c}a.push(v);return a}
 const cols=split(first.shift()).map(x=>x.trim().toLowerCase());return first.map(l=>Object.fromEntries(split(l).map((v,i)=>[cols[i],v.trim()])))}
function importCSV(table){
 const inp=document.createElement('input');inp.type='file';inp.accept='.csv,text/csv';
 inp.onchange=async()=>{
  if(!inp.files[0])return;
  try{
   const rows=parseCSV(await inp.files[0].text());
   if(rows.length>500)throw Error('Maximum 500 lignes par import');
   const vpsp=table==='apc_vpsp_items';
   if(vpsp&&!selectedVpsp)throw Error('Choisissez un VPSP avant l’import.');
   if(!vpsp&&!selectedBag)throw Error('Choisissez un sac avant l’import.');
   const categories=new Map();
   const existing=(vpsp?vpspItems.filter(x=>x.vehicle_id===selectedVpsp):bagItems.filter(x=>x.bag_id===selectedBag));
   const existingNames=new Set(existing.map(x=>(x.name||'').trim().toLocaleLowerCase('fr')));
   const newRows=[];
   let duplicates=0;
   for(const [idx,r] of rows.entries()){
    const name=String(r.materiel||r.matériel||r.nom||r.name||'').trim();
    if(!name||name.length>160)throw Error('Matériel manquant ou trop long à la ligne '+(idx+2));
    const rawQty=r.quantite_attendue??r.quantité_attendue??r.expected_qty??'1';
    const rawPresent=r.quantite_presente??r.quantité_présente??r.actual_qty??'0';
    const qty=Number(rawQty),present=Number(rawPresent);
    if(!Number.isSafeInteger(qty)||qty<0||!Number.isSafeInteger(present)||present<0)throw Error('Quantité invalide à la ligne '+(idx+2));
    const key=name.toLocaleLowerCase('fr');
    if(existingNames.has(key)){duplicates++;continue}
    existingNames.add(key);
    const common={name,expected_qty:qty,actual_qty:present,expiry:r.peremption||r.péremption||r.expiry||null,notes:r.observations||r.notes||''};
    if(vpsp){
      const category=String(r.categorie||r.catégorie||r.category||r.emplacement||'Sans catégorie').trim()||'Sans catégorie';
      if(!categories.has(category))categories.set(category,categories.size);
      newRows.push({...common,vehicle_id:selectedVpsp,category,category_order:categories.get(category),sort_order:newRows.length,location:r.emplacement||''});
    }else{
      newRows.push({...common,bag_id:selectedBag,pouch:r.pochette||r.pouch||'SOIN'});
    }
   }
   if(!newRows.length){alert('Aucune nouvelle ligne à importer : les matériels existent déjà dans cet inventaire.');return}
   const target=vpsp?(vehicles.find(x=>x.id===selectedVpsp)?.name||'VPSP sélectionné'):(bags.find(x=>x.id===selectedBag)?.name||'Sac sélectionné');
   if(!confirm(`Importer ${newRows.length} matériels dans « ${target} » ?`+(duplicates?`\n${duplicates} doublon(s) de nom ignoré(s).`:'')+'\nLes matériels existants ne seront pas modifiés.'))return;
   for(let i=0;i<newRows.length;i+=100){const {error}=await client.from(table).insert(newRows.slice(i,i+100));if(error)throw error}
   await reload();alert(`${newRows.length} matériels importés dans ${target}.`+(duplicates?` ${duplicates} doublon(s) ignoré(s).`:''));
  }catch(e){alert('Import impossible : '+e.message)}
 };
 inp.click();
}
function exportCSV(rows){const keys=['name','category','category_order','sort_order','pouch','location','expected_qty','actual_qty','expiry','notes'];const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const csv='\uFEFF'+keys.join(';')+'\n'+rows.map(r=>keys.map(k=>cell(r[k])).join(';')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='APC66-inventaire.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function bagPublicStyles(){
 if(document.getElementById('apcBagQRStyles'))return;
 const style=document.createElement('style');style.id='apcBagQRStyles';style.textContent=`
 body.apc-bag-qr{background:#edf3f9;color:#173254}
 body.apc-bag-qr main{max-width:980px;margin:0 auto;padding:16px 12px 40px}
 body.apc-bag-qr #apcQRImportant{display:none!important}
 body.apc-bag-qr #v5nav,body.apc-bag-qr #v5workspace,body.apc-bag-qr #v5fleetarea{display:none!important}
 body.apc-bag-qr .apc-bag-panel{padding:0!important;overflow:hidden;border:1px solid #dce5ef;border-radius:20px;box-shadow:0 12px 38px #123b6520;background:#fff;margin:0!important}
 body.apc-bag-qr .apc-bag-hero{background:linear-gradient(125deg,#0c3568,#075094);color:#fff;padding:22px 24px;display:flex;align-items:center;gap:16px}
 body.apc-bag-qr .apc-bag-logo{flex:0 0 64px;width:64px;height:64px;border:3px solid #ffab34;border-radius:18px;background:#fff;display:grid;place-items:center}
 body.apc-bag-qr .apc-bag-logo svg{width:46px;height:46px}
 body.apc-bag-qr .apc-bag-hero small{display:block;color:#ffce81;font-weight:800;letter-spacing:.09em;text-transform:uppercase;font-size:12px}
 body.apc-bag-qr .apc-bag-hero h1{color:#fff;font-size:25px;line-height:1.13;margin:3px 0 4px}
 body.apc-bag-qr .apc-bag-hero p{margin:0;color:#d9e8f9;font-size:13px}
 body.apc-bag-qr .apc-bag-content{padding:22px}
 body.apc-bag-qr .apc-bag-identity{padding:18px;border:1px solid #dce5ef;background:#f8fbff;border-radius:16px;display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px}
 body.apc-bag-qr .apc-bag-identity h2{color:#123d70;font-size:23px;margin:0 0 5px}
 body.apc-bag-qr .apc-bag-identity p{font-size:13px;color:#60758d;margin:0}
 body.apc-bag-qr .apc-bag-pill{padding:7px 10px;border-radius:20px;background:#e6f4eb;color:#12633b;font-size:12px;font-weight:800;white-space:nowrap}
 body.apc-bag-qr .apc-bag-alert{padding:16px;border:1px solid #f4c078;border-left:5px solid #f39200;border-radius:15px;background:#fff8e9;margin:0 0 20px}
 body.apc-bag-qr .apc-bag-alert h3{margin:0 0 8px;color:#7f4900;font-size:16px}
 body.apc-bag-qr .apc-bag-alert p{margin:0 0 12px;color:#61461d;font-size:13px}
 body.apc-bag-qr .apc-bag-contacts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
 body.apc-bag-qr .apc-bag-contact{padding:12px;background:#fff;border:1px solid #f1d6a5;border-radius:12px}
 body.apc-bag-qr .apc-bag-contact b{display:block;font-size:13px;color:#173254}
 body.apc-bag-qr .apc-bag-contact span{display:block;font-size:13px;margin:4px 0;color:#4b6178}
 body.apc-bag-qr .apc-bag-call{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;color:#fff!important;background:#0f4a92;border-radius:9px;padding:8px 13px;font-size:13px;font-weight:800}
 body.apc-bag-qr .apc-bag-heading{margin:0 0 12px;color:#123d70;font-size:18px}
 body.apc-bag-qr .apc-bag-menu{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:14px}
 body.apc-bag-qr .apc-bag-action{padding:20px;text-align:left;border-radius:16px;border:1px solid #cbdced;background:#fff;box-shadow:0 6px 16px #0f4a920b;cursor:pointer;min-height:110px}
 body.apc-bag-qr .apc-bag-action.primary{background:linear-gradient(135deg,#0c3568,#0f4a92);color:#fff;border-color:#0f4a92}
 body.apc-bag-qr .apc-bag-action strong{font-size:20px;display:block;margin-bottom:5px}
 body.apc-bag-qr .apc-bag-action span{font-size:13px;opacity:.85}
 body.apc-bag-qr .apc-bag-action:hover,body.apc-bag-qr .apc-bag-action:focus-visible{outline:2px solid #f39200;outline-offset:2px}
 body.apc-bag-qr .apc-bag-editor{border:1px solid #dce5ef;border-radius:16px;overflow:hidden;margin-top:16px}
 body.apc-bag-qr .apc-bag-editor-head{padding:16px 18px;background:#edf5fd;border-bottom:1px solid #dce5ef}
 body.apc-bag-qr .apc-bag-editor-head h3{margin:0 0 4px;font-size:19px;color:#123d70}
 body.apc-bag-qr .apc-bag-editor-head p{margin:0;font-size:13px;color:#5d7289}
 body.apc-bag-qr .apc-bag-form{padding:16px}
 body.apc-bag-qr .apc-bag-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:17px}
 body.apc-bag-qr .apc-bag-fields label{font-size:14px;font-weight:750;color:#173254;display:block}
 body.apc-bag-qr .apc-bag-fields input,body.apc-bag-qr .apc-bag-form textarea{display:block;box-sizing:border-box;width:100%;margin-top:5px;padding:12px;border:1px solid #cbd8e6;border-radius:10px;background:#fff;color:#173254;font:inherit;min-height:45px}
 body.apc-bag-qr .apc-bag-form input:focus,body.apc-bag-qr .apc-bag-form select:focus,body.apc-bag-qr .apc-bag-form textarea:focus{outline:3px solid #f3920040;border-color:#0f4a92}
 body.apc-bag-qr .apc-bag-pouch{margin:0 0 14px;border:1px solid #dce5ef;border-left:5px solid var(--pouch-color,#0f4a92);border-radius:14px;overflow:hidden;background:#fff}
 body.apc-bag-qr .apc-bag-pouch-title{background:#f4f7fb;padding:13px 15px;display:flex;align-items:center;justify-content:space-between;gap:10px;color:#173254;font-size:15px;font-weight:850}
 body.apc-bag-qr .apc-bag-pouch-count{font-size:12px;color:#63788f;font-weight:650}
 body.apc-bag-qr .apc-bag-item{display:grid;grid-template-columns:minmax(0,1fr) 100px 145px;gap:12px;padding:12px 14px;align-items:center;border-top:1px solid #e6edf4}
 body.apc-bag-qr .apc-bag-item:nth-child(even){background:#fbfdff}
 body.apc-bag-qr .apc-bag-item-title{font-size:14px;font-weight:750;overflow-wrap:anywhere;line-height:1.3}
 body.apc-bag-qr .apc-bag-item-meta{display:block;color:#5d7289;font-size:12px;font-weight:500;margin-top:3px}
 body.apc-bag-qr .apc-bag-item label{display:block;color:#5d7289;font-size:11px;font-weight:750}
 body.apc-bag-qr .apc-bag-item input,body.apc-bag-qr .apc-bag-item select{margin-top:4px;padding:10px;border-radius:9px;border:1px solid #cbd8e6;background:#fff;width:100%;min-height:44px;font:inherit;color:#173254;box-sizing:border-box}
 body.apc-bag-qr .apc-bag-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
 body.apc-bag-qr .apc-bag-save,body.apc-bag-qr .apc-bag-back{padding:13px 17px;border-radius:10px;font:inherit;font-weight:800;cursor:pointer}
 body.apc-bag-qr .apc-bag-save{border:0;background:#0f4a92;color:#fff}
 body.apc-bag-qr .apc-bag-back{border:1px solid #cbd8e6;background:#f1f5fa;color:#173254}
 body.apc-bag-qr .apc-bag-success{background:#e8f7ef;border:1px solid #86d4ac;color:#12633b;border-radius:14px;padding:20px;text-align:center;font-weight:800}
 body.apc-bag-qr .apc-bag-hint{font-size:12px;color:#60758d;margin-top:12px}
 body.apc-bag-qr [hidden]{display:none!important}
 @media(max-width:680px){
  body.apc-bag-qr main{padding:10px 8px 28px}
  body.apc-bag-qr .apc-bag-hero{padding:16px;gap:11px}
  body.apc-bag-qr .apc-bag-hero h1{font-size:19px}
  body.apc-bag-qr .apc-bag-logo{width:50px;height:50px;flex-basis:50px;border-radius:13px}
  body.apc-bag-qr .apc-bag-logo svg{width:35px;height:35px}
  body.apc-bag-qr .apc-bag-content{padding:13px}
  body.apc-bag-qr .apc-bag-identity{padding:13px}
  body.apc-bag-qr .apc-bag-identity h2{font-size:19px}
  body.apc-bag-qr .apc-bag-contacts,body.apc-bag-qr .apc-bag-menu,body.apc-bag-qr .apc-bag-fields{grid-template-columns:1fr}
  body.apc-bag-qr .apc-bag-action{min-height:85px;padding:14px}
  body.apc-bag-qr .apc-bag-item{grid-template-columns:minmax(0,1fr) 100px;gap:9px;padding:12px}
  body.apc-bag-qr .apc-bag-item-title{grid-column:1/-1}
  body.apc-bag-qr .apc-bag-item label:last-child{grid-column:1/2;grid-row:auto}
  body.apc-bag-qr .apc-bag-item label:nth-child(2){grid-column:2/3;grid-row:2}
  body.apc-bag-qr .apc-bag-item label:nth-child(3){grid-column:1/2;grid-row:2}
  body.apc-bag-qr .apc-bag-actions>button{flex:1;min-width:120px}
 }
 `;document.head.appendChild(style);
}
async function showPublic(token){
 document.body.classList.add('apc-bag-qr');bagPublicStyles();
 document.getElementById('loginPanel').hidden=true;
 document.getElementById('appContent').hidden=true;
 const main=document.querySelector('main');
 const section=document.createElement('section');section.className='panel apc-bag-panel';main.prepend(section);
 const logo=`<div class="apc-bag-logo" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="31" fill="#f39200"/><path d="M32 9 54 50H10Z" fill="#fff"/><path d="M32 19 44 43H20Z" fill="#0f4a92"/></svg></div>`;
 const hero=`<div class="apc-bag-hero">${logo}<div><small>Protection Civile 66 • Contrôle terrain</small><h1>QR code — Sac de secours</h1><p>Contrôles avant et après DPS, sans connexion</p></div></div>`;
 const contacts=`<aside class="apc-bag-alert" aria-label="Contacts en cas de problème grave"><h3>⚠️ Problème grave constaté ?</h3><p>Ne pas utiliser le véhicule ou le matériel concerné s'il présente un danger. Prévenir immédiatement le responsable adapté.</p><div class="apc-bag-contacts"><div class="apc-bag-contact"><b>🚗 Problème mécanique grave</b><span>Olivier CERVEAU</span><a class="apc-bag-call" href="tel:+33650794576">Appeler le 06 50 79 45 76</a></div><div class="apc-bag-contact"><b>🧰 Problème grave de matériel</b><span>Mickaël PORTAL</span><a class="apc-bag-call" href="tel:+33784562601">Appeler le 07 84 56 26 01</a></div></div></aside>`;
 section.innerHTML=hero+'<div class="apc-bag-content"><div role="status">Chargement du sac…</div></div>';
 try{
  const r=await fetch(EDGE+'?token='+encodeURIComponent(token));const data=await r.json();if(!r.ok)throw Error(data.error||'Fiche indisponible');
  const b=data.bag,items=(Array.isArray(data.items)?data.items:[]).map(item=>({...item,pouch:resolvePublicPouch(item)}));
  const groups=POUCHES.map(([key,label,color])=>({key,label,color,items:items.filter(x=>x.pouch===key)}));
  const other=items.filter(x=>!POUCHES.some(([key])=>x.pouch===key));if(other.length)groups.push({key:'',label:'Matériel à classer',color:'#64748b',items:other});
  section.querySelector('.apc-bag-content').innerHTML=`<div class="apc-bag-identity"><div><h2>${E(b.name)}</h2><p>${E(b.bag_type||'Sac de secours')} · ${E(b.location||'Affecté à un VPSP')}</p></div><span class="apc-bag-pill">Sac identifié</span></div>${contacts}<h3 class="apc-bag-heading">Quel contrôle souhaitez-vous réaliser ?</h3><div id="publicMenu" class="apc-bag-menu"><button type="button" class="apc-bag-action primary" id="publicBefore"><strong>Avant DPS</strong><span>Vérifier le matériel avant le départ</span></button><button type="button" class="apc-bag-action" id="publicAfter"><strong>Après DPS</strong><span>Contrôler le contenu après utilisation</span></button></div><div id="publicForm"></div>`;
  const target=section.querySelector('#publicForm');
  function form(type){
   const title=type==='avant'?'Contrôle avant DPS':'Contrôle après DPS';
   const list=groups.filter(g=>g.items.length).map(g=>`<div class="apc-bag-pouch" style="--pouch-color:${g.color}"><div class="apc-bag-pouch-title"><span>${E(g.label)}</span><span class="apc-bag-pouch-count">${g.items.length} matériel(s)</span></div>${g.items.map(x=>{const i=items.indexOf(x);return `<div class="apc-bag-item"><div class="apc-bag-item-title">${E(x.name)}<span class="apc-bag-item-meta">Quantité attendue : ${E(x.expected_qty)}</span></div><label>Présent<input type="number" min="0" max="100000" name="qty_${i}" value="${E(x.actual_qty)}" required></label><label>État<select name="state_${i}"><option value="conforme">Conforme</option><option value="manquant">Manquant</option><option value="perime">Périmé</option><option value="deteriore">Détérioré</option></select></label></div>`}).join('')}</div>`).join('')||'<p class="apc-bag-hint">Aucun matériel à contrôler.</p>';
   target.innerHTML=`<div class="apc-bag-editor"><div class="apc-bag-editor-head"><h3>${title}</h3><p>Renseignez le DPS, identifiez-vous, puis vérifiez chaque pochette.</p></div><form id="publicCheck" class="apc-bag-form"><div class="apc-bag-fields"><label>Nom du DPS *<input name="dps" required minlength="2" maxlength="160" autocomplete="off"></label><label>Nom et prénom du secouriste *<input name="rescuer" required minlength="2" maxlength="160" autocomplete="name"></label></div><h4 class="apc-bag-heading">Vérification du matériel</h4>${list}<div class="apc-bag-fields" style="display:block"><label>Observations (facultatif)<textarea name="observations" maxlength="1000" rows="3" placeholder="Matériel manquant, périmé, détérioré, observations…"></textarea></label></div><div class="apc-bag-actions"><button class="apc-bag-save" type="submit">Enregistrer le contrôle</button><button class="apc-bag-back" type="button" id="publicCancel">Retour</button></div><p class="apc-bag-hint">Les contrôles sont tracés dans APC66. Cette saisie ne modifie pas directement le stock officiel. L'identité déclarée n'est pas vérifiée.</p></form></div>`;
   section.querySelector('#publicMenu').hidden=true;
   target.querySelector('#publicCancel').onclick=()=>{target.innerHTML='';section.querySelector('#publicMenu').hidden=false};
   target.querySelector('form').onsubmit=async ev=>{
    ev.preventDefault();const f=ev.currentTarget;const fd=new FormData(f);
    const payload={token,type,dps_name:String(fd.get('dps')||'').trim(),rescuer_name:String(fd.get('rescuer')||'').trim(),observations:fd.get('observations'),results:items.map((x,i)=>({item_id:x.id,actual_qty:Number(fd.get('qty_'+i)),state:fd.get('state_'+i)}))};
    if(!confirm('Enregistrer ce contrôle '+(type==='avant'?'avant':'après')+' DPS ?'))return;
    const button=f.querySelector('button[type=submit]');button.disabled=true;button.textContent='Enregistrement…';
    try{const res=await fetch(EDGE,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const obj=await res.json();if(!res.ok)throw Error(obj.error||'Enregistrement impossible');target.innerHTML='<div class="apc-bag-success">✓ Contrôle enregistré avec succès.<br>Merci pour votre vérification.</div>';section.querySelector('#publicMenu').hidden=false}
    catch(err){alert('Enregistrement impossible : '+err.message);button.disabled=false;button.textContent='Enregistrer le contrôle'}
   };
   target.scrollIntoView({behavior:'smooth',block:'start'});
  }
  section.querySelector('#publicBefore').onclick=()=>form('avant');section.querySelector('#publicAfter').onclick=()=>form('apres');
 }catch(err){section.querySelector('.apc-bag-content').innerHTML=`${contacts}<div class="apc-bag-alert" role="alert"><h3>Fiche du sac indisponible</h3><p>${E(err.message)}</p></div>`}
}

// APC66 V6 — Inventaire VPSP : consultation + contrôle terrain tracé (stock officiel inchangé).
async function showPublicVpsp(token){
 document.body.classList.add('apc-bag-qr');bagPublicStyles();
 const login=$('loginPanel'),app=$('appContent');if(login)login.hidden=true;if(app)app.hidden=true;
 const main=document.querySelector('main');
 const section=document.createElement('section');section.className='panel apc-bag-panel';main.prepend(section);
 const logo=`<div class="apc-bag-logo" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="31" fill="#f39200"/><path d="M32 9 54 50H10Z" fill="#fff"/><path d="M32 19 44 43H20Z" fill="#0f4a92"/></svg></div>`;
 section.innerHTML=`<div class="apc-bag-hero">${logo}<div><small>Protection Civile 66 • Contrôle terrain V6</small><h1>QR code — Inventaire VPSP</h1><p>Consulter ou vérifier le matériel par catégories</p></div></div><div class="apc-bag-content"><div role="status">Chargement de l'inventaire…</div></div>`;
 const content=section.querySelector('.apc-bag-content');
 const contacts=`<aside class="apc-bag-alert" aria-label="Contacts en cas de problème grave"><h3>⚠️ Problème grave constaté ?</h3><p>Ne pas utiliser le véhicule ou le matériel concerné s'il présente un danger. Prévenir immédiatement le responsable adapté.</p><div class="apc-bag-contacts"><div class="apc-bag-contact"><b>🚗 Problème mécanique grave</b><span>Olivier CERVEAU</span><a class="apc-bag-call" href="tel:+33650794576">Appeler le 06 50 79 45 76</a></div><div class="apc-bag-contact"><b>🧰 Problème grave de matériel</b><span>Mickaël PORTAL</span><a class="apc-bag-call" href="tel:+33784562601">Appeler le 07 84 56 26 01</a></div></div></aside>`;
 const css=document.createElement('style');css.id='apcVpspV6Styles';css.textContent=`
 .apc-vpsp-public-category{border:1px solid #dbe5ef;border-left:5px solid #f39200;border-radius:14px;overflow:hidden;margin:14px 0;background:#fff}
 .apc-vpsp-public-category h3{margin:0;padding:14px;background:#edf5fd;color:#123d70;font-size:17px}
 .apc-vpsp-public-row{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(0,1fr) 120px;gap:12px;align-items:center;padding:12px 14px;border-top:1px solid #e8eef5}
 .apc-vpsp-public-row strong{display:block;color:#193855}
 .apc-vpsp-public-row small{color:#60758d}
 .apc-vpsp-public-qty{font-weight:750;color:#123d70;text-align:center}
 .apc-vpsp-public-qty.alert{color:#a43417}
 .apc-vpsp-public-qty span{display:block;font-weight:400;font-size:11px;color:#60758d}
 .apc-vpsp-public-exp{text-align:right;font-size:12px;color:#526b81}
 .apc-vpsp-public-summary{padding:12px 14px;background:#f3f8fd;border:1px solid #dce5ef;border-radius:12px;margin:14px 0;color:#244a70}
 .apc-vpsp-v6-progress{padding:14px;border:1px solid #cbdced;border-radius:12px;background:#edf5fd;margin:12px 0 16px;position:sticky;top:8px;z-index:2;box-shadow:0 6px 12px #0f4a920b}
 .apc-vpsp-v6-meter{height:9px;overflow:hidden;background:#d3e2f1;border-radius:20px;margin-top:8px}
 .apc-vpsp-v6-meter>span{display:block;height:100%;width:0%;background:#0f4a92;border-radius:20px;transition:width .15s ease}
 .apc-vpsp-v6-group{border:1px solid #dbe5ef;border-radius:14px;overflow:hidden;margin:13px 0;background:white}
 .apc-vpsp-v6-group summary{cursor:pointer;list-style-position:inside;padding:16px;font-weight:800;color:#123d70;background:#f3f8fd}
 .apc-vpsp-v6-item{padding:13px;border-top:1px solid #edf2f7;display:grid;grid-template-columns:minmax(0,1fr) 115px minmax(135px,.75fr);gap:10px;align-items:end}
 .apc-vpsp-v6-item b{display:block;font-size:14px}
 .apc-vpsp-v6-item small{display:block;color:#60758d;font-size:12px;margin-top:3px}
 .apc-vpsp-v6-item label{display:block;font-weight:700;font-size:12px;color:#173254}
 .apc-vpsp-v6-item input,.apc-vpsp-v6-item select{display:block;width:100%;margin-top:5px;min-height:44px;border:1px solid #cbd8e6;border-radius:10px;background:white;color:#173254;padding:10px;font:inherit;box-sizing:border-box}
 .apc-vpsp-v6-item[data-done="true"]{background:#f8fcff}
 .apc-vpsp-v6-item[data-issue="true"]{background:#fff6eb}
 .apc-vpsp-v6-message{padding:12px;border-radius:12px;background:#e8f7ef;border:1px solid #9bddbc;color:#125436;margin:14px 0;font-weight:700}
 .apc-vpsp-v6-error{padding:12px;border-radius:12px;background:#fff2ee;border:1px solid #eab9ac;color:#9e2b14;margin:14px 0}
 .apc-vpsp-v6-hidden{display:none!important}
 @media(max-width:600px){.apc-vpsp-public-row{grid-template-columns:minmax(0,1fr) 90px;gap:5px;padding:12px}.apc-vpsp-public-exp{grid-column:1/-1;text-align:left}.apc-vpsp-public-row strong{font-size:14px}.apc-vpsp-v6-item{grid-template-columns:1fr 1fr}.apc-vpsp-v6-item>div:first-child{grid-column:1/-1}.apc-vpsp-v6-item label:last-child{grid-column:2/3}.apc-vpsp-v6-item label:nth-child(2){grid-column:1/2}}
 `;document.head.appendChild(css);
 try{
  const r=await fetch(VPSP_EDGE+'?token='+encodeURIComponent(token),{cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Inventaire indisponible');
  const vehicle=data.vehicle||{},rows=Array.isArray(data.items)?data.items:[];
  const groups=new Map();for(const x of rows){const key=String(x.category||'').trim()||'Sans catégorie';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x)}
  const now=new Date().toLocaleString('fr-FR');
  const inventoryHTML=[...groups].map(([category,items])=>`<section class="apc-vpsp-public-category"><h3>${E(category)} · ${items.length} matériel(s)</h3>${items.map(it=>{const exp=Number(it.expected_qty??0),actual=Number(it.actual_qty??0),short=actual<exp;return `<div class="apc-vpsp-public-row"><div><strong>${E(it.name)}</strong><small>${E(it.location||'')}</small></div><div class="apc-vpsp-public-qty ${short?'alert':''}">${actual} / ${exp}<span>stock enregistré / attendu</span></div><div class="apc-vpsp-public-exp">${it.expiry?'Péremption : '+E(new Date(it.expiry+'T12:00:00').toLocaleDateString('fr-FR')):'Sans péremption'}</div></div>`}).join('')}</section>`).join('');
  content.innerHTML=`<div class="apc-bag-identity"><div><h2>${E(vehicle.name||'VPSP')}</h2><p>${E(vehicle.plate||'')} · Inventaire de matériel</p></div><span class="apc-bag-pill">VPSP identifié</span></div>${contacts}<div class="apc-vpsp-public-summary"><b>${rows.length} références</b> · ${groups.size} catégories<br><small>Consulté le ${E(now)}. Le stock enregistré ne constitue pas un contrôle physique.</small></div><div class="apc-bag-menu" id="vpspChoice"><button type="button" class="apc-bag-action primary" id="vpspRead"><strong>Consulter l'inventaire</strong><span>Voir les catégories, les quantités enregistrées et les péremptions</span></button><button type="button" class="apc-bag-action" id="vpspControl"><strong>Réaliser un contrôle</strong><span>Vérifier le matériel et enregistrer les résultats dans APC66</span></button></div><div id="vpspReadView" hidden>${inventoryHTML||'<p>Aucun matériel enregistré pour ce VPSP.</p>'}<button type="button" class="apc-bag-back" id="vpspBackRead">Retour aux actions</button></div><div id="vpspControlView" hidden></div><p class="apc-bag-hint">Les contrôles sont tracés et ne modifient pas les quantités du stock officiel. Le nom déclaré par le secouriste n'est pas vérifié.</p>`;
  const choice=content.querySelector('#vpspChoice'),readView=content.querySelector('#vpspReadView'),controlView=content.querySelector('#vpspControlView');
  const back=()=>{readView.hidden=true;controlView.hidden=true;controlView.innerHTML='';choice.hidden=false;choice.scrollIntoView({block:'start',behavior:'smooth'})};
  content.querySelector('#vpspRead').onclick=()=>{choice.hidden=true;readView.hidden=false;readView.scrollIntoView({block:'start',behavior:'smooth'})};
  content.querySelector('#vpspBackRead').onclick=back;
  content.querySelector('#vpspControl').onclick=()=>{
   if(!data.controls_enabled){alert('Les contrôles nécessitent la mise à jour de la fonction Supabase apc66-vpsp-public.');return}
   if(!rows.length){alert('Aucun matériel disponible pour ce contrôle.');return}
   const checkGroups=[...groups].map(([category,items],gi)=>`<details class="apc-vpsp-v6-group" ${gi===0?'open':''}><summary>${E(category)} · ${items.length} matériel(s) <span class="vpspGroupProgress" style="font-size:12px;color:#61758b"></span></summary>${items.map(it=>{const i=rows.indexOf(it);return `<div class="apc-vpsp-v6-item" data-item="${i}"><div><b>${E(it.name)}</b><small>Attendu : ${E(it.expected_qty)} · Stock enregistré : ${E(it.actual_qty)}${it.location?' · '+E(it.location):''}${it.expiry?' · DLU : '+E(new Date(it.expiry+'T12:00:00').toLocaleDateString('fr-FR')):''}</small></div><label>Quantité constatée *<input type="number" name="qty_${i}" inputmode="numeric" min="0" max="100000" step="1" placeholder="À vérifier" required></label><label>État du matériel *<select name="state_${i}" required><option value="">Sélectionner…</option><option value="conforme">Conforme</option><option value="manquant">Manquant</option><option value="deteriore">Détérioré</option><option value="perime">Périmé</option></select></label></div>`}).join('')}</details>`).join('');
   choice.hidden=true;
   controlView.hidden=false;
   controlView.innerHTML=`<div class="apc-bag-editor"><div class="apc-bag-editor-head"><h3>Contrôle complet du VPSP</h3><p>Une vérification physique par référence. Tous les matériels doivent être renseignés avant l'enregistrement.</p></div><form id="vpspCheckForm" class="apc-bag-form"><div class="apc-bag-fields"><label>Type de contrôle *<select name="type" required><option value="avant">Avant DPS</option><option value="apres">Après DPS</option><option value="periodique">Contrôle périodique</option></select></label><label>Nom du DPS *<input name="dps_name" minlength="2" maxlength="160" required placeholder="Nom du dispositif"></label><label>Nom et prénom du secouriste *<input name="rescuer_name" minlength="2" maxlength="160" required autocomplete="name"></label></div><div class="apc-vpsp-v6-progress" aria-live="polite"><b id="vpspProgressText">0 / ${rows.length} matériels vérifiés</b><span id="vpspProblemCount" style="display:block;font-size:12px;color:#60758d">Vérifiez chaque référence.</span><div class="apc-vpsp-v6-meter"><span id="vpspProgressBar"></span></div></div>${checkGroups}<div class="apc-bag-fields" style="display:block"><label>Observations (facultatives)<textarea name="observations" maxlength="2000" rows="3" placeholder="Matériel manquant, détérioré, péremption, actions à prévoir…"></textarea></label></div><div id="vpspCheckNotice" role="status"></div><div class="apc-bag-actions"><button class="apc-bag-save" type="submit" id="vpspSaveCheck" disabled>Enregistrer le contrôle</button><button class="apc-bag-back" type="button" id="vpspCancelCheck">Annuler</button></div><p class="apc-bag-hint">L'enregistrement est conservé dans l'historique du VPSP. Les quantités officielles ne changent pas. En cas de problème grave, contactez immédiatement le responsable indiqué plus haut.</p></form></div>`;
   const form=controlView.querySelector('#vpspCheckForm');
   const dpsField=form.elements.dps_name;
   form.elements.type.onchange=()=>{dpsField.required=form.elements.type.value!=='periodique';dpsField.parentElement.childNodes[0].textContent=form.elements.type.value==='periodique'?'Nom du DPS (facultatif)':'Nom du DPS *'};
   const updateProgress=()=>{
    const fd=new FormData(form);let done=0,problems=0;
    controlView.querySelectorAll('.apc-vpsp-v6-group').forEach(group=>{
     let completed=0;group.querySelectorAll('.apc-vpsp-v6-item').forEach(el=>{
      const idx=Number(el.dataset.item),q=fd.get('qty_'+idx),st=fd.get('state_'+idx);
      const valid=q!==null&&q!==''&&Number.isSafeInteger(Number(q))&&Number(q)>=0&&st;
      el.dataset.done=String(Boolean(valid));
      const problem=Boolean(valid&&(Number(q)<Number(rows[idx].expected_qty)||st!=='conforme'||Boolean(rows[idx].expiry&&rows[idx].expiry<new Date().toISOString().slice(0,10))));
      el.dataset.issue=String(problem);
      if(valid){done++;completed++;if(problem)problems++}
     });
     group.querySelector('.vpspGroupProgress').textContent=`(${completed} / ${group.querySelectorAll('.apc-vpsp-v6-item').length} contrôlés)`;
    });
    form.querySelector('#vpspProgressText').textContent=done+' / '+rows.length+' matériels vérifiés';
    form.querySelector('#vpspProblemCount').textContent=problems?problems+' écart(s) ou anomalie(s) repéré(s)':'Aucune anomalie renseignée pour le moment';
    form.querySelector('#vpspProgressBar').style.width=(done/rows.length*100)+'%';
    form.querySelector('#vpspSaveCheck').disabled=done!==rows.length;
   };
   form.addEventListener('input',updateProgress);form.addEventListener('change',updateProgress);
   controlView.querySelector('#vpspCancelCheck').onclick=back;
   form.onsubmit=async ev=>{
    ev.preventDefault();const fd=new FormData(form);
    const results=rows.map((it,i)=>({item_id:it.id,actual_qty:Number(fd.get('qty_'+i)),state:fd.get('state_'+i)}));
    if(results.some((it,i)=>!Number.isSafeInteger(it.actual_qty)||it.actual_qty<0||!it.state)){alert('Complétez tous les matériels avant de valider.');return}
    if(!confirm('Enregistrer ce contrôle complet de '+rows.length+' matériels ?\nLe stock officiel ne sera pas modifié.'))return;
    const button=form.querySelector('#vpspSaveCheck');button.disabled=true;button.textContent='Enregistrement en cours…';
    const notice=form.querySelector('#vpspCheckNotice');notice.innerHTML='';
    try{
     const payload={token,action:'control',type:fd.get('type'),dps_name:String(fd.get('dps_name')||'').trim(),rescuer_name:String(fd.get('rescuer_name')||'').trim(),observations:String(fd.get('observations')||'').trim(),results};
     const res=await fetch(VPSP_EDGE,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
     const response=await res.json();if(!res.ok)throw Error(response.error||'Enregistrement impossible.');
     controlView.innerHTML=`<div class="apc-vpsp-v6-message" role="status">✓ Contrôle enregistré : ${E(response.total_items)} matériels vérifiés, ${E(response.nonconforming_count)} écart(s) signalé(s).<br>Le stock officiel reste inchangé.</div><button type="button" class="apc-bag-back" id="vpspFinished">Retour à l'accueil du VPSP</button>`;
     controlView.querySelector('#vpspFinished').onclick=back;
    }catch(error){notice.innerHTML=`<div class="apc-vpsp-v6-error">${E(error.message)}</div>`;button.disabled=false;button.textContent='Réessayer l’enregistrement'}
   };
   updateProgress();
   controlView.scrollIntoView({behavior:'smooth',block:'start'});
  };
 }catch(err){content.innerHTML=`${contacts}<div class="apc-bag-alert" role="alert"><h3>Inventaire indisponible</h3><p>${E(err.message)}</p></div>`}
}

window.addEventListener('DOMContentLoaded',()=>init().catch(e=>console.error('Inventaires APC66',e)));
})();
