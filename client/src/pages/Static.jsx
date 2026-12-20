import { Link } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { useSeo } from '../hooks/useSeo.js';
import { useApi } from '../hooks/useApi.js';
import { imageUrl, price } from '../lib/format.js';
import { SizeTable, useFadeIn } from '../components/ui.jsx';

const Crumb = ({ label }) => <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span className="sep">›</span><span>{label}</span></nav>;
const DEFAULT_WS = ['assets/img/site/workshop-01.webp', 'assets/img/site/workshop-02.webp', 'assets/img/site/workshop-03.webp'];

export function About() {
  useSeo({ title: 'About Us – Our Story & Workshop', description: 'ARENA by SF is a fashion label for custom western show apparel, handcrafted by SF International in Kanpur, India and worn in arenas worldwide.' });
  const { settings } = useStore();
  const { data } = useApi('/content/about');
  useFadeIn([data]);
  const ws = data?.workshop || DEFAULT_WS;
  const years = data?.years || Math.max(1, Number(settings.years_of_craft) || 5);
  return (
    <>
      <section className="page-hero"><div className="container">
        <Crumb label="About" />
        <span className="eyebrow">Crystal-crafted for the show ring</span>
        <h1>Handcrafted in India.<br /><em style={{ fontStyle: 'italic', color: 'var(--gold-dark)' }}>Worn in arenas worldwide.</em></h1>
      </div></section>
      <section className="section">
        <div className="container split">
          <div className="split-img fade-in"><img src={imageUrl(ws[0])} alt="Black horsemanship shirt with gold and crystal scrollwork across the front and sleeves" loading="lazy" width="800" height="1000" /></div>
          <div className="fade-in">
            <span className="eyebrow">Our Story</span>
            <h2>From a Kanpur Workshop to the World&apos;s Show Rings</h2>
            <div className="divider"></div>
            <p className="muted">ARENA by SF began with a simple belief: every rider deserves an outfit that fits perfectly and sparkles under the arena lights. Our pieces are designed, cut, stitched and hand-embellished by SF International in Kanpur, Uttar Pradesh, for competitors, trainers and show moms across the USA, UK, Canada, Australia, Germany and France.</p>
            <p className="muted">After {years}+ years of craft and well over a thousand orders shipped, our promise hasn&apos;t changed.</p>
            <div className="motto"><span className="eyebrow" style={{ marginBottom: 6 }}>Our Motto</span><h3>100% Satisfaction of Customer</h3></div>
            {settings.etsy_url && <p style={{ marginTop: 18 }}>We have sold our show wear on Etsy for years — <a className="gold" href={settings.etsy_url} target="_blank" rel="noopener noreferrer">visit our Etsy shop ↗</a> or follow <a className="gold" href={settings.instagram_url || '#'} target="_blank" rel="noopener noreferrer">{settings.social_handle}</a> on Instagram.</p>}
          </div>
        </div>
      </section>
      <div className="gem-divider full" aria-hidden="true"></div>
      <section className="section section-alt">
        <div className="container">
          <div className="section-title-center"><span className="eyebrow">What Sets Us Apart</span><h2>Focus on Style &amp; Uniqueness</h2><div className="divider"></div>
            <p>No two riders are the same, so no two ARENA pieces have to be either.</p></div>
          <div className="card-grid-3">
            <div className="info-card fade-in"><div className="ic">✂️</div><h3>Made to Measure</h3><p>Every piece can be cut to your exact measurements, so there are no alterations before your big class.</p></div>
            <div className="info-card fade-in"><div className="ic">💎</div><h3>Crystal by Crystal</h3><p>Crystals are hand-set by our artisans in patterns designed to catch the judge&apos;s eye.</p></div>
            <div className="info-card fade-in"><div className="ic">🎨</div><h3>Your Colours</h3><p>Match your saddle pad, your horse&apos;s colouring or your team. We&apos;ll source the shade you need.</p></div>
            <div className="info-card fade-in"><div className="ic">🧵</div><h3>Premium Fabrics</h3><p>Stretch satins chosen for movement in the saddle and a crisp line on the rail.</p></div>
            <div className="info-card fade-in"><div className="ic">🔍</div><h3>Quality Checked</h3><p>Each garment is inspected seam by seam and crystal by crystal before it is packed.</p></div>
            <div className="info-card fade-in"><div className="ic">🌍</div><h3>Shipped Worldwide</h3><p>Free tracked express shipping to the USA, UK, Canada, Australia, Germany, France and more.</p></div>
          </div>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <div className="section-title-center"><span className="eyebrow">Inside the Workshop</span><h2>Where Every Piece Takes Shape</h2><div className="divider"></div></div>
          <div className="card-grid-3">
            <div className="split-img fade-in" style={{ aspectRatio: '4/5' }}><img src={imageUrl(ws[1])} alt="Back of a champagne showmanship jacket covered in crystal leaf sprays" loading="lazy" width="800" height="1000" /></div>
            <div className="split-img fade-in" style={{ aspectRatio: '4/5' }}><img src={imageUrl(ws[2])} alt="Turquoise show shirt with an aztec pattern of turquoise, black and clear stones on the collar and sleeves" loading="lazy" width="800" height="1000" /></div>
            <div className="split-img fade-in" style={{ aspectRatio: '4/5' }}><img src={imageUrl(ws[0])} alt="Close view of gold scrollwork on the sleeve and front of a black horsemanship shirt" loading="lazy" width="800" height="1000" /></div>
          </div>
        </div>
      </section>
      <section className="section section-alt">
        <div className="container">
          <div className="section-title-center"><span className="eyebrow">The People Behind the Sparkle</span><h2>Our Team</h2><div className="divider"></div></div>
          <div className="card-grid-3">
            <div className="info-card center fade-in"><span className="avatar-init" style={{ width: 80, height: 80, margin: '0 auto 14px', fontSize: '1.5rem' }}>SF</span><h3>Founder &amp; Head Designer</h3><p>Leads design, client consultations and every custom mock-up.</p></div>
            <div className="info-card center fade-in"><span className="avatar-init" style={{ width: 80, height: 80, margin: '0 auto 14px', fontSize: '1.5rem' }}>✂️</span><h3>Master Tailors</h3><p>Generations of Kanpur tailoring experience in structured western garments.</p></div>
            <div className="info-card center fade-in"><span className="avatar-init" style={{ width: 80, height: 80, margin: '0 auto 14px', fontSize: '1.5rem' }}>💎</span><h3>Crystal Artisans</h3><p>Hand-set thousands of stones per jacket with precision and patience.</p></div>
          </div>
          <div className="center" style={{ marginTop: 44 }}><Link className="btn btn-primary btn-lg" to="/custom-order">Design Your Outfit With Us</Link></div>
        </div>
      </section>
    </>
  );
}

