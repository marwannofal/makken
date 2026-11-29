/* Makken Profile & Password Page Interactions (CSP-safe) */
(function () {
  "use strict";

  var input = document.querySelector("[data-avatar-input]");
  var wrap = document.querySelector("[data-avatar-preview-wrap]");
  if (input && wrap) {
    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      if (!file) return;
      var url = URL.createObjectURL(file);
      var img = wrap.querySelector("[data-avatar-preview-img]");
      if (!img) {
        var initial = wrap.querySelector("[data-avatar-preview-initial]");
        if (initial) initial.remove();
        img = document.createElement("img");
        img.className = "mk-prof-avatar-img";
        img.setAttribute("data-avatar-preview-img", "");
        img.alt = "معاينة الصورة الشخصية";
        wrap.appendChild(img);
      }
      img.src = url;
    });
  }

  document.querySelectorAll("[data-pw-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var field = btn.parentElement && btn.parentElement.querySelector("input");
      if (!field) return;
      var show = field.type === "password";
      field.type = show ? "text" : "password";
      btn.setAttribute("aria-pressed", show ? "true" : "false");
      btn.setAttribute("aria-label", show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور");
    });
  });

  var errBox = document.querySelector("[data-profile-errors]");
  if (errBox) {
    errBox.focus();
  }
})();

/* === PROFILE PHOTO UPLOAD & LIVE TOPBAR SYNC === */
(function(){
  const root = document.querySelector('main');
  if (!root) return;
  const csrfInput = document.querySelector('input[name="csrfmiddlewaretoken"]');
  if (!csrfInput) return;

  const rawAvatarEl = root.querySelector('[data-profile-avatar], .pf-avatar, .profile-avatar, .profile-hero-avatar, .mk-profile-avatar');
  if (!rawAvatarEl) return;
  const parentStyle = rawAvatarEl.parentElement ? getComputedStyle(rawAvatarEl.parentElement) : null;
  const avatarEl = (parentStyle && parseFloat(parentStyle.borderTopLeftRadius) >= 20) ? rawAvatarEl.parentElement : rawAvatarEl;
  if (avatarEl.dataset.avatarMounted === '1') return;
  avatarEl.dataset.avatarMounted = '1';

  const topbarAvatar = document.querySelector('.uc-avatar, .account-chip-avatar');
  const existingTopImg = topbarAvatar?.querySelector('img');
  const initialText = (avatarEl.textContent || topbarAvatar?.textContent || '').trim().slice(0, 1) || 'م';
  let currentUrl = avatarEl.querySelector('img')?.getAttribute('src') || existingTopImg?.getAttribute('src') || '';

  avatarEl.classList.add('mk-av-circle');
  avatarEl.setAttribute('role', 'button');
  avatarEl.setAttribute('tabindex', '0');
  avatarEl.title = 'انقر لتغيير الصورة الشخصية';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/png,image/jpeg,image/webp';
  fileInput.className = 'mk-av-file-input';
  fileInput.setAttribute('aria-label', 'رفع صورة شخصية');

  const controls = document.createElement('div');
  controls.className = 'mk-av-controls';

  const actions = document.createElement('div');
  actions.className = 'mk-av-actions';

  const uploadBtn = document.createElement('button');
  uploadBtn.type = 'button';
  uploadBtn.className = 'mk-av-btn is-primary';
  uploadBtn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg><span></span>';
  const uploadLabel = uploadBtn.querySelector('span');

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'mk-av-btn is-danger';
  removeBtn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14"><path d="M3 6h18M9 6V4h6v2m-8 0 1 14h8l1-14"/></svg><span>إزالة الصورة</span>';

  const statusEl = document.createElement('div');
  statusEl.className = 'mk-av-status';
  statusEl.setAttribute('role', 'status');
  statusEl.setAttribute('aria-live', 'polite');

  actions.append(uploadBtn, removeBtn);
  controls.append(fileInput, actions, statusEl);

  // Mount controls cleanly right inside the sibling identity/meta block (under name + email)
  const headerRow = avatarEl.parentElement;
  const infoBlock = headerRow ? Array.from(headerRow.children).find(el => el !== avatarEl) : null;
  if (infoBlock) {
    infoBlock.appendChild(controls);
  } else {
    avatarEl.insertAdjacentElement('afterend', controls);
  }

  function renderAvatars(url) {
    avatarEl.textContent = '';
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      img.className = 'mk-av-img';
      avatarEl.appendChild(img);
    } else {
      avatarEl.textContent = initialText;
    }
    if (topbarAvatar) {
      const dot = topbarAvatar.querySelector('.uc-dot');
      topbarAvatar.textContent = '';
      if (url) {
        const tImg = document.createElement('img');
        tImg.src = url;
        tImg.alt = '';
        tImg.className = 'uc-avatar-img';
        topbarAvatar.appendChild(tImg);
      } else {
        topbarAvatar.appendChild(document.createTextNode(initialText));
      }
      if (dot) topbarAvatar.appendChild(dot);
    }
    uploadLabel.textContent = url ? 'تغيير الصورة' : 'رفع صورة شخصية';
    removeBtn.hidden = !url;
  }

  renderAvatars(currentUrl);

  function setStatus(msg, isErr) {
    statusEl.textContent = msg || '';
    statusEl.classList.toggle('is-error', !!isErr);
    statusEl.classList.toggle('is-ok', !!msg && !isErr);
  }

  const openPicker = () => fileInput.click();
  avatarEl.addEventListener('click', openPicker);
  avatarEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } });
  uploadBtn.addEventListener('click', openPicker);

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setStatus('يُسمح فقط بصور PNG أو JPG أو WEBP.', true);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatus('الحد الأقصى لحجم الصورة 5 ميجابايت.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') renderAvatars(reader.result); };
    reader.readAsDataURL(file);

    setStatus('جار حفظ الصورة…', false);
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const res = await fetch('/profile/avatar/', {
        method: 'POST',
        headers: { 'X-CSRFToken': csrfInput.value, 'X-Requested-With': 'XMLHttpRequest' },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        renderAvatars(currentUrl);
        setStatus(data.error || 'تعذّر حفظ الصورة.', true);
        return;
      }
      currentUrl = data.url ? (data.url + '?t=' + Date.now()) : '';
      renderAvatars(currentUrl);
      setStatus('تم تحديث الصورة الشخصية بنجاح.', false);
    } catch {
      renderAvatars(currentUrl);
      setStatus('تعذّر الاتصال بالخادم.', true);
    }
  });

  removeBtn.addEventListener('click', async () => {
    setStatus('جار إزالة الصورة…', false);
    const fd = new FormData();
    fd.append('remove', '1');
    try {
      const res = await fetch('/profile/avatar/', {
        method: 'POST',
        headers: { 'X-CSRFToken': csrfInput.value, 'X-Requested-With': 'XMLHttpRequest' },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatus(data.error || 'تعذّر إزالة الصورة.', true);
        return;
      }
      currentUrl = '';
      renderAvatars('');
      setStatus('تمت إزالة الصورة الشخصية.', false);
    } catch {
      setStatus('تعذّر الاتصال بالخادم.', true);
    }
  });
})();
