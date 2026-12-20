import { Link } from 'react-router-dom';
import { useSeo } from '../hooks/useSeo.js';
import { useApi } from '../hooks/useApi.js';
import { Accordion, Loading } from '../components/ui.jsx';

export default function Faq() {
  useSeo({ title: 'FAQ — Sizing, Shipping & Custom Orders', description: 'Answers about production times, worldwide shipping, customs duties, custom sizing and caring for crystal-embellished show apparel.' });
  const { data } = useApi('/content/faq');
  return (
    <>
      <section className="page-hero"><div className="container">
        <nav className="breadcrumb"><Link to="/">Home</Link><span className="sep">›</span><span>FAQ</span></nav>
        <h1>Frequently Asked Questions</h1><p>Can&apos;t find your answer? <Link className="gold" to="/contact">Contact us</Link> or message us on WhatsApp.</p>
      </div></section>
      {!data ? <Loading /> : (
        <div className="narrow" style={{ padding: '40px 0 80px' }}>
          {Object.entries(data.faqs).map(([group, items]) => (
            <div key={group} className="faq-cat">
              <span className="eyebrow">{group}</span>
              <div className="accordion">{items.map(([q, a]) => <Accordion key={q} title={q}>{a}</Accordion>)}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
