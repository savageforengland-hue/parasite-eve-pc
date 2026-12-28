const groups=[
  ['Scenes',['Disc scenes','Campaign','Live scene']],
  ['Story',['Events','Calls']],
  ['Assets',['Models','Music','Sounds','Equipment']]
];
const descriptions={
  Field:'Build rooms and place objects',Dialogue:'Edit the original room text',Enemies:'Edit attacks and animations',
  'Disc scenes':'Browse maps and camera angles',Campaign:'Room links and starting settings',
  'Live scene':'Connect to the running game',Events:'Script actions and conditions',Calls:'Write phone conversations',
  Models:'Import and preview characters',Music:'Compose and arrange tracks',Sounds:'Manage audio effects',
  Equipment:'Edit items and weapons','Game content':'Check, install or export changes'
};
const sections=new Map();
export function inspector(panel,key){
  const children=[...panel.children];
  let section;
  for(const child of children){
    if(child.tagName==='H3'){
      const name=child.textContent,slot=key+'/'+name;
      section=document.createElement('details');section.className='inspector';
      const summary=document.createElement('summary');summary.textContent=name;
      section.append(summary);child.replaceWith(section);
      section.open=sections.get(slot)??(section===panel.firstElementChild||['Background','Model and dialogue','Native game NPC'].includes(name));
      section.ontoggle=({currentTarget:d})=>{if(d.isConnected)sections.set(slot,d.open)};
    }else if(child.classList.contains('danger')||child.dataset.standalone)section=null;
    else if(section)section.append(child);
  }
}

