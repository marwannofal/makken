(function initMarketAgreementPopup() {
  const dialog = document.getElementById('market-agreement-edit-dialog');
  if (!dialog) return;
  const form = dialog.querySelector('[data-ag-form]');
  const bodyWrap = dialog.querySelector('[data-ag-body]');
  const loadingEl = dialog.querySelector('[data-ag-loading]');
  const errEl = dialog.querySelector('[data-ag-error]');
  const partnerNameEl = dialog.querySelector('[data-ag-partner-name]');
  const submitBtn = dialog.querySelector('[data-ag-submit]');
  const filesInput = dialog.querySelector('[data-ag-files-input]');
  const filesLabel = dialog.querySelector('[data-ag-files-label]');
  const existingFilesWrap = dialog.querySelector('[data-ag-existing-files]');
  const teamsList = dialog.querySelector('[data-ag-teams-list]');
  const teamsJsonInput = dialog.querySelector('[data-ag-teams-json]');
  const expiryBox = dialog.querySelector('[data-ag-expiry]');
  const numBadge = dialog.querySelector('[data-ag-number-badge]');
  const numText = dialog.querySelector('[data-ag-number]');

  let currentUrl = '';
  let teamRoles = [];

  function closeDialog() {
    if (dialog.open) dialog.close();
  }

  dialog.querySelectorAll('[data-ag-close]').forEach(function (btn) {
    btn.addEventListener('click', closeDialog);
  });

  function setOptions(sel, items, valueKey, labelKey, placeholder, selectedVal) {
    if (!sel) return;
    sel.innerHTML = '';
    const blank = document.createElement('option');
    blank.value = '';
    blank.textContent = placeholder;
    sel.appendChild(blank);
    (items || []).forEach(function (item) {
      const opt = document.createElement('option');
      opt.value = String(item[valueKey]);
      opt.textContent = item[labelKey];
      if (String(selectedVal || '') === opt.value) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function recalcExpiry() {
    const starts = (form.querySelector('[data-ag-field="starts_on"]')?.value || '').trim();
    const months = parseInt(form.querySelector('[data-ag-field="duration_months"]')?.value || '', 10);
    if (!starts || !months || months < 1) {
      if (expiryBox) expiryBox.textContent = 'يُحسب تلقائيًا';
      return;
    }
    const parts = starts.split('-').map(Number);
    if (parts.length !== 3) return;
    const d = new Date(parts[0], parts[1] - 1 + months, parts[2]);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    if (expiryBox) expiryBox.textContent = dd + '/' + mm + '/' + yyyy;
  }

  form.querySelector('[data-ag-field="starts_on"]')?.addEventListener('change', recalcExpiry);
  form.querySelector('[data-ag-field="duration_months"]')?.addEventListener('input', recalcExpiry);

  if (filesInput) {
    filesInput.addEventListener('change', function () {
      const cnt = filesInput.files ? filesInput.files.length : 0;
      if (filesLabel) {
        filesLabel.textContent = cnt ? ('تم اختيار ' + cnt + ' ملف(ات) للرفع') : 'اختيار المرفقات أو إضافة المزيد';
      }
    });
  }

  function addTeamRow(data) {
    const row = document.createElement('div');
    row.className = 'mk-ag-team-row';
    const side = (data && data.side) || 'institution';

    const sideSel = document.createElement('select');
    sideSel.setAttribute('data-t-side', '');
    [{v: 'institution', l: 'المؤسسة'}, {v: 'partner', l: 'الجهة'}].forEach(function (o) {
      const opt = document.createElement('option');
      opt.value = o.v; opt.textContent = o.l;
      if (o.v === side) opt.selected = true;
      sideSel.appendChild(opt);
    });

    const nameIn = document.createElement('input');
    nameIn.type = 'text'; nameIn.placeholder = 'الاسم الكامل'; nameIn.value = (data && data.name) || ''; nameIn.setAttribute('data-t-name', '');

    const phoneIn = document.createElement('input');
    phoneIn.type = 'text'; phoneIn.dir = 'ltr'; phoneIn.placeholder = 'الهاتف'; phoneIn.value = (data && data.phone) || ''; phoneIn.setAttribute('data-t-phone', '');

    const emailIn = document.createElement('input');
    emailIn.type = 'email'; emailIn.dir = 'ltr'; emailIn.placeholder = 'البريد الإلكتروني'; emailIn.value = (data && data.email) || ''; emailIn.setAttribute('data-t-email', '');

    const orgIn = document.createElement('input');
    orgIn.type = 'text'; orgIn.placeholder = 'الإدارة / الجهة'; orgIn.value = (data && data.organization) || ''; orgIn.setAttribute('data-t-org', '');

    const roleSel = document.createElement('select');
    roleSel.setAttribute('data-t-role', '');
    (teamRoles.length ? teamRoles : [{value: 'representative', label: 'ممثل'}, {value: 'lead', label: 'رئيس'}, {value: 'contact', label: 'ضابط اتصال'}]).forEach(function (r) {
      const opt = document.createElement('option');
      opt.value = r.value; opt.textContent = r.label;
      if (data && data.role === r.value) opt.selected = true;
      roleSel.appendChild(opt);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'button button-secondary';
    delBtn.textContent = 'حذف';
    delBtn.addEventListener('click', function () { row.remove(); });

    row.append(sideSel, nameIn, phoneIn, emailIn, orgIn, roleSel, delBtn);
    teamsList.appendChild(row);
  }

  dialog.querySelectorAll('[data-ag-add-team]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      addTeamRow({ side: btn.dataset.agAddTeam });
    });
  });

  function collectTeams() {
    const out = [];
    teamsList.querySelectorAll('.mk-ag-team-row').forEach(function (row) {
      const name = (row.querySelector('[data-t-name]')?.value || '').trim();
      if (!name) return;
      out.push({
        side: row.querySelector('[data-t-side]')?.value || 'institution',
        name: name,
        phone: (row.querySelector('[data-t-phone]')?.value || '').trim(),
        email: (row.querySelector('[data-t-email]')?.value || '').trim(),
        organization: (row.querySelector('[data-t-org]')?.value || '').trim(),
        role: row.querySelector('[data-t-role]')?.value || 'representative',
      });
    });
    return out;
  }

  function clearErrors() {
    if (errEl) errEl.textContent = '';
    dialog.querySelectorAll('[data-ag-err]').forEach(function (el) { el.textContent = ''; });
  }

  async function openFor(url, partnerName) {
    currentUrl = url;
    clearErrors();
    form.reset();
    if (filesLabel) filesLabel.textContent = 'اختيار المرفقات أو إضافة المزيد';
    if (partnerNameEl) partnerNameEl.textContent = partnerName || '';
    if (existingFilesWrap) existingFilesWrap.innerHTML = '';
    if (teamsList) teamsList.innerHTML = '';
    if (loadingEl) loadingEl.hidden = false;
    if (bodyWrap) bodyWrap.hidden = true;
    if (!dialog.open) dialog.showModal();

    try {
      const res = await fetch(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'تعذّر تحميل بيانات الاتفاقية.');

      const p = data.partnership || {};
      const cat = data.catalogs || {};
      teamRoles = cat.team_roles || [];

      if (numBadge && numText) {
        if (p.agreement_number) {
          numText.textContent = p.agreement_number;
          numBadge.hidden = false;
        } else {
          numBadge.hidden = true;
        }
      }

      setOptions(form.querySelector('[data-ag-field="partnership_type"]'), cat.partnership_types, 'id', 'name', 'اختر نوع الشراكة', p.partnership_type);
      setOptions(form.querySelector('[data-ag-field="renewal_rule"]'), cat.renewal_rules, 'value', 'label', 'اختر نوع التجديد', p.renewal_rule);
      setOptions(form.querySelector('[data-ag-field="partnership_status"]'), cat.partnership_statuses, 'id', 'name', 'اختر حالة الشراكة', p.partnership_status);
      setOptions(form.querySelector('[data-ag-field="signing_region"]'), cat.signing_regions, 'id', 'name', 'اختر منطقة التوقيع', p.signing_region);
      setOptions(form.querySelector('[data-ag-field="agreement_classification"]'), cat.agreement_classifications, 'id', 'name', 'اختر تصنيف الاتفاقية', p.agreement_classification);

      [
        'signed_on', 'starts_on', 'duration_months', 'signing_city', 'headquarters_city',
        'institution_signatory', 'institution_signatory_title', 'institution_rep_name',
        'institution_rep_email', 'institution_rep_phone',
        'partner_signatory', 'partner_signatory_title', 'partner_rep_email', 'partner_rep_phone'
      ].forEach(function (key) {
        const el = form.querySelector('[data-ag-field="' + key + '"]');
        if (el) el.value = p[key] !== undefined && p[key] !== null ? String(p[key]) : '';
      });

      if (p.calculated_expiry && expiryBox) {
        expiryBox.textContent = p.calculated_expiry;
      } else {
        recalcExpiry();
      }

      if (existingFilesWrap) {
        existingFilesWrap.innerHTML = '';
        (data.attachments || []).forEach(function (att) {
          const a = document.createElement('a');
          a.className = 'mk-ag-file-pill';
          a.href = att.download_url;
          a.target = '_blank';
          a.rel = 'noopener';
          a.textContent = att.name;
          existingFilesWrap.appendChild(a);
        });
      }

      (data.teams || []).forEach(function (row) { addTeamRow(row); });
    } catch (e) {
      if (errEl) errEl.textContent = e.message || 'تعذّر تحميل بيانات الاتفاقية.';
    } finally {
      if (loadingEl) loadingEl.hidden = true;
      if (bodyWrap) bodyWrap.hidden = false;
    }
  }

  document.addEventListener('click', function (ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-agreement-open]') : null;
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (window.MakkenRowActionsMenu && window.MakkenRowActionsMenu.closeOpenMenu) {
      window.MakkenRowActionsMenu.closeOpenMenu(false);
    }
    openFor(btn.dataset.agreementUrl, btn.dataset.partnershipName);
  }, true);

  form.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    clearErrors();
    if (teamsJsonInput) teamsJsonInput.value = JSON.stringify(collectTeams());

    const origText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'جار الحفظ…';
    }
    try {
      const fd = new FormData(form);
      const res = await fetch(currentUrl, {
        method: 'POST',
        body: fd,
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (errEl) errEl.textContent = data.error || 'تعذّر حفظ بيانات الاتفاقية.';
        if (data.errors) {
          Object.entries(data.errors).forEach(function ([k, v]) {
            const box = dialog.querySelector('[data-ag-err="' + k + '"]');
            if (box) box.textContent = v;
          });
        }
        return;
      }
      closeDialog();
      window.location.reload();
    } catch (e) {
      if (errEl) errEl.textContent = 'حدث خطأ في الاتصال. حاول مرة أخرى.';
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origText;
      }
    }
  });
})();
