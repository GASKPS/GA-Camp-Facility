(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { icon, escape: e, showToast, formError, openDialog, closeDialog } = window.PortalUI;
  const repo = window.EmployeeStore, A = window.Akses;
  const lower = value => String(value || '').toLocaleLowerCase('id-ID');
  const initials = nama => nama.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(word => [...word][0]).join('').toLocaleUpperCase('id-ID');
  const avatar = (person, zoom = false) => {
    const image = `<span class="employee-avatar" aria-hidden="true">${person.foto ? `<img src="${e(person.foto)}" alt="" loading="lazy">` : e(initials(person.nama))}</span>`;
    return zoom && person.foto ? `<button class="employee-photo-zoom" type="button" data-employee-action="photo" data-employee-id="${e(person.id)}" aria-label="Perbesar foto ${e(person.nama)}" aria-haspopup="dialog">${image}</button>` : image;
  };
  const status = person => `<span class="employee-status" data-active="${person.aktif}">${person.aktif ? 'Aktif' : 'Nonaktif'}</span>`;
  const jobKey = name => lower(name).trim().normalize('NFC');
  const employeeName = person => `<button class="employee-name-button" type="button" data-employee-action="detail" data-employee-id="${e(person.id)}" aria-haspopup="dialog" aria-controls="employee-detail-dialog">${e(person.nama)}</button>`;
  const detailDialog = $('employee-detail-dialog');
  const detailTabs = [...$('employee-detail-tabs').querySelectorAll('[role="tab"]')];
  const detailPanel = tab => $('employee-detail-' + tab + '-panel');
  function accessKey() {
    const p = A.profile;
    return p ? JSON.stringify([p.id, p.peran, p.office_id, p.aktif, p.akses_portal, A.preview]) : '';
  }
  let employees = [], photo = '', photoBlob=null, photoObjectUrl='', photoEdited=false, photoVersion = 0, editingEmployee = null, listRequest=0;
  let directoryAccess = accessKey(), detail = null;
  function updateJobFilter(jobs) {
    const select = $('employee-job-filter'), previous = select.value, options = new Map();
    for (const name of [...jobs.map(job => job.nama), ...employees.map(person => person.jabatan)]) {
      const key = jobKey(name);
      if (key && !options.has(key)) options.set(key, name.trim());
    }
    select.replaceChildren(new Option('Semua jabatan', ''), ...[...options].map(([key, name]) => new Option(name, key)));
    select.value = options.has(previous) ? previous : '';
  }
  function render() {
    const view = window.PreferensiPortal.value;
    document.querySelectorAll('[data-employee-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.employeeView === view)));
    const q = lower($('employee-search').value.trim());
    const active = $('employee-active-filter').value === 'aktif';
    const job = $('employee-job-filter').value;
    const results = employees.filter(person => person.aktif === active && (!job || jobKey(person.jabatan) === job) &&
      (!q || lower([person.nama, person.nik, person.jabatan].join(' ')).includes(q)));
    $('employee-result-count').textContent = `${new Intl.NumberFormat('id-ID').format(results.length)} karyawan`;
    const host = $('employee-results');
    if (!results.length) {
      const filtered = q || job || !active;
      host.innerHTML = `<div class="empty-state"><span class="empty-symbol">${icon('users')}</span><h2>${filtered ? 'Karyawan tidak ditemukan' : 'Belum ada karyawan aktif'}</h2>${filtered ? '<p>Coba kata kunci atau filter lain.</p><button class="button button-secondary" type="button" data-employee-action="reset">Reset filter</button>' : ''}</div>`;
      return;
    }
    if (view === 'daftar') {
      host.innerHTML = `<div class="employee-list"><div class="employee-list-head" aria-hidden="true"><span>Nama karyawan</span><span>NIK</span><span>Jabatan</span><span>Status</span></div><ul aria-label="Daftar karyawan">${results.map(person => `<li class="employee-list-row"><div class="employee-list-person">${avatar(person, true)}${employeeName(person)}</div><span class="employee-list-nik"><span class="employee-list-nik-label">NIK </span>${e(person.nik)}</span><span class="employee-list-job">${e(person.jabatan || '—')}</span><span class="employee-list-status">${status(person)}</span></li>`).join('')}</ul></div>`;
      return;
    }
    host.innerHTML = `<ul class="employee-grid" aria-label="Daftar karyawan">${results.map(person => `<li class="employee-card"><div class="employee-card-head">${avatar(person, true)}<div><h2>${employeeName(person)}</h2><span class="employee-nik">NIK ${e(person.nik)}</span></div></div><dl><dt>Jabatan</dt><dd>${e(person.jabatan || '—')}</dd><dt>Golongan</dt><dd>${e(person.golongan || '—')}</dd><dt>No. HP</dt><dd>${e(person.noHp || '—')}</dd><dt>Kamar mess</dt><dd>${e(person.kamarMess || '—')}</dd></dl></li>`).join('')}</ul>`;
  }
  async function refresh() {
    if (location.hash !== '#karyawan') return;
    const seq = ++listRequest;
    await A.ready;
    if (!A.profile || seq !== listRequest || location.hash !== '#karyawan') return;
    const access = accessKey();
    const jobs = Promise.resolve().then(() => window.JabatanStore?.list?.()).catch(() => []);
    const [people, master] = await Promise.all([repo.list({ photos: true }), jobs, window.PreferensiPortal.load()]);
    if (seq !== listRequest || access !== accessKey() || location.hash !== '#karyawan') return;
    employees = people;
    updateJobFilter(master || []);
    render();
  }
  const detailCurrent = state => detail === state && detailDialog.open && state.access === accessKey() && location.hash === '#karyawan';
  function setDetailFeedback(message, action = '') {
    const host = $('employee-detail-feedback');
    host.replaceChildren();
    if (!message) return;
    const text = document.createElement('p');
    text.className = 'employee-detail-message';
    text.textContent = message;
    host.append(text);
    if (action) host.insertAdjacentHTML('beforeend', `<button class="button button-secondary" type="button" data-employee-action="${action}">Coba lagi</button>`);
  }
  function clearEmployeeDetail() {
    $('employee-detail-title').textContent = 'Detail karyawan';
    for (const id of ['employee-detail-avatar', 'employee-detail-meta']) {
      $(id).replaceChildren();
      $(id).hidden = true;
    }
    $('employee-detail-tabs').hidden = true;
    for (const button of detailTabs) {
      const panel = $(button.getAttribute('aria-controls'));
      panel.replaceChildren();
      panel.hidden = true;
    }
    $('employee-detail-edit').hidden = true;
    $('delete-employee-slot')?.replaceChildren();
    setDetailFeedback('');
  }
  function selectDetailTab(name) {
    if (!detail?.person || !detailCurrent(detail)) return;
    const canViewHistory = !!window.AbsensiUI?.canViewHistory?.();
    $('employee-detail-absensi-tab').hidden = !canViewHistory;
    if (!canViewHistory) {
      detailPanel('absensi').replaceChildren();
      detail.historyMounted = false;
      if (name === 'absensi') name = 'profile';
    }
    detail.tab = name;
    for (const button of detailTabs) {
      const selected = button.dataset.employeeDetailTab === name;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      $(button.getAttribute('aria-controls')).hidden = !selected;
    }
    if (name === 'devices' && detail.assets === 'idle') loadEmployeeAssets(detail);
    if (name === 'absensi' && !detail.historyMounted) {
      window.AbsensiUI.mountHistory(detailPanel('absensi'), detail.person, { expanded: true });
      detail.historyMounted = true;
    }
  }
  async function loadEmployeeAssets(state) {
    if (!detailCurrent(state) || state.assets === 'loading') return;
    const request = ++state.assetRequest, panel = detailPanel('devices');
    state.assets = 'loading';
    panel.innerHTML = '<p class="employee-detail-message" role="status">Memuat perangkat…</p>';
    try {
      const assets = await window.DeviceStore.heldAssets(state.id);
      if (!detailCurrent(state) || request !== state.assetRequest) return;
      state.assets = 'ready';
      panel.innerHTML = assets.length ? `<table class="employee-asset-table"><caption class="sr-only">Perangkat yang dipegang</caption><thead><tr><th scope="col">Jenis perangkat</th><th scope="col">Nomor seri</th></tr></thead><tbody>${assets.map(asset => `<tr><td>${e(asset.jenis)}</td><td>${e(asset.nomor)}</td></tr>`).join('')}</tbody></table>` : '<p class="employee-detail-message">Belum ada perangkat yang dipegang.</p>';
    } catch (error) {
      if (!detailCurrent(state) || request !== state.assetRequest) return;
      state.assets = 'error';
      panel.innerHTML = `<p class="employee-detail-message" role="alert">${e(error.message)}</p><button class="button button-secondary" type="button" data-employee-action="retry-assets">Coba lagi</button>`;
    }
  }
  function renderEmployeeDetail(person) {
    const fields = [['Golongan', person.golongan], ['No. HP', person.noHp], ['Kamar mess', person.kamarMess],
      ['Tanggal efektif kerja', person.tanggalEfektifKerja ? window.PortalUI.dateText(person.tanggalEfektifKerja) : 'Belum diisi']];
    $('employee-detail-title').textContent = person.nama;
    $('employee-detail-avatar').innerHTML = avatar(person, true);
    $('employee-detail-avatar').hidden = false;
    $('employee-detail-meta').innerHTML = `<span>${e(person.jabatan || '—')}</span><span class="employee-nik">NIK ${e(person.nik)}</span>${status(person)}`;
    $('employee-detail-meta').hidden = false;
    detailPanel('profile').innerHTML = `<dl class="employee-profile-fields">${fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${e(value || '—')}</dd></div>`).join('')}</dl>`;
    $('employee-detail-edit').hidden = !A.superAdmin() || !person.aktif;
    window.DataAdmin?.employeeButton(person);
  }
  async function showEmployee(id, tab = 'profile') {
    if (!id || !A.profile || location.hash !== '#karyawan') return;
    const state = { id, access: accessKey(), person: null, tab, assets: 'idle', assetRequest: 0, historyMounted: false };
    detail = state;
    clearEmployeeDetail();
    setDetailFeedback('Memuat data karyawan…');
    openDialog('employee-detail-dialog');
    try {
      const person = await repo.get(id);
      if (!detailCurrent(state)) return;
      state.person = person;
      renderEmployeeDetail(person);
      setDetailFeedback('');
      $('employee-detail-tabs').hidden = false;
      selectDetailTab(tab);
    } catch (error) {
      if (detailCurrent(state)) setDetailFeedback(error.message, 'retry-detail');
    }
  }
  detailDialog.addEventListener('close', () => {
    if (detailDialog.open) return;
    detail = null;
    clearEmployeeDetail();
  });
  $('employee-detail-tabs').addEventListener('click', event => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) selectDetailTab(tab.dataset.employeeDetailTab);
  });
  $('employee-detail-tabs').addEventListener('keydown', event => {
    const tabs = detailTabs.filter(button => !button.hidden), index = tabs.indexOf(event.target);
    if (index < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) :
      tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    event.preventDefault();
    selectDetailTab(next.dataset.employeeDetailTab);
    next.focus();
  });
  $('employee-detail-edit').addEventListener('click', async () => {
    const button = $('employee-detail-edit');
    if (!detail?.person?.aktif || !detailCurrent(detail) || !A.superAdmin() || button.disabled) return;
    button.disabled = true;
    try { await editEmployee(detail.id); } catch (error) { showToast(error.message); }
    finally { button.disabled = false; }
  });
  function refreshDetail() { if (detail && detailDialog.open) showEmployee(detail.id, detail.tab); }
  document.addEventListener('devices:changed', () => {
    if (!detail?.person || !detailCurrent(detail)) return;
    detail.assetRequest++;
    detail.assets = 'idle';
    if (detail.tab === 'devices') loadEmployeeAssets(detail);
  });
  document.addEventListener('data:muat-ulang', refreshDetail);
  function renderPhoto() {
    $('employee-photo-preview').innerHTML = photo ? `<img src="${e(photo)}" alt="">` : e(initials($('employee-name').value)) || icon('user');
    $('employee-photo-remove').hidden = !photo;
  }
  function clearPhoto() {
    photoVersion += 1;if(photoObjectUrl)URL.revokeObjectURL(photoObjectUrl);photoObjectUrl='';photoBlob=null;photoEdited=true;photo = ''; $('employee-photo').value = '';
    $('employee-photo-status').textContent = ''; $('employee-save').disabled = false; renderPhoto();
  }
  async function fillJobs(selected) {
    const current = selected ?? $('employee-job').value;
    const jobs = await window.JabatanStore.list();
    $('employee-job').innerHTML = '<option value="">' + (jobs.length ? 'Pilih jabatan' : 'Tambahkan jabatan terlebih dahulu') + '</option>' + jobs.map(job => `<option value="${e(job.id)}">${e(job.nama)}</option>`).join('');
    $('employee-job').value = jobs.some(job => job.id === current) ? current : '';
  }
  async function newEmployee() {
    if (!window.Akses.superAdmin()) return;
    editingEmployee = null;
    $('employee-form').reset(); clearPhoto(); formError('employee-form-error', '');
    $('employee-effective').readOnly=false;$('employee-effective').max=window.TrackingDomain.today();
    await fillJobs('');
    $('employee-form-kicker').textContent = 'KARYAWAN BARU'; $('employee-form-title').textContent = 'Tambah karyawan'; $('employee-save').textContent = 'Simpan Karyawan';
    openDialog('employee-dialog'); $('employee-nik').focus();
  }
  async function editEmployee(id) {
    if (!window.Akses.superAdmin()) return;
    const employee = await repo.get(id);
    $('employee-form').reset(); clearPhoto(); formError('employee-form-error', '');
    editingEmployee = { id, revision: employee.revision, oldPhotoPath:employee.fotoPath };photoEdited=false;
    await fillJobs(employee.jabatanId);
    ['nik','nama','golongan','noHp','kamarMess','tanggalEfektifKerja'].forEach(field => { $('employee-form').elements.namedItem(field).value = employee[field] || ''; });
    $('employee-effective').readOnly=false;$('employee-effective').max=window.TrackingDomain.today();
    photo = employee.foto || ''; renderPhoto();
    $('employee-form-kicker').textContent = 'DATA KARYAWAN'; $('employee-form-title').textContent = 'Edit karyawan'; $('employee-save').textContent = 'Simpan Perubahan';
    openDialog('employee-dialog'); $('employee-name').focus();
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-employee-action]'), action = button?.dataset.employeeAction;
    if (action === 'new') newEmployee().catch(error => showToast(error.message));
    if (action === 'photo') showPhoto(button.dataset.employeeId).catch(error => showToast(error.message));
    if (action === 'detail') showEmployee(button.dataset.employeeId);
    if (action === 'retry-detail' && detail) showEmployee(detail.id, detail.tab);
    if (action === 'retry-assets' && detail) loadEmployeeAssets(detail);
    if (action === 'reset') {
      $('employee-search').value = '';
      $('employee-active-filter').value = 'aktif';
      $('employee-job-filter').value = '';
      render();
      $('employee-search').focus();
    }
    if (event.target.closest('[data-open-employees]')) document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  });
  $('employee-search').addEventListener('input', render);
  document.querySelectorAll('[data-employee-view]').forEach(button=>button.addEventListener('click',async()=>{const buttons=[...document.querySelectorAll('[data-employee-view]')];if(button.disabled||button.dataset.employeeView===window.PreferensiPortal.value)return;buttons.forEach(b=>b.disabled=true);try{await window.PreferensiPortal.save(button.dataset.employeeView);render();}catch(error){showToast('Pilihan tampilan belum tersimpan. '+error.message);}finally{buttons.forEach(b=>b.disabled=false);}}));
  $('employee-active-filter').addEventListener('change',render);
  $('employee-job-filter').addEventListener('change',render);
  $('employee-name').addEventListener('input', renderPhoto);
  $('employee-photo-remove').addEventListener('click', clearPhoto);
  $('employee-dialog').addEventListener('close', clearPhoto);
  $('employee-photo').addEventListener('change',async event=>{
    const file=event.target.files[0],version=++photoVersion;if(!file)return;formError('employee-form-error','');$('employee-save').disabled=true;$('employee-photo-status').textContent='Mengompres foto…';
    try{const blob=await window.FotoKaryawan.prepare(file);if(version!==photoVersion)return;if(photoObjectUrl)URL.revokeObjectURL(photoObjectUrl);photoBlob=blob;photoEdited=true;photoObjectUrl=URL.createObjectURL(blob);photo=photoObjectUrl;renderPhoto();$('employee-photo-status').textContent='Siap diunggah · '+Math.ceil(blob.size/1024)+' KB. Foto asli di perangkat Anda tetap sama.';}
    catch(error){if(version===photoVersion){event.target.value='';formError('employee-form-error',error.message);$('employee-photo-status').textContent='';}}
    finally{if(version===photoVersion)$('employee-save').disabled=false;}
  });
  $('employee-form').addEventListener('submit', async event => {
    event.preventDefault(); const form = event.currentTarget, button = $('employee-save');
    if (!window.Akses.superAdmin() || !form.reportValidity() || button.disabled) return;
    button.disabled = true;
    try {
      const editing = editingEmployee, data = { ...Object.fromEntries(new FormData(form)), photoEdited, photoBlob, oldPhotoPath:editingEmployee?.oldPhotoPath||'' };
      const employee = editing ? await repo.update(editing.id, { ...data, expectedRevision: editing.revision }) : await repo.create(data);
      window.FormGuard?.clean($('employee-form')); closeDialog('employee-dialog'); $('employee-search').value = ''; await refresh();
      document.dispatchEvent(new CustomEvent('employees:changed'));
      if (editing && detail?.id === employee.id) refreshDetail();
      showToast(editing ? 'Data karyawan diperbarui.' : `${employee.nama} ditambahkan. Namanya sudah tersedia untuk dipilih.`);
    } catch (error) { formError('employee-form-error', error.message); }
    finally { button.disabled = false; }
  });

  async function showPhoto(id) {
    const access = accessKey();
    const person = await repo.get(id);
    if (access !== accessKey() || location.hash !== '#karyawan' || !person.foto) return;
    $('employee-photo-large-title').textContent = person.nama;
    $('employee-photo-large').src = person.foto;
    $('employee-photo-large').alt = 'Foto ' + person.nama;
    openDialog('employee-photo-dialog');
  }
  $('employee-photo-dialog').addEventListener('close', () => $('employee-photo-large').removeAttribute('src'));
  document.addEventListener('jabatan:berubah', async event => {
    if ($('employee-dialog').open) {
      try { await fillJobs($('employee-job').value || event.detail?.id); } catch (error) { formError('employee-form-error', error.message); }
    }
    refresh().catch(error => showToast(error.message)); refreshDetail();
  });

  // A single searchable, keyboard-accessible picker shared by both device forms.
  function createPicker(prefix, label, { allowAdmin = true, allowExistingInactive = false } = {}) {
    const host = $(prefix + '-picker');
    host.innerHTML = `<label for="${prefix}-choice">${e(label)} <span class="required">*</span></label><div class="employee-picker"><div class="employee-picker-input">${icon('search')}<input id="${prefix}-choice" type="text" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded="false" aria-controls="${prefix}-list" aria-describedby="${prefix}-help ${prefix}-detail" autocomplete="off" spellcheck="false" required placeholder="Cari dan pilih nama karyawan…"><button class="icon-button employee-picker-clear" id="${prefix}-clear" type="button" aria-label="Kosongkan pilihan ${e(label.toLowerCase())}" hidden>${icon('close')}</button></div><div class="employee-picker-results" id="${prefix}-results" hidden><ul class="employee-picker-list" role="listbox" id="${prefix}-list" aria-label="${e(label)}"></ul><p class="employee-picker-message" id="${prefix}-message" role="status" hidden></p></div><div class="employee-picker-detail" id="${prefix}-detail" aria-live="polite" hidden></div><p class="employee-picker-help" id="${prefix}-help">Belum terdaftar? Hubungi Super Admin untuk menambah <a href="#karyawan" data-open-employees>Data Karyawan</a>.</p></div>`;
    const input = $(prefix + '-choice'), list = $(prefix + '-list'), panel = $(prefix + '-results');
    let options = [], visible = [], selected = '', active = -1;
    const optionName = person => person.kind === 'admin' ? 'Admin/Gudang' : person.nama;
    const metadata = person => person.kind === 'admin' ? 'Perangkat disimpan di admin atau gudang' : `NIK ${person.nik} · ${person.jabatan}`;
    function close() { panel.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
    function markActive(index) {
      active = index;
      [...list.children].forEach((row, i) => row.classList.toggle('is-active', i === active));
      if (active < 0) { input.removeAttribute('aria-activedescendant'); return; }
      input.setAttribute('aria-activedescendant', `${prefix}-option-${active}`);
      list.children[active]?.scrollIntoView({ block: 'nearest' });
    }
    function displayOptions() {
      const q = selected ? '' : lower(input.value.trim());
      visible = options.filter(person => !q || lower(`${optionName(person)} ${metadata(person)}`).includes(q));
      list.innerHTML = visible.map((person, index) => `<li class="employee-picker-option" id="${prefix}-option-${index}" role="option" aria-selected="${person.id === selected}" data-person-index="${index}">${person.kind === 'admin' ? `<span class="employee-avatar" aria-hidden="true">${icon('building')}</span>` : avatar(person)}<div><strong>${e(optionName(person))}</strong><small>${e(metadata(person))}</small></div></li>`).join('');
      $(prefix + '-message').hidden = visible.length > 0;
      $(prefix + '-message').textContent = options.length ? 'Tidak ada pilihan yang cocok.' : 'Belum ada karyawan yang bisa dipilih. Tambahkan melalui Data Karyawan.';
      panel.hidden = false; input.setAttribute('aria-expanded', 'true'); markActive(-1);
    }
    function select(id) {
      const person = options.find(p => p.id === id);
      selected = person ? person.id : ''; input.value = person ? optionName(person) : '';
      input.setCustomValidity(selected ? '' : 'Cari nama lalu pilih salah satu hasil dari daftar.');
      $(prefix + '-clear').hidden = !selected;
      const detail = $(prefix + '-detail'); detail.hidden = !person;
      detail.innerHTML = person ? `${icon('user')}<div><strong>${e(optionName(person))}</strong><span>${e(metadata(person))}</span></div>` : '';
      close();
      host.dispatchEvent(new CustomEvent('karyawan:dipilih',{bubbles:true,detail:{id:selected}}));
    }
    input.addEventListener('focus', displayOptions);
    input.addEventListener('click', () => { if (panel.hidden) displayOptions(); });
    input.addEventListener('input', () => {
      selected = ''; $(prefix + '-detail').hidden = true; $(prefix + '-clear').hidden = !input.value;
      input.setCustomValidity('Cari nama lalu pilih salah satu hasil dari daftar.'); displayOptions();
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); event.stopPropagation(); close(); return; }
      if (event.key === 'Tab') { close(); return; }
      if (['ArrowDown','ArrowUp'].includes(event.key)) {
        event.preventDefault(); if (panel.hidden) displayOptions();
        if (visible.length) markActive(active < 0 ? (event.key === 'ArrowDown' ? 0 : visible.length - 1) : (active + (event.key === 'ArrowDown' ? 1 : -1) + visible.length) % visible.length);
      } else if (event.key === 'Enter' && !panel.hidden) {
        event.preventDefault(); if (active >= 0) select(visible[active].id);
        else if (visible.length === 1) select(visible[0].id);
      }
    });
    input.addEventListener('blur', () => close());
    list.addEventListener('pointerdown', event => { if (event.target.closest('[data-person-index]')) event.preventDefault(); });
    list.addEventListener('click', event => {
      const row = event.target.closest('[data-person-index]'); if (!row) return;
      select(visible[Number(row.dataset.personIndex)].id); input.focus(); close();
    });
    $(prefix + '-clear').addEventListener('click', () => { select(''); input.focus(); displayOptions(); });
    host.closest('dialog')?.addEventListener('close', close);
    return Object.freeze({
      async load(value = '', exclude = null) {
        const people = await repo.list();
        options = [...(allowAdmin ? [{ id: 'admin', kind: 'admin' }] : []), ...people.filter(person=>person.aktif||(allowExistingInactive&&person.id===value)).map(person => ({ ...person, kind: 'employee' }))].filter(person => !exclude || !(person.kind === exclude.kind && (person.kind === 'admin' || person.id === exclude.employeeId)));
        select(value);
      },
      read() {
        if (!selected || !options.some(person => person.id === selected)) throw new Error(allowAdmin ? 'Pilih karyawan dari daftar atau pilih Admin/Gudang.' : 'Pilih karyawan dari Data Karyawan.');
        return selected === 'admin' ? { kind: 'admin' } : { kind: 'employee', employeeId: selected };
      },
      setDisabled(value) { input.disabled = value; $(prefix + '-clear').disabled = value; if (value) close(); },
      focus() { input.focus(); }
    });
  }
  window.EmployeeUI = Object.freeze({ createPicker });
  refresh().catch(error => showToast(error.message));
  document.addEventListener('akses:berubah', () => {
    const access = accessKey();
    if (access !== directoryAccess) {
      directoryAccess = access;
      listRequest++;
      employees = [];
      $('employee-search').value = '';
      $('employee-active-filter').value = 'aktif';
      $('employee-job-filter').value = '';
      updateJobFilter([]);
      render();
      const edit = $('employee-dialog');
      if (edit.open) {
        window.FormGuard?.clean($('employee-form'));
        edit.close();
      }
      if (detailDialog.open) detailDialog.close();
      const photoDialog = $('employee-photo-dialog');
      if (photoDialog.open) photoDialog.close();
    }
    if (A.profile) refresh().catch(error => showToast(error.message));
  });
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#karyawan' && detailDialog.open) detailDialog.close();
    refresh().catch(error => showToast(error.message));
  });
  document.addEventListener('employees:changed',()=>refresh().catch(error=>showToast(error.message)));
  document.addEventListener('data:muat-ulang',()=>refresh().catch(error=>showToast(error.message)));
})();
