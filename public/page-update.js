const loadedVersion = document.querySelector('meta[name="shelfie-page-version"]')?.content;
let prepareRefresh;

export function setPageRefreshPreparation(callback) {
  prepareRefresh = callback;
}

function monitorPageUpdates() {
  const notice = document.createElement('aside');
  notice.className = 'page-update-notice';
  notice.setAttribute('aria-label', '页面更新');
  notice.hidden = true;
  notice.innerHTML = `<div role="status" aria-live="polite">
    <strong>页面已更新</strong>
    <p>刷新后即可使用最新版本。</p>
  </div>
  <div class="page-update-actions">
    <button type="button" data-dismiss>稍后</button>
    <button type="button" data-refresh>刷新页面</button>
  </div>`;
  document.body.append(notice);

  const message = notice.querySelector('p');
  const refresh = notice.querySelector('[data-refresh]');
  const dismiss = notice.querySelector('[data-dismiss]');
  let latestVersion = loadedVersion;
  let dismissedVersion;

  dismiss.addEventListener('click', () => {
    dismissedVersion = latestVersion;
    notice.hidden = true;
  });

  refresh.addEventListener('click', async () => {
    refresh.disabled = true;
    dismiss.disabled = true;
    try {
      await prepareRefresh?.();
      location.reload();
    } catch (error) {
      message.textContent = error?.message || '暂时无法保存，请稍后重试。';
      refresh.disabled = false;
      dismiss.disabled = false;
    }
  });

  const updates = new EventSource('/page-updates');
  updates.addEventListener('page-version', event => {
    const version = event.data;
    if (!/^[a-f0-9]{32}$/.test(version) || version === latestVersion) return;
    latestVersion = version;
    if (version !== loadedVersion && version !== dismissedVersion) {
      message.textContent = '刷新后即可使用最新版本。';
      notice.hidden = false;
    } else {
      notice.hidden = true;
    }
  });
}

if (/^[a-f0-9]{32}$/.test(loadedVersion ?? '')) monitorPageUpdates();
