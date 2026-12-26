// Default event details and backend endpoint.
// Once `endpoint` is set, organisers can edit these details live from admin.html
// (stored in the Google Sheet "Config" tab). Values here act as defaults/fallback.
// Leave a value as null and the site shows it as "to be announced".
window.ESCAPE_ROOM = {
  endpoint: "https://script.google.com/macros/s/AKfycbztVt6SarQh5EVo8ptc5Yhtu2ZTaNOlNeXFSTHIw-Ig5Zntz5s08jwVpXqmtnnUo88Efw/exec",

  open: true,

  date: "31 December 2026 , 8:00AM",
  venue: "ANEW202 , Admin block",
  fee: "Free",
  deadline: "10 December 2026 , 6:00pm",
  deadlineAt: null,
  prizes: null,
  contact: "ieee.cs@rajalakshmi.edu.in",

  minTeam: 2,
  maxTeam: 3,
  maxSquads: 74,

  bannerEnabled: true,
  bannerText: "Registrations are filling faster Register soon!!!",
  footerTagline: null,
  footerStatus: "SYSTEM STATUS: REGISTRATION ACTIVE · REC STUDENT CHAPTER",
  footerBullets: null,
  closedMessage: null,
  confirmMessage: null,
  whatsappUrl: null, // kept private in Google Sheets Config tab
};