export function menus({app,bar,nav,tab,go,rooms,jump,btn,$,cleanup}){
  const entries=[],add=(label,group,run,keywords='')=>entries.push({label,group,run,keywords});
  function close(except){
    for(const d of app.querySelectorAll('.drop[open]'))if(d!==except)d.open=false;
  }
  function dropdown(parent,name,active=false){
    const d=$('details',parent,null,'drop'),trigger=$('summary',d,name,active?'active':'');
    const box=$('div',d,null,'flyout');
    trigger.onclick=()=>{
      close(d);
      if(!d.open)requestAnimationFrame(()=>{
        box.style.left='0px';
        const bounds=box.getBoundingClientRect();
        box.style.left=Math.min(0,innerWidth-10-bounds.right)+'px';
      });
    };
    d.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();d.open=false;trigger.focus();return}
      if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      if(!d.open)trigger.click();
      const items=[...box.querySelectorAll('button:not(:disabled)')];
      const index=items.indexOf(document.activeElement),n=items.length;
      items[e.key==='Home'?0:e.key==='End'?n-1:index<0?(e.key==='ArrowDown'?0:n-1):(index+(e.key==='ArrowDown'?1:-1)+n)%n]?.focus();
    };
    box.addEventListener('click',()=>{d.open=false});
    return box;
  }
  const project=dropdown(nav,'Project');
  const fileNames={New:'New project',Open:'Open project…',Drafts:'Recover a draft…',Save:'Save project…','Export ZIP':'Export project ZIP…'};
  const keys={Drafts:'Ctrl Shift O',New:'Ctrl N',Open:'Ctrl O',Save:'Ctrl S','Export ZIP':'Ctrl Shift E'};
  for(const button of [...bar.querySelectorAll('button')]){
    const action=button.textContent;
    button.dataset.command=action;
    if(fileNames[action]){
      const choice=['Save','Open'].includes(action)?btn(project,action,()=>button.click()):button;
      if(choice===button)project.append(button);
      choice.textContent=fileNames[action];
      if(keys[action])$('kbd',choice,keys[action]);
      add(fileNames[action],'Project',()=>button.click());
    }else if(action==='↶'||action==='↷'){
      const name=action==='↶'?'Undo':'Redo';
      button.title=name+(name==='Undo'?' (Ctrl Z)':' (Ctrl Shift Z)');
      button.setAttribute('aria-label',name);
    }
    if(keys[action])button.title=keys[action];
  }
  const pane=(parent,t)=>{
    const b=btn(parent,t,()=>go(t),t===tab?'active':'');
    b.setAttribute('aria-label',t);b.dataset.command=t;b.title=descriptions[t];
    if(t===tab)b.setAttribute('aria-current','page');
    if(parent!==nav)$('small',b,descriptions[t]);
    add(t,'Workspace',()=>go(t),descriptions[t]);
  };
  for(const t of ['Field','Dialogue','Enemies'])pane(nav,t);
  for(const [name,tabs] of groups){
    const box=dropdown(nav,name,tabs.includes(tab));
    tabs.forEach(t=>pane(box,t));
  }
  pane(nav,'Game content');
  const find=btn(nav,'Find',show,'finder');
  find.dataset.command='Find';find.setAttribute('aria-label','Find tools and rooms');
  $('kbd',find,'Ctrl K');
  for(const r of rooms){
    add(r.name,'Room',()=>jump(r,null),String(r.nativeVirtual||''));
    for(const o of r.objects)add(o.name,o.kind+' · '+r.name,()=>jump(r,o));
  }
  function show(){
    close();
    if(document.querySelector('dialog[open]'))return;
    const d=$('dialog',document.body,null,'palette');
    d.setAttribute('aria-label','Find tools and rooms');
    const top=$('div',d,null,'row'),q=$('input',top,null,'grow');
    q.placeholder='Search workspaces, rooms, objects and settings';q.type='search';
    q.setAttribute('aria-label','Search Studio');btn(top,'Close',()=>d.close());
    const list=$('div',d,null,'matches');
    const actions=[...entries];
    for(const el of app.querySelectorAll('main button,main label,main summary')){
      if(el.disabled||el.closest('.maplist,.grid,.dialogue-list')||el.hidden)continue;
      const text=el.tagName==='LABEL'?el.firstChild?.textContent?.trim():el.textContent.trim();
      if(!text||text.length>84||actions.some(a=>a.label===text))continue;
      actions.push({label:text,group:'Show in '+tab,run:()=>{
        for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
        const target=el.querySelector('input,select,textarea')||el;
        target.focus({preventScroll:true});el.scrollIntoView({block:'center'});
        el.animate([{outline:'2px solid #f1bc81'},{outline:'2px solid transparent'}],1600);
      }});
    }
    let index=0;
    function move(i){
      const n=list.children.length;if(!n||list.firstChild.tagName!=='BUTTON')return;
      list.children[index]?.classList.remove('chosen');
      index=(i+n)%n;const b=list.children[index];b.classList.add('chosen');
      b.scrollIntoView({block:'nearest'});
    }
    q.oninput=()=>{
      list.replaceChildren();index=0;
      const term=q.value.trim().toLowerCase();
      const found=actions.filter(a=>term.split(/\s+/).every(w=>[a.label,a.group,a.keywords].join(' ').toLowerCase().includes(w)));
      found.sort((a,b)=>Number(b.label.toLowerCase().startsWith(term))-Number(a.label.toLowerCase().startsWith(term)));
      for(const a of found.slice(0,60)){
        const b=btn(list,a.label,()=>{d.close();a.run()});
        $('small',b,a.group);
      }
      if(!found.length)$('p',list,'No matches. Try a room name or a shorter word.');
      else move(0);
    };
    q.onkeydown=e=>{
      if(['ArrowUp','ArrowDown','Enter','Escape'].includes(e.key)){
        e.preventDefault();
        if(e.key==='Escape')d.close();
        else if(e.key==='Enter')list.children[index]?.click();
        else move(index+(e.key==='ArrowDown'?1:-1));
      }
    };
    d.onclose=()=>d.remove();d.showModal();q.oninput();q.focus();
  }
  function outside(e){if(!e.target.closest('.drop'))close()}
  function key(e){
    if(document.querySelector('dialog[open]'))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();show()}
    if(e.key==='Escape')close();
  }
  document.addEventListener('pointerdown',outside);
  document.addEventListener('focusin',outside);
  document.addEventListener('keydown',key);
  cleanup.push(()=>{
    document.removeEventListener('pointerdown',outside);
    document.removeEventListener('focusin',outside);
    document.removeEventListener('keydown',key);
  });
}
