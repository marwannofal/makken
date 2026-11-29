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

  // Locate the profile card's large avatar circle (supports both redesigned and classic markup)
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

  // Build wrapper around avatar circle
  const wrap = document.createElement('div');
  wrap.className = 'mk-av-wrap';
  avatarEl.parentNode.insertBefore(wrap, avatarEl);
  wrap.appendChild(avatarEl);
  avatarEl.classList.add('mk-av-circle');

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/png,image/jpeg,image/webp';
  fileInput.className = 'mk-av-file-input';
  fileInput.setAttribute('aria-label', 'رفع صورة شخصية');

  const camBtn = document.createElement('button');
  camBtn.type = 'button';
  camBtn.className = 'mk-av-cam-btn';
  camBtn.title = 'تغيير الصورة الشخصية';
  camBtn.setAttribute('aria-label', 'تغيير الصورة الشخصية');
  camBtn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';

  const actions = document.createElement('div');
  actions.className = 'mk-av-actions';

  const uploadLink = document.createElement('button');
  uploadLink.type = 'button';
  uploadLink.className = 'mk-av-action-btn is-primary';
  uploadLink.textContent = currentUrl ? 'تغيير الصورة' : 'رفع صورة';

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'mk-av-action-btn is-danger';
  removeBtn.textContent = 'إزالة';
  removeBtn.hidden = !currentUrl;

  const statusEl = document.createElement('div');
  statusEl.className = 'mk-av-status';
  statusEl.setAttribute('role', 'status');
  statusEl.setAttribute('aria-live', 'polite');

  actions.append(uploadLink, removeBtn);
  wrap.append(camBtn, fileInput, actions, statusEl);

  function renderAvatars(url) {
    // Profile circle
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
    // Topbar Unified Capsule avatar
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
    uploadLink.textContent = url ? 'تغيير الصورة' : 'رفع صورة';
    removeBtn.hidden = !url;
  }

  if (currentUrl) renderAvatars(currentUrl);

  function setStatus(msg, isErr) {
    statusEl.textContent = msg || '';
    statusEl.classList.toggle('is-error', !!isErr);
    statusEl.classList.toggle('is-ok', !!msg && !isErr);
  }

  const openPicker = () => fileInput.click();
  camBtn.addEventListener('click', openPicker);
  uploadLink.addEventListener('click', openPicker);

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
    // Instant CSP-safe data: preview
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
