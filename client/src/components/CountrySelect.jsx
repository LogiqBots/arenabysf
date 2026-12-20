export default function CountrySelect({ countries, name = 'country', value, onChange, defaultValue, required = true, id }) {
  const props = value !== undefined ? { value, onChange: e => onChange(e.target.value) } : { defaultValue };
  return (
    <select name={name} id={id || name} required={required} {...props}>
      {countries.map(c => <option key={c}>{c}</option>)}
    </select>
  );
}
