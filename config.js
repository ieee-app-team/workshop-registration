// Everything the organisers still need to decide lives here.
// Leave a value as null and the site shows it as "to be announced".
window.CASE404 = {
  // Web app URL from apps-script/Code.gs (see README.md). Empty = the form checks entries but sends nothing.
  endpoint: '',

  open: true,      // false replaces the form with "Registration has closed"

  date: null,      // e.g. '14 February 2027, 10:00 am'
  venue: null,     // e.g. 'CSE Seminar Hall, Block A'
  fee: null,       // e.g. '₹150 a squad'
  deadline: null,  // e.g. '10 February 2027'
  prizes: null,    // e.g. '₹5,000 prize pool'
  contact: null,   // an email address, shown in the footer

  // Keep these two the same as in apps-script/Code.gs.
  minTeam: 2,
  maxTeam: 3,
};
