/** Business details. Empty values are still to be decided, and the site works without them. */
export const site = {
  name: 'Zip Fabrication',
  title: 'Zip Fabrication: custom parts made in Lagos, delivered across Nigeria',
  description: 'Upload your STEP file, a drawing or a photo. We spot what looks wrong before any metal is cut, then make your part in Lagos and deliver it anywhere in Nigeria.',

  /** TODO(Mike): WhatsApp number, country code first, digits only. */
  whatsapp: '',
  /** TODO(Mike): public email address. */
  email: '',
  /**
   * TODO(Mike): your cal.com booking link, e.g. https://cal.com/your-name/30min. The "Book a call" buttons
   * (moulding, batch runs and other processes) open it in a new tab. Empty shows "Booking opens soon".
   */
  bookingUrl: '',
  /** TODO(Mike): full address of the live site, starting https://. Turns on link previews. */
  url: '',
  /** TODO(Mike): your registered business name, as on the CAC certificate, once you have one. Shown on the terms and privacy pages. */
  legalName: '',

  /** Our Supabase project. Both values are public by design: the database rules are what protect the data. */
  supabase: {
    url: 'https://gtwpifqneaullopgngkt.supabase.co',
    key: 'sb_publishable_aBcyx3KasXi5UlDbq7Ks_w_VRxlYh-J',
  },

  /** Ways to sign in besides an emailed code. Phone codes need an SMS provider in Supabase first. */
  signIn: { google: true, phone: false },
};

// The price for fixing a model lives in the database (`settings.fix_fee_ngn`), so the site and the
// checkout always agree. Set it from the team view, under Settings.
