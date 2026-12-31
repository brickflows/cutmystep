/** Business details. Empty values are still to be decided, and the site works without them. */
export const site = {
  name: 'Zip Fabrication',
  title: 'Zip Fabrication: custom parts made in Lagos, delivered across Nigeria',
  description: 'Upload your STEP file, a drawing or a photo. We spot what looks wrong before any metal is cut, then make your part in Lagos and deliver it anywhere in Nigeria.',

  /** WhatsApp number, country code first, digits only. For messages: nobody answers calls on it. */
  whatsapp: '2347025580005',
  /** The number for phone calls. */
  phone: '+2347040684933',
  /** Public email address. */
  email: 'micheal@zipfabrication.com',
  /**
   * TODO(Mike): your cal.com booking link, e.g. https://cal.com/your-name/30min. The "Book a call" buttons
   * (moulding, batch runs and other processes) open it in a new tab. Empty shows "Booking opens soon".
   */
  bookingUrl: '',
  /** Full address of the live site, starting https://. Used for the sitemap, canonical links and link previews. */
  url: 'https://zipfabrication.com',
  /** The registered business name. Shown in the footer and on the terms and privacy pages. */
  legalName: 'Zip Fabrication Services',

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
