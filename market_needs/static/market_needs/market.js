(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const make = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls || ''; if (text !== undefined) n.textContent = text; return n; };
  const normal = s => String(s || '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776))
    .replace(/\s+/g, ' ')
    .trim();
  const show = d => { if (d && !d.open) {const current=document.activeElement;d._marketReturn=current?.closest('.market-select')?.querySelector('.market-select-trigger')||current;d.showModal();} };
  $$('dialog.partnership-dialog').forEach(d=>d.addEventListener('close',()=>{const previous=d._marketReturn;if(previous?.isConnected&&previous.getClientRects().length&&!previous.disabled&&!previous.matches('.native-enhanced'))previous.focus({preventScroll:true});else $('#main-content')?.focus({preventScroll:true});}));
  let busy = false, confirmationCancel = null;
  $$('[data-market-close]').forEach(b => b.addEventListener('click', () => {if (!busy) {const dialog=b.closest('dialog');if(dialog.id==='market-confirm'){const cancel=confirmationCancel;confirmationCancel=null;confirmationAction=null;cancel?.();}dialog.close();}}));
  $$('[data-market-server]').forEach(d => {d.removeAttribute('open');show(d);if(d.dataset.closeUrl)d.addEventListener('cancel', e=>{e.preventDefault();location.assign(d.dataset.closeUrl);});});
  const historyDialog = $('#market-history-dialog');
  $$('[data-open-history-dialog]').forEach(b => b.addEventListener('click', () => show(historyDialog)));
  if (historyDialog && historyDialog.hasAttribute('data-open-on-load')) show(historyDialog);
  const confirmation = $('#market-confirm');
  let confirmationAction = null;
  function ask(text, callback, danger=false, cancel=null) {
    if (!confirmation) return;
    $('[data-confirm-text]',confirmation).textContent = text;
    $('#market-confirm-title').textContent = danger ? 'تأكيد الحذف / الرفض' : 'تأكيد العملية';
    $('[data-confirm-yes]',confirmation).classList.toggle('button-danger',danger);
    $('[data-confirm-yes]',confirmation).classList.toggle('button-primary',!danger);
    confirmationAction = callback;
    confirmationCancel = cancel;
    confirmation.onclose = () => {const canceled=confirmationCancel;confirmationCancel=null;if (confirmationAction) canceled?.();confirmationAction=null;};
    show(confirmation);
  }
  $('[data-confirm-yes]')?.addEventListener('click',()=>{const run=confirmationAction;confirmationAction=null;confirmationCancel=null;confirmation.close();run?.();});

  // Native selects remain the source of submitted values and validation.
  let sequence=0, opened=null;
  const controls=new Map();
  function enhance(select) {
    if(controls.has(select)) return controls.get(select);
    window.MakkenDropdowns?.unwrap?.(select);
    const wrapper=make('div','search-select market-select'), trigger=make('button','search-select-trigger market-select-trigger'), summary=make('span'),panel=make('div','search-select-panel'),search=make('input'),options=make('div','search-select-options'),tags=make('div','selected-summary'),error=make('p','field-error');
    select.after(wrapper);wrapper.append(trigger,panel,tags,error);trigger.type='button';trigger.append(summary);panel.hidden=true;panel.id='market-select-'+(++sequence);trigger.setAttribute('aria-controls',panel.id);trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-haspopup','true');
    const label=select.labels[0]?.textContent.trim()||select.dataset.label||'الاختيارات';trigger.setAttribute('aria-label',label);search.type='search';search.placeholder='ابحث هنا…';search.autocomplete='off';search.setAttribute('aria-label','البحث في '+label);options.setAttribute('role','group');options.setAttribute('aria-label',label);panel.append(search,options);error.setAttribute('role','alert');select.classList.add('native-enhanced');select.tabIndex=-1;select.setAttribute('aria-hidden','true');
    select.labels[0]?.addEventListener('click',e=>{e.preventDefault();trigger.focus();});
    function close(){panel.hidden=true;trigger.setAttribute('aria-expanded','false');if(opened===control)opened=null;}
    function filter(){const tokens=normal(search.value).split(' ').filter(Boolean);$$('[data-option]',options).forEach(n=>{const hay=normal(n.textContent)+' '+normal(n.dataset.value||'');n.hidden=tokens.length>0&&!tokens.every(t=>hay.includes(t));});let empty=$('.market-select-options-empty',options);if(empty)empty.remove();if(!$$('[data-option]',options).some(n=>!n.hidden))options.append(make('p','market-select-options-empty','لا توجد خيارات مطابقة.'));}
    let multiFooter = null, multiDoneBtn = null;
    if (select.multiple) {
      multiFooter = make('div', 'mk-multi-footer');
      multiDoneBtn = make('button', 'mk-multi-done', 'تم');
      multiDoneBtn.type = 'button';
      multiDoneBtn.addEventListener('click', e => { e.stopPropagation(); close(); trigger.focus(); });
      const multiClearBtn = make('button', 'mk-multi-clear', 'مسح التحديد');
      multiClearBtn.type = 'button';
      multiClearBtn.addEventListener('click', e => {
        e.stopPropagation();
        [...select.options].forEach(o => { o.selected = false; });
        select.dispatchEvent(new Event('change', {bubbles: true}));
        update();
      });
      multiFooter.append(multiDoneBtn, multiClearBtn);
      panel.append(multiFooter);
    }
    function update(){
      const prevScroll = options.scrollTop;
      options.replaceChildren();
      [...select.options].filter(o=>o.value&&!o.hidden&&!o.disabled).forEach(option=>{
        const b=make('button','search-select-option',(select.multiple?(option.selected?'☑ ':'☐ '):'')+option.textContent);
        b.type='button';
        b.dataset.option=option.value;
        b.setAttribute('aria-pressed',String(option.selected));
        b.addEventListener('click', e => {
          e.stopPropagation();
          if(select.multiple) option.selected = !option.selected;
          else select.value = option.value;
          select.dispatchEvent(new Event('change',{bubbles:true}));
          error.textContent='';
          update();
          if(!select.multiple){ close(); trigger.focus(); }
          else {
            options.scrollTop = prevScroll;
            $('[data-option="'+option.value+'"]',options)?.focus({preventScroll:true});
          }
        });
        options.append(b);
      });
      options.scrollTop = prevScroll;
      const chosen=[...select.selectedOptions].filter(o=>o.value);
      summary.textContent=select.multiple?(chosen.length?chosen.length+' اختيار محدد':'اختر من القائمة'):(chosen[0]?.textContent||'اختر من القائمة');
      if (multiDoneBtn) multiDoneBtn.textContent = chosen.length ? `تم (${chosen.length} محدد)` : 'إغلاق';
      tags.textContent=select.multiple?chosen.map(o=>o.textContent).join('، '):'';
      trigger.disabled=select.disabled||select.dataset.marketLocked==='1';
      filter();
    }
    function position(){if(!select.closest('.market-edit-lines'))return;const r=trigger.getBoundingClientRect();panel.style.width=r.width+'px';panel.style.left=Math.min(r.left,innerWidth-r.width-20)+'px';panel.style.top=Math.min(r.bottom+5,innerHeight-260)+'px';}
    const control={update,close,trigger};controls.set(select,control);trigger.addEventListener('click',()=>{if(!panel.hidden){close();return;}opened?.close();panel.hidden=false;position();trigger.setAttribute('aria-expanded','true');opened=control;search.value='';filter();search.focus();});search.addEventListener('input',filter);trigger.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();if(panel.hidden)trigger.click();else search.focus();}});wrapper.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();close();trigger.focus();}if(!panel.hidden&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){const buttons=$$('[data-option]',options).filter(b=>!b.hidden);if(!buttons.length||e.target===search&&['Home','End'].includes(e.key))return;e.preventDefault();let i=buttons.indexOf(document.activeElement);i=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;buttons[i].focus();}});select.addEventListener('change',update);select.addEventListener('invalid',e=>{e.preventDefault();error.textContent='اختر قيمة متاحة من القائمة.';trigger.focus();});update();return control;
  }
  $$('[data-market-select]').forEach(enhance);
  document.addEventListener('click',e=>{if(e.target.isConnected&&!e.target.closest('.market-select'))opened?.close();});
  document.addEventListener('focusin',e=>{if(e.target.isConnected&&!e.target.closest('.market-select'))opened?.close();});
  window.addEventListener('resize',()=>opened?.close());
  document.addEventListener('scroll',e=>{if(opened&&opened.trigger.closest('.market-edit-lines')&&!e.target.closest?.('.search-select-panel'))opened.close();},true);

  const editor=$('[data-need-editor]');
  const formatter=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const decimal=s=>{let v=String(s||'').trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<='٩'?1632:1776))).replaceAll('٬',',').replace('٫','.');if(v.includes(',')&&!/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(v))return '';return v.replaceAll(',','');};
  // Integer cents avoid binary floating-point errors in client previews.
  const cents=s=>{const v=decimal(s);if(!/^\d+(\.\d{1,2})?$/.test(v))return null;const [whole,fraction='']=v.split('.');return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));};
  const amount=n=>n===null?'':(n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0');
  let syncEditor=()=>true;
  if(editor){
    const catalog=JSON.parse($('#market-catalog').textContent), sector=$('#id_sector'),spec=$('#id_specialization'),program=$('#id_program'),hidden=$('#id_lines'),tbody=$('[data-expense-rows]');
    let drafts=[];try{drafts=JSON.parse(hidden.value);}catch{}if(!Array.isArray(drafts))drafts=[];
    let previousSector=sector.value,previousProgram=program.value;
    function filterSpecs(){const current=spec.value;spec.replaceChildren(new Option('اختر التخصص',''));catalog.specializations.filter(s=>String(s.sector_id)===sector.value).forEach(s=>spec.add(new Option(s.name+(s.is_active?'':' (غير نشط — محفوظ سابقًا)'),s.id)));spec.value=[...spec.options].some(o=>o.value===current)?current:'';controls.get(spec)?.update();}
    function collect(){return $$('[data-expense]',tbody).map(row=>({expense:Number(row.dataset.expense),shape:Number($('select',row).value),amount:amount(cents($('input[data-amount]',row).value))}));}
    function calculate(){let total=0n;const rows=$$('[data-expense]',tbody);rows.forEach(row=>{const money=cents($('[data-amount]',row).value);if(money!==null)total+=money;});rows.forEach(row=>{const m=cents($('[data-amount]',row).value)||0n;$('[data-share]',row).textContent=total?Number(m*10000n/total)/100+'%':'—';});$('[data-total]').textContent=formatter.format(Number(total)/100);const count=Number($('#id_beneficiaries').value)||0;$('#market-seat-cost').value=count?formatter.format(Number(total)/100/count):'0.00';hidden.value=JSON.stringify(collect());}
    function renderLines(saved){opened?.close();$$('select',tbody).forEach(s=>controls.delete(s));tbody.replaceChildren();const p=catalog.programs.find(p=>String(p.id)===program.value);$('#market-category').value=catalog.funded_program_snapshot?.category||p?.category||'';$('#market-training-type').value=catalog.funded_program_snapshot?.type||p?.type||'';const ids=p?[...new Set([...p.expenses,...(String(p.id)===String(catalog.original_program)?catalog.old_expenses:[])])]:[];catalog.expenses.filter(e=>ids.includes(e.id)).forEach(expense=>{const old=saved.find(r=>r.expense===expense.id);const row=make('tr');row.dataset.expense=expense.id;const name=make('th','',expense.name+(expense.is_active?'':' (محفوظ سابقًا)'));name.scope='row';const shapeCell=make('td'),select=make('select');select.id='market-shape-'+expense.id;select.dataset.label='شكل الرعاية لبند '+expense.name;select.setAttribute('aria-label',select.dataset.label);select.add(new Option('اختر شكل الرعاية',''));catalog.shapes.filter(s=>s.is_active||old?.shape===s.id).forEach(s=>select.add(new Option(s.name+(s.is_active?'':' (محفوظ سابقًا)'),s.id)));select.value=String(old?.shape||'');shapeCell.append(select);const moneyCell=make('td'),input=make('input');input.type='text';input.dataset.amount='';input.setAttribute('inputmode','decimal');input.setAttribute('dir','ltr');input.setAttribute('aria-label','المبلغ لبند '+expense.name);input.maxLength=40;input.value=old?.amount||'';moneyCell.append(input);const share=make('td');share.dataset.share='';row.append(name,shapeCell,moneyCell,share);tbody.append(row);enhance(select);select.addEventListener('change',calculate);input.addEventListener('input',calculate);});$('[data-expense-empty]').hidden=ids.length>0;calculate();}
    sector.addEventListener('change',()=>{const next=sector.value;if(next===previousSector)return;ask('تغيير القطاع سيعيد تحديد التخصص. راجع التخصص والبيانات المرتبطة قبل حفظ البطاقة.',()=>{spec.value='';previousSector=next;$('#id_dependencies_confirmed').value='true';filterSpecs();},false,()=>{sector.value=previousSector;controls.get(sector).update();});});
    const clearProgramWrap=$('[data-clear-program-wrap]',editor), clearProgramBtn=$('[data-clear-program]',editor);
    function syncClearProgramBtn(){if(clearProgramWrap)clearProgramWrap.hidden=!program.value||editor.dataset.financialLocked==='1';}
    clearProgramBtn?.addEventListener('click',()=>{if(!program.value||editor.dataset.financialLocked==='1')return;const clearNow=()=>{program.value='';previousProgram='';$('#id_dependencies_confirmed').value='true';controls.get(program)?.update();renderLines([],false);syncClearProgramBtn();};if(collect().length){ask('إزالة البرنامج التدريبي المختار ومسح بنود الصرف المرتبطة به من النموذج؟',clearNow,true);}else{clearNow();}});
    program.addEventListener('change',()=>{const next=program.value;syncClearProgramBtn();if(next===previousProgram)return;ask('تغيير البرنامج سيستبدل بنود الصرف الحالية. هل تريد المتابعة ومراجعة مبالغ وأشكال الرعاية مجددًا؟',()=>{previousProgram=next;$('#id_dependencies_confirmed').value='true';renderLines([],true);syncClearProgramBtn();},false,()=>{program.value=previousProgram;controls.get(program).update();syncClearProgramBtn();});});
    syncClearProgramBtn();
    $('#id_beneficiaries').addEventListener('input',calculate);filterSpecs();renderLines(drafts,false);
    if(editor.dataset.financialLocked==='1'){
      ['#id_sector','#id_specialization','#id_regions','#id_program'].forEach(id=>{const select=$(id);if(select){select.dataset.marketLocked='1';controls.get(select)?.update();}});
      if(editor.dataset.fundedLocked==='1'){$('#id_beneficiaries').readOnly=true;$('#id_beneficiaries').classList.add('is-locked-field');}
      $$('[data-expense]',tbody).forEach(row=>{const amt=$('[data-amount]',row);if(amt){amt.readOnly=true;amt.classList.add('is-locked-field');}const select=$('select',row);if(select){select.dataset.marketLocked='1';controls.get(select)?.update();}});
    }
    editor.addEventListener('invalid',e=>{const acc=e.target.closest('details.mk-accordion');if(acc&&!acc.open)acc.open=true;},true);
    const dDays=$('#id_duration_days'),dMonths=$('#id_duration_months'),dYears=$('#id_duration_years'),durPreview=$('[data-duration-preview]',editor),durErr=$('[data-duration-error]',editor);
    function formatDur(){
      const y=Math.max(0,Math.min(12,parseInt(dYears?.value||'0',10)||0));
      const m=Math.max(0,Math.min(12,parseInt(dMonths?.value||'0',10)||0));
      const d=Math.max(0,Math.min(31,parseInt(dDays?.value||'0',10)||0));
      const parts=[];
      if(y)parts.push(y===1?'سنة':y===2?'سنتان':y<=10?y+' سنوات':y+' سنة');
      if(m)parts.push(m===1?'شهر':m===2?'شهران':m<=10?m+' أشهر':m+' شهرًا');
      if(d)parts.push(d===1?'يوم':d===2?'يومان':d<=10?d+' أيام':d+' يومًا');
      if(durPreview)durPreview.textContent=parts.length?parts.join(' و'):'لم تُحدد بعد';
      if(durErr&&(y+m+d)>0)durErr.textContent='';
    }
    $$('[data-stepper]',editor).forEach(box=>{
      const min=Number(box.dataset.min||0),max=Number(box.dataset.max||31),inp=$('input',box);
      if(!inp)return;
      inp.setAttribute('min',String(min));inp.setAttribute('max',String(max));inp.setAttribute('dir','ltr');
      if(inp.value==='')inp.value='0';
      const clamp=()=>{const v=Math.max(min,Math.min(max,parseInt(inp.value||'0',10)||0));inp.value=String(v);formatDur();};
      inp.addEventListener('input',()=>{const raw=inp.value.replace(/[^0-9]/g,'');if(raw===''){formatDur();return;}const v=Math.min(max,parseInt(raw,10)||0);inp.value=String(v);formatDur();});
      inp.addEventListener('blur',clamp);
      $$('[data-step]',box).forEach(btn=>btn.addEventListener('click',()=>{const cur=parseInt(inp.value||'0',10)||0;const next=Math.max(min,Math.min(max,cur+Number(btn.dataset.step)));inp.value=String(next);formatDur();}));
    });
    formatDur();
    syncEditor=()=>{
      const y=parseInt(dYears?.value||'0',10)||0,m=parseInt(dMonths?.value||'0',10)||0,d=parseInt(dDays?.value||'0',10)||0;
      if((y+m+d)<=0){if(durErr){const acc=durErr.closest('details.mk-accordion');if(acc&&!acc.open)acc.open=true;durErr.textContent='حدّد المدة الزمنية (يوم أو شهر أو سنة على الأقل).';durErr.scrollIntoView({block:'center'});}return false;}
      if(durErr)durErr.textContent='';
      calculate();const rows=collect(),error=$('[data-line-error]');if(!rows.length||rows.some(r=>!r.shape||cents(r.amount)===null||cents(r.amount)<=0n||cents(r.amount)>99999999999999n)){const acc=error.closest('details.mk-accordion');if(acc&&!acc.open)acc.open=true;error.textContent='جميع بنود الصرف المرتبطة بالبرنامج التدريبي إلزامية؛ حدّد شكل الرعاية ومبلغًا موجبًا بمنزلتين عشريتين لكل بند.';error.scrollIntoView({block:'center'});return false;}if(rows.reduce((sum,r)=>sum+cents(r.amount),0n)>99999999999999n){error.textContent='مجموع البنود يتجاوز الحد المالي المسموح.';return false;}error.textContent='';return true;
    };
  }

  const followup=$('[data-followup-form]'), followupDialog=$('#market-followup-dialog');let uploads=[];
  function fileList(){const root=$('[data-upload-files]');if(!root)return;root.replaceChildren();uploads.forEach((file,i)=>{const row=make('div'),label=make('span','',file.name),size=make('small','',formatter.format(file.size/1048576)+' MiB'),remove=make('button','','إزالة');remove.type='button';remove.setAttribute('aria-label','إزالة '+file.name);label.append(size);remove.addEventListener('click',()=>{uploads.splice(i,1);fileList();});row.append(label,remove);root.append(row);});}
  function syncFunding(validate=false, source='percent'){
    if(!followup)return true;
    const op=followup.dataset.operation, isEditApp=op==='edit_approve', active=op==='approve'||isEditApp||op==='allocate';if(!active)return true;
    const total=cents(followup.dataset.totalCost)||0n;
    const recCents=cents(followup.dataset.recordAmount)||0n; const remainingBase=(total-(cents(followup.dataset.approvedSupport)||0n))+(isEditApp?recCents:0n);
    const modeInput=$('input[name="entry_mode"]',followup);
    let contribution=null;
    if(op==='allocate'){
      contribution=cents(followup.dataset.recordAmount);
      $('#id_amount').value=moneyFormat(contribution);
    } else if(source==='amount'){
      if(modeInput)modeInput.value='amount';
      contribution=cents(($('#id_amount').value||'').replace(/,/g,''));
      if(contribution!==null&&remainingBase>0n){
        const pctCents=(contribution*10000n+remainingBase/2n)/remainingBase;
        const clampedPct=pctCents>10000n?10000n:pctCents;
        $('#id_support_percent').value=amount(clampedPct);
      } else {
        $('#id_support_percent').value='';
      }
    } else {
      if(modeInput)modeInput.value='percent';
      const percent=cents($('#id_support_percent').value);
      contribution=percent!==null&&remainingBase>0n?(remainingBase*percent+5000n)/10000n:null;
      $('#id_amount').value=moneyFormat(contribution);
    }
    const levelInfo=contribution&&total?(contribution===total?[followup.dataset.levelStrategic||'استراتيجي','strategic']:contribution*100n>=total*80n?[followup.dataset.levelGold||'ذهبي','gold']:contribution*100n>=total*60n?[followup.dataset.levelSilver||'فضي','silver']:[followup.dataset.levelBronze||'برونزي','bronze']):['—',''];const lp=$('[data-level-preview]');if(lp){lp.textContent=levelInfo[0];lp.classList.remove('market-level','level-strategic','level-gold','level-silver','level-bronze');if(levelInfo[1])lp.classList.add('market-level','level-'+levelInfo[1]);}
    let sum=0n,valid=true;$$('[data-allocation-input]',followup).forEach(input=>{const value=input.disabled?0n:input.value.trim()?cents(input.value):0n;const remaining=cents(input.dataset.remaining)||0n;const error=$('#error-'+input.name,followup);if(value===null||value<0n||value>remaining){valid=false;if(validate&&error)error.textContent='أدخل مبلغًا صحيحًا لا يتجاوز المتبقي للبند.';}else{sum+=value;if(error)error.textContent='';}});
    $('[data-allocation-total]').textContent=formatter.format(Number(sum)/100);$('[data-allocation-status]').textContent=contribution!==null&&sum===contribution&&valid?'التوزيع يطابق مبلغ المساهمة.':'وزّع مبلغ المساهمة بالكامل على البنود.';
    let hasEvidence=true;
    if(validate&&op==='approve'&&!uploads.length){
      hasEvidence=false;
      const attErr=$('#error-attachments',followup);
      if(attErr)attErr.textContent='يجب إرفاق مستند داعم واحد على الأقل عند الاعتماد.';
    }
    const remainingTotal=remainingBase;
    const fitsRemaining=(op!=='approve'&&!isEditApp)||(contribution!==null&&contribution<=remainingTotal);
    const allocOk=true;
    const result=hasEvidence&&contribution!==null&&contribution>0n&&fitsRemaining&&allocOk;
    if(validate&&!result)$('[data-followup-error]').textContent=!hasEvidence?'يجب إرفاق مستند داعم واحد على الأقل عند الاعتماد.':!fitsRemaining?'قيمة الدعم المعتمد تتجاوز المبلغ المتبقي للحاجة.':op==='approve'?'أدخل نسبة دعم صحيحة أكبر من 0% ولا تتجاوز المتبقي.':'راجع نسبة الدعم وتوزيع المساهمة؛ المجموع يجب أن يطابق مبلغ الدعم ولا يتجاوز المتبقي للبنود.';
    return result;
  }
  function configureFollowup(operation){
    followup.dataset.operation=operation;const approve=operation==='approve',editApp=operation==='edit_approve',canEditAmt=approve||editApp,allocate=operation==='allocate',funding=canEditAmt||allocate,reject=operation==='reject';
    $('[data-approval-fields]').hidden=!funding;const fs=$('[data-funding-summary]',followup);if(fs)fs.hidden=!funding;$('[data-allocation-fields]').hidden=true;$('[data-rejection-fields]').hidden=!reject;$('[data-evidence-fields]').hidden=!canEditAmt; const reqMark=$('[data-evidence-fields] .required-mark',followup); if(reqMark)reqMark.hidden=editApp;
    $('#id_amount').disabled=!funding;$('#id_amount').required=canEditAmt;$('#id_amount').readOnly=!canEditAmt;
    $('#id_support_percent').disabled=!canEditAmt;$('#id_support_percent').required=canEditAmt;
    $('#id_support_percent').readOnly=false;
    const isCapPromo=approve&&followup.dataset.devState==='capability';
    const promoBox=$('[data-capability-promotion]',followup);if(promoBox)promoBox.hidden=!isCapPromo;
    const agrSel=$('#id_agreement_type',followup);if(agrSel){agrSel.disabled=!isCapPromo;agrSel.required=isCapPromo;controls.get(agrSel)?.update();}
    const isWillDoc=approve&&followup.dataset.devState!=='capability';
    const willBox=$('[data-willingness-doc-type]',followup);if(willBox)willBox.hidden=!isWillDoc;
    const willSel=$('#id_contract_doc_type',followup);if(willSel){willSel.disabled=!isWillDoc;willSel.required=isWillDoc;controls.get(willSel)?.update();}
    if(allocate){const total=cents(followup.dataset.totalCost),support=cents(followup.dataset.recordAmount);$('#id_support_percent').value=total&&support!==null?amount((support*10000n+total/2n)/total):'';}
    $('#id_rejection_reason').disabled=!reject;$('#id_rejection_reason').required=reject;$('#id_attachments').disabled=!canEditAmt;
    const allowed=(followup.dataset.allowedLines||'').split(',');$$('[data-allocation-input]',followup).forEach(input=>{input.disabled=true;});
    if(editApp){const recAmt=cents(followup.dataset.recordAmount);if(recAmt!==null&&recAmt>0n){$('#id_amount').value=amount(recAmt);const mi=$('input[name="entry_mode"]',followup);if(mi)mi.value='amount';}}
    $('#followup-dialog-title').textContent=approve?'اعتماد مساهمة الجهة':editApp?'تعديل مساهمة الجهة':allocate?'توزيع مساهمة سابقة على بنود الصرف':reject?'تسجيل رفض الجهة':'تسجيل نتيجة التواصل';
    $('[data-followup-submit]').textContent=approve?'حفظ واعتماد الدعم':editApp?'حفظ تعديل المساهمة':allocate?'تأكيد توزيع الدعم السابق':reject?'حفظ الرفض':'حفظ المتابعة';syncFunding(false,editApp?'amount':'percent');
  }
  $$('[data-followup-open]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();const parentDetail=a.closest('dialog.market-record-detail');if(parentDetail&&parentDetail.open)parentDetail.close();followup.reset();uploads=[];fileList();$$('.field-error',followup).forEach(n=>n.textContent='');$('[data-upload-progress]').hidden=true;$('[name=snapshot]',followup).value=a.dataset.snapshot;$('[data-followup-name]').textContent=a.dataset.name;$('#id_notes').value=a.dataset.notes;followup.dataset.recordAmount=a.dataset.recordAmount||'';followup.dataset.allowedLines=a.dataset.allowedLines||'';followup.dataset.devState=a.dataset.devState||'';const mi=$('input[name="entry_mode"]',followup);if(mi)mi.value=a.dataset.operation==='edit_approve'?'amount':'percent';configureFollowup(a.dataset.operation);show(followupDialog);}));
  if(followup){$('#id_support_percent').addEventListener('input',e=>{const el=e.target;let v=el.value.replace(/-/g,'').replace(/[^0-9.]/g,'');const parts=v.split('.');if(parts.length>2)v=parts[0]+'.'+parts.slice(1).join('');const num=parseFloat(v);if(!Number.isNaN(num)&&num>100)v='100';if(el.value!==v)el.value=v;syncFunding(false,'percent');});$('#id_amount').addEventListener('input',e=>{if(followup.dataset.operation!=='approve'&&followup.dataset.operation!=='edit_approve')return;const el=e.target;let v=el.value.replace(/-/g,'').replace(/[^0-9.]/g,'');const parts=v.split('.');if(parts.length>2)v=parts[0]+'.'+parts.slice(1).join('');const total=cents(followup.dataset.totalCost)||0n;const rem=(total-(cents(followup.dataset.approvedSupport)||0n))+(followup.dataset.operation==='edit_approve'?(cents(followup.dataset.recordAmount)||0n):0n);const cur=cents(v);if(cur!==null&&rem>0n&&cur>rem)v=amount(rem);if(el.value!==v)el.value=v;syncFunding(false,'amount');});$$('[data-allocation-input]',followup).forEach(input=>input.addEventListener('input',()=>syncFunding()));configureFollowup(followup.dataset.operation||'notes');$('#id_attachments').addEventListener('change',e=>{const error=$('[data-followup-error]');error.textContent='';for(const file of e.target.files){if(!/\.(pdf|png|jpe?g)$/i.test(file.name)||!file.size||file.size>Number(followup.dataset.limit)){error.textContent='نوع ملف غير مسموح أو حجم يتجاوز الحد. راجع التعليمات.';continue;}if(uploads.length>=Number(followup.dataset.maxFiles)){error.textContent='تجاوزت العدد المسموح للمرفقات.';break;}if(!uploads.some(f=>f.name===file.name&&f.size===file.size&&f.lastModified===file.lastModified))uploads.push(file);}e.target.value='';fileList();});followupDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});}
  function moneyFormat(v){if(v===null||v===undefined)return '';const s=amount(v);if(!s)return '';const [i,d]=s.split('.');return i.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(d!==undefined?'.'+d:'');}
  function sendFollowup(form){
    const body=new FormData(form);if(body.has('amount'))body.set('amount',String(body.get('amount')||'').replace(/,/g,''));body.delete('attachments');uploads.forEach(f=>body.append('attachments',f));const area=$('[data-upload-progress]'),bar=$('progress',area),status=$('[data-upload-status]'),error=$('[data-followup-error]');const xhr=new XMLHttpRequest();busy=true;area.hidden=false;bar.value=0;status.textContent=uploads.length?'جار رفع مستندات الدعم…':'جار التحقق والحفظ…';error.textContent='';$$('button,input,textarea,select',form).forEach(n=>n.disabled=true);
    function unlock(){busy=false;$$('button,input,textarea,select',form).forEach(n=>n.disabled=false);configureFollowup(form.dataset.operation);}
    xhr.upload.addEventListener('progress',e=>{if(e.lengthComputable){bar.value=Math.floor(e.loaded/e.total*100);status.textContent=bar.value<100?'جار رفع المرفقات: '+bar.value+'%':'اكتمل الإرسال. جار التحقق من المحتوى وحفظ القرار…';}});
    xhr.addEventListener('load',()=>{let data;try{data=JSON.parse(xhr.responseText);}catch{}if(xhr.status>=200&&xhr.status<300&&data?.redirect){location.assign(data.redirect);return;}unlock();status.textContent='لم يكتمل الحفظ. راجع الرسالة وأعد المحاولة.';error.textContent=data?.error||'تعذّر حفظ القرار. حدّث الصفحة للتحقق من النتيجة قبل إعادة المحاولة.';for(const [key,messages]of Object.entries(data?.fields||{})){const target=$('#error-'+key,form);if(target)target.textContent=messages.map(m=>m.message).join(' ');}error.focus();});
    xhr.addEventListener('error',()=>{unlock();status.textContent='انقطع الاتصال. تحقق من حالة البطاقة قبل إعادة الإرسال.';error.textContent='تعذّر الاتصال بالخادم؛ قد يكون القرار وصل. حدّث الصفحة للتحقق.';});
    xhr.addEventListener('timeout',()=>{unlock();error.textContent='انتهت مهلة الاتصال. حدّث الصفحة للتحقق من نتيجة الحفظ.';});
    xhr.open('POST',form.getAttribute('action')||location.href);xhr.setRequestHeader('X-Requested-With','XMLHttpRequest');xhr.timeout=600000;xhr.send(body);
  }
  $$('form[data-market-confirm]').forEach(form=>form.addEventListener('submit',e=>{e.preventDefault();if(busy)return;if(form===editor&&!syncEditor())return;if(form===followup&&!syncFunding(true,$('input[name="entry_mode"]',followup)?.value||'percent'))return;if(form.matches('[data-candidates]')&&!$('input[name=organizations]:checked',form)){$('[data-candidate-error]').textContent='اختر جهة واحدة على الأقل للمتابعة.';return;}if(!form.reportValidity())return;ask(form.dataset.marketConfirm,()=>{if(form===followup){sendFollowup(form);return;}$$('button[type=submit]',form).forEach(b=>{b.disabled=true;b.textContent='جار الحفظ…';});HTMLFormElement.prototype.submit.call(form);},form.hasAttribute('data-danger')||form.dataset.operation==='reject');}));
})();

