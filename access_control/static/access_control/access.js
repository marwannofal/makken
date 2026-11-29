(() => {
  'use strict';
  const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
  const dialog=$('#ac-confirm'),feedback=$('#ac-feedback');let pending=null,opener=null,busy=false;
  const show=d=>{opener=document.activeElement;if(!d.open)d.showModal();};
  const message=text=>{$('[data-ac-feedback-message]').textContent=text;show(feedback);};
  $$('[data-ac-close]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
  [dialog,feedback].filter(Boolean).forEach(d=>d.addEventListener('close',()=>{if(opener?.isConnected)opener.focus();}));
  async function submit(form){
    if(form.hasAttribute('data-ac-ajax')){
      if(busy)return;busy=true;const buttons=$$('button',form);buttons.forEach(b=>b.disabled=true);
      try{
        const response=await fetch(form.action,{method:'POST',body:new FormData(form),credentials:'same-origin',headers:{'X-Requested-With':'XMLHttpRequest','Accept':'application/json'}});
        const data=await response.json().catch(()=>({error:'تعذّر إتمام العملية. حدّث الصفحة وحاول مجددًا.'}));
        if(!response.ok){message(data.error||'تعذّر إتمام العملية.');return;}
        if(data.redirect)location.assign(data.redirect);else message(data.message||'تم الحفظ.');
      }catch{message('تعذّر الاتصال بالخادم. تحقق من اتصالك ثم حاول مجددًا.');}
      finally{busy=false;buttons.forEach(b=>b.disabled=false);}
    }else{
      form.dataset.confirmed='1';form.dataset.clean='1';form.requestSubmit();
    }
  }
  $$('form[data-ac-confirm]').forEach(form=>form.addEventListener('submit',event=>{
    if(form.dataset.confirmed==='1'){$$('button[type=submit]',form).forEach(button=>{button.disabled=true;button.textContent='جار الحفظ…';});return;}
    event.preventDefault();if(!form.reportValidity())return;
    pending=form;$('[data-ac-message]').textContent=form.dataset.acConfirm;show(dialog);
  }));
  $('[data-ac-yes]')?.addEventListener('click',()=>{const form=pending;pending=null;dialog.close();if(form)submit(form);});
  $$('form[data-ac-dirty]').forEach(form=>{let changed=false;form.addEventListener('input',()=>changed=true);form.addEventListener('change',()=>changed=true);window.addEventListener('beforeunload',event=>{if(changed&&form.dataset.clean!=='1'){event.preventDefault();event.returnValue='';}});});
  const editor=$('[data-user-editor]'),catalog=$('#ac-role-catalog')?JSON.parse($('#ac-role-catalog').textContent):[];
  function preview(){
    if(!editor)return;
    const roles=new Set([...editor.elements.roles.selectedOptions].map(option=>Number(option.value)));
    const scope=editor.elements.page_scope.value,pages=new Set([...editor.elements.allowed_pages.selectedOptions].map(option=>option.value));
    const grants=new Map();
    catalog.filter(role=>roles.has(role.id)).forEach(role=>role.permissions.forEach(key=>{
      const [module]=key.split(':');if(role.scope==='selected'&&!role.pages.includes(module))return;
      if(!grants.has(key))grants.set(key,[]);grants.get(key).push('دور: '+role.name);
    }));
    const decide=(module,op)=>{
      if(editor.elements.is_active.value==='0')return [false,'الحساب غير نشط'];
      if(editor.dataset.superuser==='1')return [true,'مدير النظام الأعلى'];
      if(scope==='selected'&&!pages.has(module))return [false,'خارج الصفحات المحددة'];
      if(module==='regions'&&op==='create'&&editor.elements.region_scope?.value==='selected')return [false,'إضافة منطقة جديدة تتطلب نطاق جميع المناطق'];
      const field=editor.elements.namedItem('override__'+module+'__'+op),value=field?.value||'inherit';
      if(value==='deny')return [false,'الغاء الصلاحية'];
      if(op!=='view'&&!decide(module,'view')[0])return [false,'صلاحية العرض مطلوبة'];
      if(value==='grant')return [true,'اعطاء الصلاحية'];
      const sources=grants.get(module+':'+op)||[];return [sources.length>0,sources.join(' + ')||'لم تُمنح الصلاحية'];
    };
    $$('[data-ac-module]',editor).forEach(row=>$$('[data-ac-op]',row).forEach(cell=>{
      const output=$('[data-ac-effective]',cell);if(!output)return;
      const [allowed,source]=decide(row.dataset.acModule,cell.dataset.acOp);output.textContent=allowed?'مسموح':'غير مسموح';output.classList.toggle('is-granted',allowed);$('[data-ac-source]',cell).textContent=source;
    }));
  }
  let bulkToastTimer=null;
  function showBulkToast(label){
    const toast=$('[data-ac-bulk-toast]'),txt=$('[data-ac-bulk-toast-text]');
    if(!toast||!txt)return;
    txt.textContent='تم تنفيذ «'+label.replace(/\s+/g,' ').trim()+'» بنجاح.';
    toast.hidden=false;
    toast.classList.remove('is-pop');
    void toast.offsetWidth;
    toast.classList.add('is-pop');
    if(bulkToastTimer)clearTimeout(bulkToastTimer);
    bulkToastTimer=setTimeout(()=>{toast.hidden=true;},4000);
  }
  $$('[data-ac-column]').forEach(button=>button.addEventListener('click',()=>{
    const op=button.dataset.acColumn,matrix=$('[data-ac-matrix]'),role=matrix.hasAttribute('data-role-matrix');
    $$('[data-ac-op="'+op+'"]',matrix).forEach(cell=>{const field=$(role?'input[type=checkbox]':'select',cell);if(field){if(role)field.checked=true;else field.value='grant';}});
    if(op!=='view')$$('[data-ac-op="view"]',matrix).forEach(cell=>{const field=$(role?'input[type=checkbox]':'select',cell);if(field){if(role)field.checked=true;else field.value='grant';}});
    matrix.dispatchEvent(new Event('change',{bubbles:true}));preview();showBulkToast(button.textContent);
  }));
  $('[data-ac-clear]')?.addEventListener('click',e=>{const matrix=$('[data-ac-matrix]');$$('input[type=checkbox]',matrix).forEach(field=>field.checked=false);$$('select',matrix).forEach(field=>field.value='inherit');matrix.dispatchEvent(new Event('change',{bubbles:true}));preview();showBulkToast(e.currentTarget.textContent);});
  $$('[name=page_scope]').forEach(field=>{const update=()=>{const section=$('[data-ac-pages]');if(section)section.hidden=field.value!=='selected';preview();};field.addEventListener('change',update);update();});
  const regionScope=editor?.elements.region_scope;
  if(regionScope){const update=()=>{const section=$('[data-ac-regions]');if(section)section.hidden=regionScope.value!=='selected';};regionScope.addEventListener('change',update);update();}
  editor?.addEventListener('change',preview);preview();
  document.addEventListener('invalid',event=>{const field=event.target;if(!field.closest('.ac-workspace')||!field.setCustomValidity||field.validity.customError)return;field.setCustomValidity(field.validity.valueMissing?'هذا الحقل مطلوب.':field.validity.typeMismatch?'أدخل قيمة صحيحة لهذا الحقل.':'راجع قيمة هذا الحقل.');},true);
  document.addEventListener('input',event=>{if(event.target.closest('.ac-workspace')&&event.target.setCustomValidity)event.target.setCustomValidity('');},true);
})();

/* === COLLAPSIBLE PERMISSIONS MATRIX GROUPS === */
(function(){
  const matrix = document.querySelector('[data-ac-matrix]');
  if (!matrix) return;
  const toggles = Array.from(matrix.querySelectorAll('[data-ac-group-toggle]'));
  const rowsByGroup = new Map();
  matrix.querySelectorAll('tr[data-ac-group]').forEach(row => {
    const g = row.dataset.acGroup || '';
    if (!rowsByGroup.has(g)) rowsByGroup.set(g, []);
    rowsByGroup.get(g).push(row);
  });
  function setGroupState(btn, expanded) {
    const g = btn.dataset.acGroupToggle || '';
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    btn.closest('tr')?.classList.toggle('is-collapsed', !expanded);
    (rowsByGroup.get(g) || []).forEach(r => { r.hidden = !expanded; });
  }
  toggles.forEach(btn => {
    const g = btn.dataset.acGroupToggle || '';
    const countEl = btn.querySelector('[data-ac-group-count]');
    const count = (rowsByGroup.get(g) || []).length;
    if (countEl) countEl.textContent = count + ' صفحة';
    btn.addEventListener('click', () => {
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      setGroupState(btn, !expanded);
    });
  });
  document.querySelector('[data-ac-expand-all]')?.addEventListener('click', () => {
    toggles.forEach(btn => setGroupState(btn, true));
  });
  document.querySelector('[data-ac-collapse-all]')?.addEventListener('click', () => {
    toggles.forEach(btn => setGroupState(btn, false));
  });
})();

/* === PASSWORD EYE TOGGLE === */
(function(){
  const EYE_OPEN = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a21.8 21.8 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 5c6.5 0 10 7 10 7a21.8 21.8 0 0 1-3.17 4.49"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  document.querySelectorAll('input[type="password"]').forEach(input => {
    if (input.dataset.pwEyeMounted === '1') return;
    input.dataset.pwEyeMounted = '1';
    const wrap = document.createElement('div');
    wrap.className = 'mk-pw-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    input.classList.add('mk-pw-input');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mk-pw-eye';
    btn.setAttribute('aria-label', 'إظهار كلمة المرور');
    btn.setAttribute('aria-pressed', 'false');
    btn.title = 'إظهار كلمة المرور';
    btn.innerHTML = EYE_OPEN;
    wrap.appendChild(btn);

    btn.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
      btn.title = show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور';
      btn.innerHTML = show ? EYE_OFF : EYE_OPEN;
      input.focus();
    });
  });
})();
