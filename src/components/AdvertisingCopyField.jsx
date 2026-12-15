import { useCallback, useLayoutEffect, useRef } from 'react';
import { copyFits } from '../sponsors/advertisingCopy.js';

const devices = { web: 'web', mobile: 'móvil' };

export default function AdvertisingCopyField({ label, name, value, change, layouts, minLength, maxLength }) {
  const input = useRef(null), mirrors = useRef({});
  const notice = useRef(null);
  const web = layouts?.web?.[name], mobile = layouts?.mobile?.[name];
  const lines = web?.lines;
  const check = useCallback(text => {
    for (const [mode, device] of Object.entries(devices)) {
      const layout = layouts?.[mode]?.[name];
      if (layout && !copyFits(mirrors.current[mode], layout, text)) return 'El texto no cabe en la vista ' + device + '. Acórtalo para que se vea completo.';
    }
    return '';
  }, [layouts, name]);
  useLayoutEffect(() => {
    const message = check(value);
    input.current.setCustomValidity(message);
    input.current.setAttribute('aria-invalid', String(!!message));
    notice.current.textContent = message;
  }, [value, check]);
  function edit(event) {
    const next = event.target.value.replace(/\n/g, ' ');
    const message = check(next);
    if (message && next.length > value.length && !event.nativeEvent.isComposing) {
      notice.current.textContent = message;
      return;
    }
    change(name, next);
  }
  return <label className={`advertising-copy advertising-${name}`}>
    <span>{label}{lines && <small> · {lines} líneas{mobile && mobile.lines !== lines ? ' en web, ' + mobile.lines + ' en móvil' : ''}</small>}</span>
    <textarea ref={input} rows={lines || 2} required minLength={minLength} maxLength={maxLength}
      autoComplete={name === 'brand' ? 'organization' : undefined} value={value} onChange={edit}
      aria-describedby={'copy-' + name} />
    {Object.keys(devices).map(mode => {
      const layout = layouts?.[mode]?.[name];
      if (!layout) return null;
      const { lines: count, ...metrics } = layout;
      return <span key={mode} ref={node => { mirrors.current[mode] = node; }} aria-hidden="true"
        className="advertising-measure" style={{ ...metrics, height: parseFloat(metrics.lineHeight) * count }} />;
    })}
    <small ref={notice} id={'copy-' + name} role="status" className="advertising-error" />
  </label>;
}