/* BEGIN MAKKEN MATCH POPOVER PORTAL FIX v3 */
(function initMakkenMatchPopovers() {
  if (window.__mkMatchPopoversReady) return;
  window.__mkMatchPopoversReady = true;
  document.documentElement.classList.add('mk-match-js-ready');

  const popMap = new WeakMap();
  let activeHover = null;
  let activePop = null;
  let hideTimer = null;

  function getPopover(hoverEl) {
    if (!hoverEl) return null;
    if (popMap.has(hoverEl)) return popMap.get(hoverEl);
    const pop = hoverEl.querySelector('.mk-match-popover');
    if (pop) popMap.set(hoverEl, pop);
    return pop;
  }

  function placePopover(hoverEl, pop) {
    const trigger = hoverEl.querySelector('.mk-match-trigger') || hoverEl;
    const rect = trigger.getBoundingClientRect();
    const gap = 8;
    const margin = 12;

    if (pop.parentElement !== document.body) {
      document.body.appendChild(pop);
    }
    pop.style.right = 'auto';
    pop.style.bottom = 'auto';
    pop.style.top = '-9999px';
    pop.style.left = '-9999px';
    pop.classList.add('is-floating', 'is-open');

    const popRect = pop.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let top = rect.bottom + gap;
    if (top + popRect.height > vh - margin && rect.top - gap - popRect.height >= margin) {
      top = rect.top - gap - popRect.height;
    }
    top = Math.max(margin, Math.min(top, vh - popRect.height - margin));

    let left = rect.right - popRect.width;
    if (left < margin) left = margin;
    if (left + popRect.width > vw - margin) left = Math.max(margin, vw - popRect.width - margin);

    pop.style.top = Math.round(top) + 'px';
    pop.style.left = Math.round(left) + 'px';
  }

  function closeActive() {
    clearTimeout(hideTimer);
    if (activePop) activePop.classList.remove('is-open');
    activeHover = null;
    activePop = null;
  }

  function scheduleClose() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(closeActive, 120);
  }

  function openFor(hoverEl) {
    const pop = getPopover(hoverEl);
    if (!pop) return;
    clearTimeout(hideTimer);
    if (activePop && activePop !== pop) activePop.classList.remove('is-open');
    activeHover = hoverEl;
    activePop = pop;
    placePopover(hoverEl, pop);
  }

  document.addEventListener('mouseover', function (ev) {
    if (!ev.target || !ev.target.closest) return;
    const hoverEl = ev.target.closest('.mk-match-hover');
    if (hoverEl) {
      openFor(hoverEl);
      return;
    }
    if (activePop && ev.target.closest('.mk-match-popover.is-floating') === activePop) {
      clearTimeout(hideTimer);
    }
  });

  document.addEventListener('mouseout', function (ev) {
    if (!ev.target || !ev.target.closest) return;
    const related = ev.relatedTarget;
    if (related && related.closest) {
      if (activeHover && related.closest('.mk-match-hover') === activeHover) return;
      if (activePop && related.closest('.mk-match-popover.is-floating') === activePop) return;
    }
    if (ev.target.closest('.mk-match-hover') === activeHover ||
        ev.target.closest('.mk-match-popover.is-floating') === activePop) {
      scheduleClose();
    }
  });

  document.addEventListener('focusin', function (ev) {
    if (!ev.target || !ev.target.closest) return;
    const hoverEl = ev.target.closest('.mk-match-hover');
    if (hoverEl) openFor(hoverEl);
  });

  document.addEventListener('focusout', function (ev) {
    if (!ev.target || !ev.target.closest) return;
    const hoverEl = ev.target.closest('.mk-match-hover');
    if (hoverEl && hoverEl === activeHover) scheduleClose();
  });

  window.addEventListener('scroll', closeActive, true);
  window.addEventListener('resize', closeActive);
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') closeActive();
  });
})();
/* END MAKKEN MATCH POPOVER PORTAL FIX v3 */