export function SizeGuide() {
  useSeo({ title: 'Size Guide', description: 'Western show shirt and showmanship jacket size chart in inches and cm (XS–3XL), plus how to measure for a custom fit.' });
  return (
    <>
      <section className="page-hero"><div className="container">
        <Crumb label="Size Guide" />
        <h1>Size Guide</h1><p>Body measurements for our standard sizes. Between sizes? Choose <b>Custom measurements</b> at checkout — at no extra cost.</p>
      </div></section>
      <div className="container" style={{ padding: '40px 0 80px' }}>
        <div className="panel"><h2>Inches</h2><SizeTable unit="in" /></div>
        <div className="panel"><h2>Centimetres</h2><SizeTable unit="cm" /></div>
        <div className="panel" id="how-to-measure">
          <h2>How to Measure</h2>
          <div className="split" style={{ gap: 40, alignItems: 'start' }}>
            <div className="measure-helper" style={{ gridTemplateColumns: '1fr', maxWidth: 260 }}>
              <svg viewBox="0 0 120 200" aria-hidden="true"><g fill="none" stroke="#8F6A22" strokeWidth="1.6"><circle cx="60" cy="22" r="14" /><path d="M36 48 60 40 84 48 96 110 86 112 80 70 82 190H66L60 120 54 190H38L40 70 34 112 24 110Z" stroke="#7A6A5A" /><path d="M38 70h44" strokeDasharray="3 3" /><path d="M42 96h36" strokeDasharray="3 3" /><path d="M40 118h40" strokeDasharray="3 3" /><path d="M40 48h40" /><path d="M84 48 96 110" strokeDasharray="2 3" /></g><g fill="#8F6A22" fontSize="8" fontFamily="sans-serif"><text x="86" y="72">Bust</text><text x="80" y="98">Waist</text><text x="82" y="121">Hip</text><text x="84" y="44">Shoulder</text><text x="98" y="90">Sleeve</text></g></svg>
            </div>
            <div className="prose">
              <p>Use a soft measuring tape. Wear a fitted top (or the undergarments you&apos;ll show in), stand relaxed and keep the tape snug but not tight. Ask a friend to help for best results.</p>
              <ul>
                <li><b>Bust / Chest:</b> around the fullest part of the bust, tape level across the back.</li>
                <li><b>Waist:</b> around your natural waist — the narrowest part of your torso.</li>
                <li><b>Hip:</b> around the fullest part of your hips and seat.</li>
                <li><b>Shoulder:</b> across the back from shoulder-seam point to shoulder-seam point.</li>
                <li><b>Sleeve Length:</b> from the shoulder point, over a slightly bent elbow, to the wrist bone (add ½&quot; if you prefer longer cuffs for riding).</li>
                <li><b>Jacket / Shirt Length:</b> from the base of the neck at the back down to where you want the hem.</li>
                <li><b>Height:</b> without shoes — helps us balance proportions.</li>
              </ul>
              <p>💡 Tip: Save your measurements in <Link className="gold" to="/account?tab=measurements">My Account</Link> to reuse them for every order.</p>
              <Link className="btn btn-primary" to="/custom-order">Start a Custom Order</Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export function Policies() {
  useSeo({ title: 'Shipping, Returns & Policies', description: 'Production times, free worldwide shipping, returns for standard sizes, custom order terms, cancellations and payment methods at ARENA by SF.' });
  const { settings } = useStore();
  const threshold = Number(settings.free_shipping_threshold) || 0;
  return (
    <>
      <section className="page-hero"><div className="container">
        <Crumb label="Policies" />
        <h1>Store Policies</h1><p>Everything you need to know about production, shipping, returns and payments.</p>
      </div></section>
      <div className="narrow prose" style={{ padding: '40px 0 80px' }}>
        <div className="tabs-nav"><a href="#shipping">Shipping</a><a href="#returns">Returns &amp; Exchanges</a><a href="#custom">Custom Orders</a><a href="#cancellations">Cancellations</a><a href="#payments">Payments</a></div>
        <h2 id="shipping">🚚 Shipping</h2>
        <ul>
          <li><b>Production time:</b> every piece is handcrafted to order — typically 10–21 days depending on the design and crystal density.</li>
          <li><b>Delivery time:</b> 5–8 business days worldwide via tracked express courier (DHL / FedEx / Aramex / India Post EMS).</li>
          <li><b>Shipping cost:</b> {threshold > 0 ? `free on orders over ${price(threshold)}; otherwise a flat ${price(Number(settings.flat_shipping_rate) || 0)}` : 'FREE worldwide on all orders'}.</li>
          <li><b>Tracking:</b> you&apos;ll receive a tracking number by email as soon as your order ships, and can follow it on our <Link className="gold" to="/track-order">Track Order</Link> page.</li>
          <li><b>Duties &amp; taxes:</b> customs duties/import taxes, if any, are the buyer&apos;s responsibility and are not included in our prices.</li>
          <li>Have a show deadline? Tell us your date when ordering and we&apos;ll do our best to prioritise.</li>
        </ul>
        <h2 id="returns">🔄 Returns &amp; Exchanges</h2>
        <ul>
          <li><b>Standard sizes (XS–3XL):</b> returns or exchanges accepted within <b>{Math.max(1, Number(settings.return_window_days) || 7)} days</b> of delivery. Items must be unworn, with tags, in original packaging. Return shipping is paid by the buyer.</li>
          <li><b>Custom / made-to-measure items:</b> non-returnable, as they are made specifically for you — except in the case of a manufacturing defect or an error on our part.</li>
          <li>If something isn&apos;t right, contact us within 48 hours of delivery with photos and we&apos;ll make it right — alteration, remake or refund.</li>
          <li>Refunds are issued to the original payment method within 5–7 business days of receiving the return.</li>
        </ul>
        <h2 id="custom">✂️ Custom Orders</h2>
        <ul>
          <li>Custom requests are free to submit. We reply with a quote and digital mock-up within 24–48 hours.</li>
          <li>Production begins once the quote is accepted and payment is received.</li>
          <li>Please double-check measurements — we build exactly to the numbers provided. Our <Link className="gold" to="/size-guide#how-to-measure">measuring guide</Link> can help.</li>
          <li>Colours may vary slightly from screen to fabric; crystal placement is done by hand so small variations make each piece unique.</li>
        </ul>
        <h2 id="cancellations">❌ Cancellations</h2>
        <ul>
          <li>Orders can be cancelled for a full refund <b>before production starts</b> (status &quot;Pending&quot; or &quot;Confirmed&quot;).</li>
          <li>Once an order is &quot;In Production&quot;, fabric has been cut and it can no longer be cancelled.</li>
        </ul>
        <h2 id="payments">💳 Payment Methods</h2>
        <ul>
          <li>Credit / debit cards, Apple Pay &amp; Google Pay (via Stripe)</li>
          <li>PayPal</li>
          <li>UPI / Razorpay (customers in India, charged in INR)</li>
          <li>Bank transfer (order is processed once payment is confirmed)</li>
        </ul>
        <p>Prices are set in INR and shown in your selected currency using current exchange rates; card and PayPal payments are charged in the displayed currency.</p>
      </div>
    </>
  );
}

export function Privacy() {
  useSeo({ title: 'Privacy Policy', description: 'How ARENA by SF collects, uses and protects your personal information, and which cookies the site uses.' });
  const { settings } = useStore();
  const email = settings.contact_email || 'contact@arenabysf.com';
  return (
    <>
      <section className="page-hero"><div className="container">
        <Crumb label="Privacy Policy" />
        <h1>Privacy Policy</h1><p>What we collect, why we collect it, and the choices you have.</p>
      </div></section>
      <div className="narrow prose" style={{ padding: '40px 0 80px' }}>
        <div className="alert alert-info">This page is a plain-language starting point. Please have it reviewed for the countries you sell to before you launch.</div>
        <h2>Who we are</h2>
        <p>ARENA by SF is a label of SF International, Kanpur, Uttar Pradesh, India. Questions about this policy: <a className="gold" href={`mailto:${email}`}>{email}</a>.</p>
        <h2>What we collect</h2>
        <ul>
          <li><b>Order details:</b> name, email, phone, shipping address, the items you order and any measurements or notes you add.</li>
          <li><b>Custom order requests:</b> your contact details, measurements, design description and any reference images you upload.</li>
          <li><b>Account details:</b> name, email, a hashed password (we never see your password), saved measurements, wishlist and order history.</li>
          <li><b>Messages:</b> what you send through the contact form, email or WhatsApp.</li>
          <li><b>Newsletter:</b> your email address, if you subscribe.</li>
          <li><b>Reviews:</b> the name, country, rating, text and optional photo you submit. Reviews are published only after we approve them, and then show your name and country.</li>
          <li><b>Profile photo:</b> if you add one in My Account.</li>
          <li><b>Security records:</b> when someone tries to sign in, we record the IP address and email used, so we can block password-guessing; these records are deleted after 24 hours. To stop spam, the IP address of anyone who sends a form (contact, reviews, custom orders, sign-up, newsletter, order tracking) is kept for up to 24 hours.</li>
        </ul>
        <p>We do not store card numbers. Card, PayPal and UPI payments are handled by Stripe, PayPal and Razorpay on their own secure pages.</p>
        <h2 id="leads">Your contact details and the pieces you look at</h2>
        <p>When you give us your email — in the offer pop-up, the newsletter form, when you create an account, check out, send a custom-order request or use the contact form — we keep your name, email, phone number (if you add one) and country so we can reply, send your discount code and help with your order. If you also chose <b>Accept all</b> in the cookie banner, we note which product pages you open on this site, so we can suggest the right piece or size. We do not try to identify visitors who have not given us their details.</p>
        <p>We send these details to Clay (clay.com), a data tool we use to organise customer enquiries. You can ask us to delete them at any time.</p>
        <h2>How we use it</h2>
        <ul>
          <li>To make, ship and support your order, including customs paperwork.</li>
          <li>To reply to your questions and send order updates (confirmation, production, shipping, delivery).</li>
          <li>To send offers by email, only if you subscribed. Every email has an unsubscribe option, or write to us and we will remove you.</li>
          <li>To prevent fraud and keep the site secure.</li>
        </ul>
        <h2>Who we share it with</h2>
        <p>Only the companies needed to run the shop and complete your order: our payment providers (Stripe, PayPal, Razorpay), the courier that delivers your parcel (for example DHL, FedEx, UPS, Aramex, Blue Dart, Delhivery or India Post), AfterShip (which shows courier tracking updates on our Track Order page), Clay (see above), Twilio (which sends the sign-up verification code when you choose a text message — it receives your mobile number) and our web host. We do not sell your information.</p>
        <h2 id="cookies">Cookies</h2>
        <ul>
          <li><b>Essential cookies</b> keep your cart, login, currency choice and cookie choice. The shop cannot work without them:
            <ul>
              <li><code>ARENASESSID</code> — your session (cart, sign-in, form security). Deleted when you close the browser.</li>
              <li><code>arena_currency</code> — the currency you picked. Kept for 90 days.</li>
              <li><code>arena_consent</code> — your cookie-banner choice. Kept for 180 days.</li>
              <li><code>arena_offer_popup</code> (browser storage) — remembers that you closed the offer pop-up, so it does not show again for 14 days.</li>
            </ul>
          </li>
          <li><b>Analytics cookies</b> (Google Analytics, Meta Pixel, and noting which pieces you view once you have given us your email) are used only if you choose “Accept all” in the cookie banner. You can change your choice at any time with <button type="button" className="link-btn" onClick={() => window.dispatchEvent(new Event('arena:cookie-settings'))}>Cookie settings</button>.</li>
        </ul>
        <h2>How long we keep it</h2>
        <p>Order records are kept for as long as tax and accounting rules require. Custom-order requests, reference images and contact messages are kept until you ask us to delete them. Security records are deleted after 24 hours. You can ask us to delete your account, saved measurements, reviews and newsletter subscription at any time.</p>
        <h2>Your rights</h2>
        <p>You can ask for a copy of your data, ask us to correct it, or ask us to delete it. Email <a className="gold" href={`mailto:${email}`}>{email}</a> and we will reply within 30 days.</p>
      </div>
    </>
  );
}

export function Terms() {
  useSeo({ title: 'Terms & Conditions', description: 'The terms that apply when you order made-to-order western show apparel from ARENA by SF.' });
  const { settings } = useStore();
  const email = settings.contact_email || 'contact@arenabysf.com';
  const days = Math.max(1, Number(settings.return_window_days) || 7);
  return (
    <>
      <section className="page-hero"><div className="container">
        <Crumb label="Terms & Conditions" />
        <h1>Terms &amp; Conditions</h1><p>The agreement between you and ARENA by SF when you use this site or place an order.</p>
      </div></section>
      <div className="narrow prose" style={{ padding: '40px 0 80px' }}>
        <div className="alert alert-info">This page is a plain-language starting point. Please have it reviewed for the countries you sell to before you launch.</div>
        <h2>1. About us</h2>
        <p>This site is run by SF International, Kanpur, Uttar Pradesh, India, trading as ARENA by SF. Contact: <a className="gold" href={`mailto:${email}`}>{email}</a>.</p>
        <h2>2. Products</h2>
        <p>Our garments are made by hand, mostly to order. Stone placement, shade and finish can vary slightly from the photos, and colours can look different from screen to screen. Specification sheets in a product gallery describe the design; the options you choose at checkout are what we make.</p>
        <h2>3. Prices and payment</h2>
        <p>Prices are set in Indian Rupees and shown in your chosen currency at an approximate exchange rate. The amount and currency charged are shown before you pay. Production starts once payment is received (for bank transfers, once the transfer arrives).</p>
        <h2>4. Custom orders</h2>
        <p>A custom request is not an order until you accept our quote and pay. You are responsible for the measurements you give us. Custom and made-to-measure pieces cannot be returned unless they are faulty or differ from the agreed design.</p>
        <h2>5. Production and delivery</h2>
        <p>Lead times on product pages and in quotes are estimates. We will tell you if a piece is running late. Delivery times depend on the courier and on customs in your country.</p>
        <h2>6. Customs duties and taxes</h2>
        <p>Customs duties or import taxes, if any, are charged by your country and are the buyer&apos;s responsibility. They are not included in our prices.</p>
        <h2>7. Returns and cancellations</h2>
        <p>Standard-size items may be returned within {days} days of delivery, unworn and in their original packaging. Orders can be cancelled for a full refund until production starts. Full details are on our <Link className="gold" to="/policies">Shipping &amp; Returns</Link> page.</p>
        <h2>8. Your account</h2>
        <p>Keep your password private. Tell us straight away if you think someone else has used your account.</p>
        <h2>9. Reviews and photos</h2>
        <p>Reviews must be your own honest experience of a piece you bought. We may hide reviews that are abusive or unrelated to the product.</p>
        <h2>10. Our designs</h2>
        <p>The designs, photos and text on this site belong to SF International. Please do not copy them without written permission.</p>
        <h2>11. Liability and law</h2>
        <p>Nothing in these terms removes rights you have under the consumer law of your country. Subject to those rights, these terms are governed by the laws of India.</p>
      </div>
    </>
  );
}
