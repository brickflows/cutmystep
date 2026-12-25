/** Business details. Empty values are still to be decided, and the site works without them. */
export const site = {
  name: 'CutMySTEP',
  title: 'CutMySTEP: custom metal parts, made in Lagos',
  description: 'Upload your STEP file. We spot what looks wrong before any metal is cut, then a Lagos fabricator makes your part.',

  /** TODO(Mike): WhatsApp number, country code first, digits only. */
  whatsapp: '',
  /** TODO(Mike): public email address. */
  email: '',
  /** TODO(Mike): full address of the live site, starting https://. Turns on link previews. */
  url: '',

  /** Ways to sign in besides an emailed code. Turn one off here if it isn't set up in Supabase. */
  signIn: { google: true, phone: true },
};