/* BEGIN MAKKEN NEED LOGO & DEPT SINGLE v1 */
(function initNeedLogoAndDeptSingle() {
  // 1. Live logo preview inside sleek dropzone
  const logoWrap = document.querySelector('[data-mk-logo-field]');
  if (logoWrap) {
    const inp = logoWrap.querySelector('[data-mk-logo-input]');
    const prevWrap = logoWrap.querySelector('[data-mk-logo-preview]');
    const img = logoWrap.querySelector('[data-mk-logo-img]');
    const icon = logoWrap.querySelector('[data-mk-logo-icon]');
    const lbl = logoWrap.querySelector('[data-mk-logo-label]');
    const meta = logoWrap.querySelector('[data-mk-logo-meta]');
    if (inp) {
      inp.addEventListener('change', function () {
        const f = inp.files && inp.files[0];
        if (!f) return;
        if (lbl) lbl.textContent = f.name;
        if (meta) meta.textContent = (f.size / 1024 < 1024 ? Math.round(f.size / 1024) + ' كيلوبايت' : (f.size / (1024 * 1024)).toFixed(2) + ' ميجابايت');
        if (img && prevWrap) {
          const reader = new FileReader();
          reader.onload = function (ev) {
            img.src = ev.target.result;
            prevWrap.hidden = false;
            if (icon) icon.hidden = true;
          };
          reader.readAsDataURL(f);
        }
      });
    }
  }

  // 2. Single-select side-by-side cascading الإدارة المعنية
  const deptHost = document.querySelector('[data-mk-dept-single]');
  const treeEl = document.getElementById('mk-dept-tree');
  if (!deptHost || !treeEl) return;

  let nodes = [];
  try { nodes = JSON.parse(treeEl.textContent || '[]'); } catch (e) { return; }
  if (!nodes.length) return;

  const nativeSelect = deptHost.querySelector('select[name$="concerned_departments"]');
  const levelsWrap = deptHost.querySelector('[data-mk-dept-single-levels]');
  if (!nativeSelect || !levelsWrap) return;

  const byId = Object.create(null);
  const childrenByParent = Object.create(null);
  nodes.forEach(function (n) {
    const sid = String(n['id']);
    byId[sid] = n;
    const pid = (n['parent_id'] === null || n['parent_id'] === undefined) ? 'root' : String(n['parent_id']);
    if (!childrenByParent[pid]) childrenByParent[pid] = [];
    childrenByParent[pid].push(n);
  });

  const levelTitles = [
    'المستوى الأول (الرئيسي)',
    'المستوى الثاني',
    'المستوى الثالث',
    'المستوى الرابع',
    'المستوى الخامس'
  ];

  // Build initial path from currently selected value (single)
  let selectedPath = [];
  const initSelected = [...nativeSelect.options].find(function (o) { return o.selected && o.value; });
  if (initSelected && byId[String(initSelected.value)]) {
    let cur = byId[String(initSelected.value)];
    const rev = [];
    const seen = new Set();
    while (cur && !seen.has(String(cur['id']))) {
      seen.add(String(cur['id']));
      rev.push(String(cur['id']));
      cur = (cur['parent_id'] !== null && cur['parent_id'] !== undefined) ? byId[String(cur['parent_id'])] : null;
    }
    selectedPath = rev.reverse();
  }

  function syncNative() {
    const deepest = selectedPath.length ? selectedPath[selectedPath.length - 1] : '';
    [...nativeSelect.options].forEach(function (opt) {
      opt.selected = Boolean(deepest && String(opt.value) === deepest);
    });
  }

  function renderLevels() {
    levelsWrap.innerHTML = '';
    let parentKey = 'root';
    for (let depth = 0; depth <= selectedPath.length; depth++) {
      const kids = childrenByParent[parentKey] || [];
      if (!kids.length) break;

      const box = document.createElement('div');
      box.className = 'mk-dept-single-level';

      const lab = document.createElement('label');
      lab.textContent = levelTitles[depth] || ('المستوى ' + (depth + 1));
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', lab.textContent);

      const blank = document.createElement('option');
      blank.value = '';
      blank.textContent = '— اختر من القائمة —';
      sel.appendChild(blank);

      const currentVal = selectedPath[depth] || '';
      kids.forEach(function (item) {
        const opt = document.createElement('option');
        opt.value = String(item['id']);
        opt.textContent = item['name'];
        if (opt.value === currentVal) opt.selected = true;
        sel.appendChild(opt);
      });

      sel.addEventListener('change', function () {
        const val = sel.value;
        selectedPath = selectedPath.slice(0, depth);
        if (val) selectedPath.push(val);
        syncNative();
        renderLevels();
      });

      box.appendChild(lab);
      box.appendChild(sel);
      levelsWrap.appendChild(box);

      if (!currentVal) break;
      parentKey = currentVal;
    }
  }

  syncNative();
  renderLevels();
})();
/* END MAKKEN NEED LOGO & DEPT SINGLE v1 */

