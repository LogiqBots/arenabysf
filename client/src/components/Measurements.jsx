import { MEASUREMENT_FIELDS } from '../lib/format.js';

/** Measurement inputs (m_bust …) + unit toggle, controlled by a plain object. */
export default function MeasureFields({ value, onChange, required = false, idPrefix = 'm_' }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  return (
    <>
      <div className="opt-label">Your measurements
        <span className="seg" style={{ margin: 0, padding: 2 }}>
          <label><input type="radio" name="m_unit" value="in" checked={(value.unit || 'in') === 'in'} onChange={() => set('unit', 'in')} /><span style={{ padding: '4px 12px' }}>in</span></label>
          <label><input type="radio" name="m_unit" value="cm" checked={value.unit === 'cm'} onChange={() => set('unit', 'cm')} /><span style={{ padding: '4px 12px' }}>cm</span></label>
        </span>
      </div>
      <div className="measure-grid">
        {Object.entries(MEASUREMENT_FIELDS).map(([k, label]) => {
          const req = ['bust', 'waist', 'shoulder'].includes(k);
          return (
            <div key={k}><label htmlFor={idPrefix + k}>{label}{req && <> <span className="req">*</span></>}</label>
              <input type="number" step="0.1" min="1" max="399" id={idPrefix + k} name={'m_' + k} required={required && req}
                value={value[k] ?? ''} onChange={e => set(k, e.target.value)} /></div>
          );
        })}
      </div>
    </>
  );
}

/** {m_bust: …, m_unit: …} for the API from a measurement object. */
export function measurePayload(m) {
  const out = { m_unit: m.unit === 'cm' ? 'cm' : 'in' };
  for (const k of Object.keys(MEASUREMENT_FIELDS)) out['m_' + k] = m[k] ?? '';
  return out;
}
