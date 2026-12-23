/* APC66 V5 — Inventaires, module séparé du parc existant. */
(()=>{'use strict';
const $=id=>document.getElementById(id), E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const URL_SUPA='https://deevoohyuvgwixniieje.supabase.co';
const KEY='sb_publishable_Vl8ujkL0YpK4l7u-9hdFeQ_bQhWWX6f';
const EDGE=URL_SUPA+'/functions/v1/apc66-sac-public';
let client, user, area='fleet', vehicles=[], bags=[], bagItems=[], vpspItems=[], checks=[], assignments=[], selectedBag='', selectedVpsp='';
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
const formField=(label,name,value='',type='text',extra='')=>`<label>${E(label)}<input name="${name}" type="${type}" value="${E(value)}" ${extra}></label>`;
const itemRow=(it,kind)=>`<tr><td>${E(it.name)}</td><td>${E(it.pouch?pouchName(it.pouch):(it.location||'—'))}</td><td>${E(it.expected_qty)}</td><td>${E(it.actual_qty)}</td><td>${E(it.expiry||'—')}</td><td>${btn('Modifier','editItem',it.id)} ${btn('Supprimer','deleteItem',it.id)}</td></tr>`;
const vpspSort=(a,b)=>Number(a.category_order||0)-Number(b.category_order||0)||String(a.category||'').localeCompare(String(b.category||''),'fr')||Number(a.sort_order||0)-Number(b.sort_order||0)||String(a.name||'').localeCompare(String(b.name||''),'fr');
function vpspCategoryList(items){const groups=new Map();for(const item of [...items].sort(vpspSort)){const category=String(item.category||'').trim()||'Sans catégorie';if(!groups.has(category))groups.set(category,[]);groups.get(category).push(item)}return [...groups.entries()].map(([category,rows])=>`<section class="apc-vpsp-group" style="border:1px solid #dce4ec;border-left:5px solid #f39200;border-radius:12px;margin:15px 0;overflow:hidden;background:#fff"><h3 style="margin:0;padding:13px 15px;background:#edf4fc;color:#123d70;font-size:16px">${E(category)} <small style="color:#61758b">(${rows.length})</small></h3>${listItems(rows)}</section>`).join('')||'<p class="v5notice">Aucun matériel enregistré. Importez un CSV pour créer l’inventaire.</p>'}
function setArea(next){area=next;$('v5fleetarea').hidden=next!=='fleet';$('v5workspace').hidden=next==='fleet';for(const [id,key] of [['v5fleet','fleet'],['v5vpsp','vpsp'],['v5bags','bags']])$(id).classList.toggle('primary',key===next);if(next!=='fleet')render();}
function msg(t){const x=$('v5message');if(x)x.textContent=t;else alert(t)}
async function init(){
 if(!window.supabase){return}
 client=window.supabase.createClient(URL_SUPA,KEY,{auth:{persistSession:true,autoRefreshToken:true}});
 for(const [id,key] of [['v5fleet','fleet'],['v5vpsp','vpsp'],['v5bags','bags']])$(id).onclick=()=>setArea(key);
 const hash=location.hash.match(/^#sac=([0-9a-f-]{36})$/i);
 if(hash){await showPublic(hash[1]);return}
 client.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;if(user&&area!=='fleet')reload().catch(err=>msg(err.message));});
 const {data}=await client.auth.getSession();user=data.session?.user||null;
 if(user)await reload();
}
async function reload(){
 if(!user)return;
 const tables=['vehicles','apc_vpsp_items','apc_bags','apc_bag_items','apc_bag_checks','apc_bag_assignments'];
 const res=await Promise.all(tables.map(t=>client.from(t).select('*')));
 const err=res.find(x=>x.error);if(err)throw Error(err.error.message+' — exécutez le script 01_inventaires.sql si nécessaire.');
 [vehicles,vpspItems,bags,bagItems,checks,assignments]=res.map(x=>x.data||[]);
 render();
}
async function mutate(table,action,payload){
 let q=client.from(table);
 const r=action==='delete'?await q.delete().eq('id',payload):action==='insert'?await q.insert(payload):await q.update(payload.values).eq('id',payload.id);
 if(r.error)throw Error(r.error.message);await reload();
}
function render(){if(area==='fleet')return;
 const w=$('v5workspace');if(!w)return;
 let html='<h2>'+(area==='vpsp'?'Inventaire des VPSP':'Inventaire des sacs')+'</h2><p id="v5message" class="v5small">Les données sont enregistrées dans Supabase. Les QR codes des sacs ouvrent un accès public limité aux contrôles.</p>';
 if(area==='vpsp'){
 html+='<div class="v5row"><label>VPSP : <select id="v5vehicle">'+vehicles.map(v=>`<option value="${E(v.id)}" ${selectedVpsp===v.id?'selected':''}>${E(v.name)} (${E(v.plate||'')})</option>`).join('')+'</select></label>'+btn('Ajouter du matériel','addVpsp')+btn('Importer CSV','importVpsp')+btn('Exporter CSV','exportVpsp')+'</div>';
 const vid=selectedVpsp||vehicles[0]?.id;selectedVpsp=vid;
 html+=vpspCategoryList(vpspItems.filter(x=>x.vehicle_id===vid));
 }else{
 html+='<div class="v5row">'+btn('Créer un sac','addBag')+'<label>Sac : <select id="v5bag">'+bags.map(b=>`<option value="${E(b.id)}" ${selectedBag===b.id?'selected':''}>${E(b.name)} — ${E(b.vehicle_id?(vehicles.find(v=>v.id===b.vehicle_id)?.name||'VPSP'):(b.location||'Local'))}</option>`).join('')+'</select></label></div>';
 const bag=bags.find(b=>b.id===(selectedBag||bags[0]?.id));if(bag){selectedBag=bag.id;
 html+='<div class="v5row">'+btn('Modifier / affecter le sac','editBag',bag.id)+btn('Ajouter du matériel','addBagItem')+btn('Importer CSV','importBag')+btn('Exporter CSV','exportBag')+btn('QR code du sac','qrBag',bag.id)+'</div>';
 html+=groupedItems(bagItems.filter(x=>x.bag_id===bag.id),listItems);
 html+='<h3>Derniers contrôles</h3>'+(checks.filter(x=>x.bag_id===bag.id).sort((a,b)=>b.checked_at.localeCompare(a.checked_at)).slice(0,12).map(x=>`<div class="record"><b>${x.check_type==='avant'?'Avant DPS':'Après DPS'}</b> — ${E(x.dps_name)} — ${E(x.rescuer_name)} <span class="v5small">${new Date(x.checked_at).toLocaleString('fr-FR')}</span><div>${E(x.observations||'')}</div></div>`).join('')||'<p>Aucun contrôle.</p>');
 html+='<h3>Historique des affectations</h3>'+(assignments.filter(x=>x.bag_id===bag.id).sort((a,b)=>b.changed_at.localeCompare(a.changed_at)).slice(0,10).map(x=>`<div class="record">${new Date(x.changed_at).toLocaleString('fr-FR')} — ${E(x.old_location||'VPSP')} → ${E(x.new_location||'VPSP')}</div>`).join('')||'<p>Aucun transfert.</p>');
 }else html+='<p>Crée un premier sac pour commencer.</p>';
 }
 w.innerHTML=html;
 $('v5vehicle')?.addEventListener('change',e=>{selectedVpsp=e.target.value;render()});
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
window.addEventListener('DOMContentLoaded',()=>init().catch(e=>console.error('Inventaires APC66',e)));
})();