/* BEGIN MAKKEN FOLLOWUP EXISTING ATTACHMENTS v1 */
(function initFollowupExistingAttachments() {
  const dlg = document.getElementById('market-followup-dialog');
  if (!dlg) return;
  const box = dlg.querySelector('[data-followup-existing-files]');
  const list = dlg.querySelector('[data-followup-existing-list]');
  if (!box || !list) return;

  async function loadExisting(url) {
    box.hidden = true;
    list.innerHTML = '';
    if (!url) return;
    try {
      const res = await fetch(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      const data = await res.json();
      if (!res.ok || !data.ok) return;
      const atts = data.attachments || [];
      if (atts.length) {
        atts.forEach(function (att) {
          const a = document.createElement('a');
          a.className = 'mk-ag-file-pill';
          a.href = att.download_url;
          a.target = '_blank';
          a.rel = 'noopener';
          a.textContent = att.name;
          list.appendChild(a);
        });
        box.hidden = false;
      }
      const savedType = data.partnership && data.partnership.partnership_type;
      const agSel = dlg.querySelector('#id_agreement_type');
      if (savedType && agSel && !agSel.value) {
        agSel.value = String(savedType);
        agSel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } catch (_) {}
  }

  document.addEventListener('click', function (ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-followup-open]') : null;
    if (!btn) return;
    if (btn.dataset.operation !== 'reject' && btn.dataset.agreementUrl) {
      setTimeout(function () {
        const amtEl = dlg.querySelector('#id_amount');
        if (amtEl && amtEl.value && !amtEl.value.includes(',')) {
          const [ip, dp] = amtEl.value.trim().split('.');
          if (ip && /^\d+$/.test(ip)) amtEl.value = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dp !== undefined ? '.' + dp : '');
        }
      }, 0);
      loadExisting(btn.dataset.agreementUrl);
    } else {
      box.hidden = true;
      list.innerHTML = '';
    }
  }, true);
})();
/* END MAKKEN FOLLOWUP EXISTING ATTACHMENTS v1 */
