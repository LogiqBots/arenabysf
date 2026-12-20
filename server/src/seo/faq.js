// FAQ content (shared by the FAQ page API and its FAQPage structured data).
export function faqs(returnDays = 7) {
  return {
    'Orders & Production': [
      ['How long does production take?', 'Each piece is handcrafted to order. Production typically takes 10–21 days depending on the design and crystal density, followed by 5–8 days of tracked delivery. Custom designs with full bling may take a little longer — we\'ll confirm the timeline in your quote.'],
      ['Can I get my outfit in time for a specific show?', 'Yes — tell us your show date in the order notes or the custom order form. We regularly prioritise orders with deadlines and will be honest about what\'s achievable.'],
      ['Can I match my show pattern colours?', 'Absolutely. Send us your pattern, saddle pad or reference photos and we\'ll match fabric and crystal colours as closely as possible. We can also send fabric/crystal photos before production.'],
    ],
    Shipping: [
      ['Do you ship to USA / UK / Canada?', 'Yes! We ship worldwide including the USA, UK, Canada, Australia, Germany, France and many more — free tracked express shipping on all orders.'],
      ['Will I pay customs duties?', 'Customs duties/import taxes, if charged by your country, are the buyer\'s responsibility. Most US orders under the de-minimis threshold have no duties, but rules vary.'],
    ],
    'Sizing & Fit': [
      ['What if the size doesn\'t fit?', `Standard sizes can be exchanged or returned within ${Math.max(1, Number(returnDays) || 7)} days of delivery. For custom/made-to-measure pieces, we build to your measurements — if we made an error, we'll alter or remake it free of charge.`],
      ['Is custom sizing more expensive?', 'No — made-to-measure sizing is included at no extra cost on our listed products.'],
    ],
    Care: [
      ['How do I care for crystals?', 'Dry clean only, and ask your cleaner to use a gentle cycle. Never iron directly over crystals — steam from the inside instead. Store hanging in a breathable garment bag, away from other garments that could snag the stones.'],
      ['A crystal came off — what should I do?', 'We include spare crystals with most orders. A tiny dot of E6000 or GemTac glue will reattach it. Contact us if you need more spares.'],
    ],
  };
}
